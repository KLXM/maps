<?php

namespace Klxm\Maps\PmTiles;

use RuntimeException;

use function count;
use function fclose;
use function fopen;
use function fread;
use function fwrite;
use function intdiv;
use function is_resource;
use function pack;
use function rename;
use function stream_copy_to_stream;
use function strlen;
use function unlink;
use function unpack;

/**
 * Writes a PMTiles v3 archive: header, root directory, metadata, leaf directories, tile data (clustered, directories
 * gzip-compressed). Entries come from a binary file of fixed-size records (see RECORD), sorted by tile id; the tile
 * data is a file whose offsets the entries reference. Everything streams – only one leaf is in memory at a time.
 */
final class Writer
{
    /** One entry: tile id, run length, offset, length – 4 × unsigned 64 bit little endian */
    public const string RECORD = 'P4';
    public const int RECORD_BYTES = 32;

    public static function record(int $tileId, int $runLength, int $offset, int $length): string
    {
        return pack(self::RECORD, $tileId, $runLength, $offset, $length);
    }

    /** @return array{0: int, 1: int, 2: int, 3: int} [tileId, runLength, offset, length] */
    public static function unrecord(string $bytes, int $at = 0): array
    {
        /** @var array{1: int, 2: int, 3: int, 4: int} $u */
        $u = unpack(self::RECORD, $bytes, $at);

        return [$u[1], $u[2], $u[3], $u[4]];
    }

    /**
     * Merge neighbouring entries that continue a run (same tile data, consecutive ids) – the input of an extract is
     * cut into pieces at the area border, inside it the pieces belong together again.
     *
     * @return array{entries: int, addressed: int}
     */
    public static function mergeRuns(string $in, string $out): array
    {
        $r = self::open($in, 'r');
        $w = self::open($out, 'w');
        $cur = null;
        $entries = $addressed = 0;
        $buffer = '';
        while (true) {
            $chunk = fread($r, self::RECORD_BYTES * 4096);
            $buffer .= false === $chunk ? '' : $chunk;
            $n = intdiv(strlen($buffer), self::RECORD_BYTES);
            for ($i = 0; $i < $n; ++$i) {
                $e = self::unrecord($buffer, $i * self::RECORD_BYTES);
                if (null !== $cur && $e[0] === $cur[0] + $cur[1] && $e[2] === $cur[2] && $e[3] === $cur[3]) {
                    $cur[1] += $e[1];
                    continue;
                }
                if (null !== $cur && $e[0] < $cur[0] + $cur[1]) {
                    throw new RuntimeException('PMTiles: entries are not sorted');
                }
                if (null !== $cur) {
                    fwrite($w, self::record(...$cur));
                    ++$entries;
                    $addressed += $cur[1];
                }
                $cur = $e;
            }
            $buffer = (string) substr($buffer, $n * self::RECORD_BYTES);
            if (false === $chunk || '' === $chunk) {
                break;
            }
        }
        if (null !== $cur) {
            fwrite($w, self::record(...$cur));
            ++$entries;
            $addressed += $cur[1];
        }
        fclose($r);
        fclose($w);

        return ['entries' => $entries, 'addressed' => $addressed];
    }

