<?php

namespace Klxm\Maps\PmTiles;

use RuntimeException;
use Throwable;

use function count;
use function fclose;
use function file_get_contents;
use function file_put_contents;
use function fopen;
use function fread;
use function fseek;
use function ftruncate;
use function fwrite;
use function intdiv;
use function is_array;
use function is_file;
use function json_decode;
use function json_encode;
use function microtime;
use function strlen;
use function substr;

/**
 * Extract of an area from a (large, remote) PMTiles archive into a new archive – only the needed byte ranges are
 * read. Runs as a resumable job in small steps (each web request does a few seconds of work), state in a folder:
 *
 *   plan   – header, root and the leaf directories that cover the area → entries.bin (sorted by tile id)
 *   review – tile count and size are known; waits for confirm() (or stops when the size limit is exceeded)
 *   fetch  – tile data in byte ranges, merged across small gaps → data.bin
 *   write  – directories, metadata, header → the target file
 *   done | error | cancelled
 */
final class Extractor
{
    /** Gap between two needed byte ranges that is downloaded anyway, to save a request */
    private const int GAP = 256 * 1024;
    /** Largest single range request for tile data and for leaf directories */
    private const int SPAN = 8 * 1024 * 1024;
    /** Areas with more tiles are refused before anything is downloaded */
    public const int MAX_TILES = 20_000_000;

    /** @var array<string, mixed> */
    private array $state;

    private ?Source $source = null;

    private ?TileRanges $ranges = null;

    private function __construct(
        public readonly string $dir,
    ) {
        $state = is_file($dir . '/state.json') ? json_decode((string) file_get_contents($dir . '/state.json'), true) : null;
        $this->state = is_array($state) ? $state : [];
    }

    public static function load(string $dir): ?self
    {
        $job = new self($dir);

        return [] === $job->state ? null : $job;
    }

    /**
     * New job (the folder is emptied).
     *
     * @param array{name: string, source: string, target: string, bbox: array{0: float, 1: float, 2: float, 3: float}, min_zoom: int, max_zoom: int, max_bytes: int, label?: string} $options
     *        source: https URL or absolute path of a local archive
     */
    public static function create(string $dir, array $options): self
    {
        $ranges = new TileRanges(...[...$options['bbox'], $options['min_zoom'], $options['max_zoom']]);
        if ($ranges->count > self::MAX_TILES) {
            throw new RuntimeException('PMTiles: the area has too many tiles (' . $ranges->count . '), choose a smaller area or a lower zoom');
        }
        if (!is_dir($dir) && !@mkdir($dir, 0o777, true)) {
            throw new RuntimeException('PMTiles: cannot create the job folder');
        }
        foreach (glob($dir . '/*') ?: [] as $file) {
            @unlink($file);
        }
        $job = new self($dir);
        $job->state = $options + [
            'phase' => 'plan',
            'area_tiles' => $ranges->count,
            'header' => null,
            'etag' => '',
            'root_index' => 0,
            'root_count' => 0,
            'entries' => 0,
            'blobs' => 0,
            'bytes' => 0,
            'fetched' => 0,
            'blob_index' => 0,
            'directory_bytes' => 0,
            'message' => '',
            'started' => time(),
            'updated' => time(),
        ];
        $job->save();

        return $job;
    }

    /** @return array<string, mixed> */
    public function state(): array
    {
        return $this->state;
    }

    public function phase(): string
    {
        return (string) ($this->state['phase'] ?? '');
    }

    /** Is there work to do without user interaction? */
    public function running(): bool
    {
        return \in_array($this->phase(), ['plan', 'fetch', 'write'], true);
    }

    /** Progress 0 … 1 of the current phase */
    public function progress(): float
    {
        $s = $this->state;

        return match ($s['phase']) {
            'plan' => $s['root_count'] > 0 ? $s['root_index'] / $s['root_count'] : 0.0,
            'fetch', 'write' => $s['bytes'] > 0 ? min(1.0, $s['fetched'] / $s['bytes']) : 1.0,
            'review', 'done' => 1.0,
            default => 0.0,
        };
    }

    public function tooLarge(): bool
    {
        return (int) $this->state['bytes'] > (int) $this->state['max_bytes'];
    }

    /** Start downloading after the review */
    public function confirm(): void
    {
        if ('review' !== $this->phase() || $this->tooLarge()) {
            throw new RuntimeException('PMTiles: the extract cannot be started');
        }
        $this->state['phase'] = 'fetch';
        $this->save();
    }

    public function cancel(): void
    {
        if (\in_array($this->phase(), ['done', 'cancelled'], true)) {
            return;
        }
        $this->state['phase'] = 'cancelled';
        $this->cleanup();
        $this->save();
    }