    /**
     * Write the archive.
     *
     * @param string $entriesFile records sorted by tile id, offsets relative to $dataFile, runs merged (mergeRuns)
     * @param array<string, int|float|bool> $header tile_compression, tile_type, min/max_zoom, bounds, center,
     *                                               tile_contents (the remaining fields are computed)
     */
    public static function write(string $entriesFile, int $entryCount, int $addressed, string $dataFile, array $header, string $metadataJson, string $target): void
    {
        [$root, $leaves] = self::directories($entriesFile, $entryCount);
        $metadata = PmTiles::compress($metadataJson, PmTiles::COMPRESSION_GZIP);
        $dataLength = (int) @filesize($dataFile);

        $h = $header;
        $h['root_offset'] = PmTiles::HEADER_BYTES;
        $h['root_length'] = strlen($root);
        $h['metadata_offset'] = $h['root_offset'] + $h['root_length'];
        $h['metadata_length'] = strlen($metadata);
        $h['leaf_offset'] = $h['metadata_offset'] + $h['metadata_length'];
        $h['leaf_length'] = '' === $leaves ? 0 : (int) filesize($leaves);
        $h['data_offset'] = $h['leaf_offset'] + $h['leaf_length'];
        $h['data_length'] = $dataLength;
        $h['addressed_tiles'] = $addressed;
        $h['tile_entries'] = $entryCount;
        $h['clustered'] = true;
        $h['internal_compression'] = PmTiles::COMPRESSION_GZIP;

        $tmp = $target . '.part';
        $w = self::open($tmp, 'w');
        fwrite($w, PmTiles::serializeHeader($h) . $root . $metadata);
        foreach (('' === $leaves ? [] : [$leaves]) + ($dataLength > 0 ? [1 => $dataFile] : []) as $file) {
            $r = self::open($file, 'r');
            stream_copy_to_stream($r, $w);
            fclose($r);
        }
        fclose($w);
        if ('' !== $leaves) {
            @unlink($leaves);
        }
        if (!@rename($tmp, $target)) {
            @unlink($tmp);
            throw new RuntimeException('PMTiles: cannot write the archive');
        }
    }

    /**
     * Root directory (compressed) and the file with the leaf directories ('' when the root holds all entries).
     *
     * @return array{0: string, 1: string}
     */
    private static function directories(string $entriesFile, int $entryCount): array
    {
        $max = PmTiles::ROOT_BYTES - PmTiles::HEADER_BYTES;
        if ($entryCount <= 16384) {
            $root = PmTiles::compress(PmTiles::serializeDirectory(self::readEntries($entriesFile, 0, $entryCount)), PmTiles::COMPRESSION_GZIP);
            if (strlen($root) <= $max) {
                return [$root, ''];
            }
        }
        $leafSize = max(4096, (int) ceil($entryCount / 1200));
        $leafFile = $entriesFile . '.leaves';
        while (true) {
            $w = self::open($leafFile, 'w');
            $rootEntries = [];
            $offset = 0;
            for ($start = 0; $start < $entryCount; $start += $leafSize) {
                $entries = self::readEntries($entriesFile, $start, min($leafSize, $entryCount - $start));
                $leaf = PmTiles::compress(PmTiles::serializeDirectory($entries), PmTiles::COMPRESSION_GZIP);
                fwrite($w, $leaf);
                $rootEntries[] = [$entries[0][0], $offset, strlen($leaf), 0];
                $offset += strlen($leaf);
            }
            fclose($w);
            $root = PmTiles::compress(PmTiles::serializeDirectory($rootEntries), PmTiles::COMPRESSION_GZIP);
            if (strlen($root) <= $max) {
                return [$root, $leafFile];
            }
            $leafSize *= 2;
        }
    }

    /**
     * Directory entries [tileId, offset, length, runLength] of records $start … $start + $count - 1.
     *
     * @return list<array{0: int, 1: int, 2: int, 3: int}>
     */
    private static function readEntries(string $file, int $start, int $count): array
    {
        $r = self::open($file, 'r');
        fseek($r, $start * self::RECORD_BYTES);
        $bytes = '';
        $want = $count * self::RECORD_BYTES;
        while (strlen($bytes) < $want) {
            $chunk = fread($r, $want - strlen($bytes));
            if (false === $chunk || '' === $chunk) {
                break;
            }
            $bytes .= $chunk;
        }
        fclose($r);
        $out = [];
        for ($i = 0, $n = intdiv(strlen($bytes), self::RECORD_BYTES); $i < $n; ++$i) {
            [$id, $run, $offset, $length] = self::unrecord($bytes, $i * self::RECORD_BYTES);
            $out[] = [$id, $offset, $length, $run];
        }
        if (count($out) !== $count) {
            throw new RuntimeException('PMTiles: entry file is truncated');
        }

        return $out;
    }

    /** @return resource */
    private static function open(string $file, string $mode)
    {
        $handle = @fopen($file, $mode . 'b');
        if (!is_resource($handle)) {
            throw new RuntimeException('PMTiles: cannot open ' . basename($file));
        }

        return $handle;
    }
}