    /** Work for about $seconds; errors end the job (phase error, message) */
    public function step(float $seconds = 8.0): void
    {
        $until = microtime(true) + $seconds;
        try {
            while ($this->running() && microtime(true) < $until) {
                match ($this->phase()) {
                    'plan' => $this->plan($until),
                    'fetch' => $this->fetch($until),
                    'write' => $this->write(),
                };
                $this->save();
            }
        } catch (Throwable $e) {
            $this->state['phase'] = 'error';
            $this->state['message'] = $e->getMessage();
            $this->cleanup();
        }
        $this->save();
    }

    private function plan(float $until): void
    {
        if (null === $this->state['header']) {
            $this->start();

            return;
        }
        $root = $this->rootEntries();
        $n = count($root);
        $ranges = $this->ranges();
        $out = $this->openFile('entries.bin', 'c');
        // a step that died half way may have written more than recorded
        ftruncate($out, (int) $this->state['entries'] * Writer::RECORD_BYTES);
        fseek($out, 0, SEEK_END);
        // a batch of root entries: tile pieces and leaves in id order, leaves fetched together
        while ($this->state['root_index'] < $n && microtime(true) < $until) {
            $items = [];
            $leafBytes = 0;
            while ($this->state['root_index'] < $n && $leafBytes < self::SPAN) {
                $i = $this->state['root_index']++;
                [$id, $offset, $length, $run] = $root[$i];
                if ($run > 0) {
                    $items[] = ['t', $root[$i]];
                    continue;
                }
                $end = $i + 1 < $n ? $root[$i + 1][0] : PHP_INT_MAX;
                if ($ranges->overlaps($id, $end)) {
                    $items[] = ['l', $offset, $length, $end];
                    $leafBytes += $length;
                }
            }
            $leaves = $this->readLeaves($items);
            foreach ($items as $k => $item) {
                if ('t' === $item[0]) {
                    $this->emit($out, $item[1], $ranges);
                } else {
                    $this->walk($out, PmTiles::deserializeDirectory(PmTiles::decompress($leaves[$k], (int) $this->state['header']['internal_compression'])), $item[3], $ranges, 0);
                }
            }
        }
        fclose($out);
        if ($this->state['root_index'] >= $n) {
            $this->assign();
        }
    }

    /** Header, root directory and metadata of the source */
    private function start(): void
    {
        $head = $this->source()->read(0, PmTiles::ROOT_BYTES);
        $h = PmTiles::parseHeader($head);
        if (!\in_array($h['internal_compression'], [PmTiles::COMPRESSION_GZIP, PmTiles::COMPRESSION_NONE], true)) {
            throw new RuntimeException('PMTiles: the directories of the source use an unsupported compression');
        }
        $rootRaw = $h['root_offset'] + $h['root_length'] <= strlen($head)
            ? substr($head, $h['root_offset'], $h['root_length'])
            : $this->source()->read($h['root_offset'], $h['root_length']);
        $root = PmTiles::decompress($rootRaw, $h['internal_compression']);
        file_put_contents($this->dir . '/root.bin', $root);
        $metadata = $h['metadata_length'] > 0 ? PmTiles::decompress($this->source()->read($h['metadata_offset'], $h['metadata_length']), $h['internal_compression']) : '{}';
        file_put_contents($this->dir . '/metadata.json', $metadata);
        $this->state['header'] = $h;
        $this->state['min_zoom'] = max((int) $this->state['min_zoom'], $h['min_zoom']);
        $this->state['max_zoom'] = min((int) $this->state['max_zoom'], $h['max_zoom']);
        if ($this->state['min_zoom'] > $this->state['max_zoom']) {
            throw new RuntimeException('PMTiles: the source has no tiles in the chosen zoom range');
        }
        $this->state['root_count'] = count(PmTiles::deserializeDirectory($root));
        if ($this->source instanceof HttpSource) {
            $this->state['etag'] = $this->source->etag;
        }
    }

    /**
     * Fetch the leaf directories of a batch: neighbouring leaves in one request.
     *
     * @param array<int, array<int, mixed>> $items
     * @return array<int, string> item index → raw (compressed) leaf
     */
    private function readLeaves(array $items): array
    {
        $base = (int) $this->state['header']['leaf_offset'];
        $out = [];
        $group = [];
        $flush = function () use (&$group, &$out, $base): void {
            if ([] === $group) {
                return;
            }
            $first = $group[0][1];
            $last = $group[count($group) - 1];
            $bytes = $this->source()->read($base + $first, $last[1] + $last[2] - $first);
            $this->state['directory_bytes'] += strlen($bytes);
            foreach ($group as [$k, $offset, $length]) {
                $out[$k] = substr($bytes, $offset - $first, $length);
            }
            $group = [];
        };
        foreach ($items as $k => $item) {
            if ('l' !== $item[0]) {
                continue;
            }
            $prev = [] === $group ? null : $group[count($group) - 1];
            if (null !== $prev && ($item[1] < $prev[1] + $prev[2] || $item[1] - ($prev[1] + $prev[2]) > self::GAP)) {
                $flush();
            }
            $group[] = [$k, $item[1], $item[2]];
        }
        $flush();

        return $out;
    }

    /**
     * Entries of a directory inside the area; nested leaves are read right away (rare: one leaf level is usual).
     *
     * @param resource $out
     * @param list<array{0: int, 1: int, 2: int, 3: int}> $entries
     */
    private function walk($out, array $entries, int $end, TileRanges $ranges, int $depth): void
    {
        if ($depth > 4) {
            throw new RuntimeException('PMTiles: directories nested too deep');
        }
        $n = count($entries);
        foreach ($entries as $i => $e) {
            if ($e[3] > 0) {
                $this->emit($out, $e, $ranges);
                continue;
            }
            $leafEnd = $i + 1 < $n ? $entries[$i + 1][0] : $end;
            if ($ranges->overlaps($e[0], $leafEnd)) {
                $raw = $this->source()->read((int) $this->state['header']['leaf_offset'] + $e[1], $e[2]);
                $this->state['directory_bytes'] += strlen($raw);
                $this->walk($out, PmTiles::deserializeDirectory(PmTiles::decompress($raw, (int) $this->state['header']['internal_compression'])), $leafEnd, $ranges, $depth + 1);
            }
        }
    }

    /**
     * Pieces of a tile entry inside the area → entries.bin (tile id, run, source offset, length).
     *
     * @param resource $out
     * @param array{0: int, 1: int, 2: int, 3: int} $e
     */
    private function emit($out, array $e, TileRanges $ranges): void
    {
        foreach ($ranges->intersect($e[0], $e[0] + $e[3]) as [$a, $b]) {
            fwrite($out, Writer::record($a, $b - $a, $e[1], $e[2]));
            if (++$this->state['entries'] > 10_000_000) {
                throw new RuntimeException('PMTiles: too many tile entries');
            }
        }
    }

    /**
     * Assign the new data offsets: tile data in order of first use (clustered), duplicates share their data.
     * entries.bin → out.bin (new offsets), blobs.bin (source offset, length) in download order.
     */
    private function assign(): void
    {
        $r = $this->openFile('entries.bin', 'r');
        $w = $this->openFile('out.bin', 'w');
        $blobs = $this->openFile('blobs.bin', 'w');
        $seen = [];
        $next = 0;
        $count = 0;
        $buffer = '';
        do {
            $chunk = fread($r, Writer::RECORD_BYTES * 8192);
            $buffer .= false === $chunk ? '' : $chunk;
            $n = intdiv(strlen($buffer), Writer::RECORD_BYTES);
            $write = '';
            for ($i = 0; $i < $n; ++$i) {
                [$id, $run, $src, $len] = Writer::unrecord($buffer, $i * Writer::RECORD_BYTES);
                if (!isset($seen[$src])) {
                    $seen[$src] = $next;
                    fwrite($blobs, pack('P2', $src, $len));
                    $next += $len;
                    ++$count;
                }
                $write .= Writer::record($id, $run, $seen[$src], $len);
            }
            fwrite($w, $write);
            $buffer = substr($buffer, $n * Writer::RECORD_BYTES);
        } while (false !== $chunk && '' !== $chunk);
        fclose($r);
        fclose($w);
        fclose($blobs);
        @unlink($this->dir . '/entries.bin');
        $this->state['blobs'] = $count;
        $this->state['bytes'] = $next;
        $this->state['phase'] = 'review';
    }

    private function fetch(float $until): void
    {
        $blobs = $this->openFile('blobs.bin', 'r');
        $data = $this->openFile('data.bin', 'c');
        // a step that died half way may have written more than recorded
        ftruncate($data, (int) $this->state['fetched']);
        fseek($data, 0, SEEK_END);
        $total = (int) $this->state['blobs'];
        while ($this->state['blob_index'] < $total && microtime(true) < $until) {
            // a run of blobs that lie close together in the source
            fseek($blobs, $this->state['blob_index'] * 16);
            $raw = (string) fread($blobs, 16 * 4096);
            $group = [];
            for ($i = 0, $n = intdiv(strlen($raw), 16); $i < $n; ++$i) {
                /** @var array{1: int, 2: int} $u */
                $u = unpack('P2', $raw, $i * 16);
                if ([] !== $group) {
                    $first = $group[0][0];
                    $end = $group[count($group) - 1][0] + $group[count($group) - 1][1];
                    if ($u[1] < $end || $u[1] - $end > self::GAP || $u[1] + $u[2] - $first > self::SPAN) {
                        break;
                    }
                }
                $group[] = [$u[1], $u[2]];
            }
            if ([] === $group) {
                throw new RuntimeException('PMTiles: blob list is truncated');
            }
            $first = $group[0][0];
            $last = $group[count($group) - 1];
            $bytes = $this->source()->read((int) $this->state['header']['data_offset'] + $first, $last[0] + $last[1] - $first);
            if (strlen($bytes) < $last[0] + $last[1] - $first) {
                throw new RuntimeException('PMTiles: the source returned too few bytes');
            }
            $write = '';
            foreach ($group as [$src, $len]) {
                $write .= substr($bytes, $src - $first, $len);
            }
            fwrite($data, $write);
            $this->state['fetched'] += strlen($write);
            $this->state['blob_index'] += count($group);
        }
        fclose($blobs);
        fclose($data);
        if ($this->state['blob_index'] >= $total) {
            $this->state['phase'] = 'write';
        }
    }

    private function write(): void
    {
        $merged = $this->dir . '/merged.bin';
        $counts = Writer::mergeRuns($this->dir . '/out.bin', $merged);
        $h = $this->state['header'];
        [$w, $s, $e, $n] = $this->state['bbox'];
        $bounds = [max($w, $h['min_lon']), max($s, $h['min_lat']), min($e, $h['max_lon']), min($n, $h['max_lat'])];
        $metadata = json_decode((string) file_get_contents($this->dir . '/metadata.json'), true);
        $metadata = is_array($metadata) ? $metadata : [];
        $metadata['maps_extract'] = [
            'source' => $this->source()->describe(),
            'bbox' => $this->state['bbox'],
            'min_zoom' => $this->state['min_zoom'],
            'max_zoom' => $this->state['max_zoom'],
            'date' => gmdate('c'),
        ] + (isset($this->state['label']) ? ['label' => $this->state['label']] : []);
        Writer::write($merged, $counts['entries'], $counts['addressed'], $this->dir . '/data.bin', [
            'tile_contents' => (int) $this->state['blobs'],
            'tile_compression' => $h['tile_compression'],
            'tile_type' => $h['tile_type'],
            'min_zoom' => $this->state['min_zoom'],
            'max_zoom' => $this->state['max_zoom'],
            'min_lon' => $bounds[0],
            'min_lat' => $bounds[1],
            'max_lon' => $bounds[2],
            'max_lat' => $bounds[3],
            'center_zoom' => min((int) $this->state['max_zoom'], max((int) $this->state['min_zoom'], 10)),
            'center_lon' => ($bounds[0] + $bounds[2]) / 2,
            'center_lat' => ($bounds[1] + $bounds[3]) / 2,
        ], (string) json_encode($metadata, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), (string) $this->state['target']);
        $this->state['phase'] = 'done';
        $this->state['entries'] = $counts['entries'];
        $this->cleanup();
    }

    /** @return list<array{0: int, 1: int, 2: int, 3: int}> */
    private function rootEntries(): array
    {
        static $cache = [];
        $key = $this->dir . '|' . (int) $this->state['started'];

        return $cache[$key] ??= PmTiles::deserializeDirectory((string) file_get_contents($this->dir . '/root.bin'));
    }

    private function ranges(): TileRanges
    {
        return $this->ranges ??= new TileRanges(...[...$this->state['bbox'], (int) $this->state['min_zoom'], (int) $this->state['max_zoom']]);
    }

    private function source(): Source
    {
        if (null === $this->source) {
            $src = (string) $this->state['source'];
            $this->source = str_starts_with($src, 'https://') ? new HttpSource($src, (string) $this->state['etag']) : new FileSource($src);
        }

        return $this->source;
    }

    /** @return resource */
    private function openFile(string $name, string $mode)
    {
        $handle = @fopen($this->dir . '/' . $name, $mode . 'b');
        if (false === $handle) {
            throw new RuntimeException('PMTiles: cannot open ' . $name);
        }

        return $handle;
    }

    /** Remove the work files (state.json stays) */
    private function cleanup(): void
    {
        foreach (['root.bin', 'metadata.json', 'entries.bin', 'out.bin', 'merged.bin', 'merged.bin.leaves', 'blobs.bin', 'data.bin'] as $f) {
            @unlink($this->dir . '/' . $f);
        }
        if (isset($this->state['target'])) {
            @unlink($this->state['target'] . '.part');
        }
    }

    private function save(): void
    {
        $this->state['updated'] = time();
        $tmp = $this->dir . '/state.json.' . bin2hex(random_bytes(3));
        file_put_contents($tmp, (string) json_encode($this->state, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION));
        rename($tmp, $this->dir . '/state.json');
    }
}
