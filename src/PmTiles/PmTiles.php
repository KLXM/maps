<?php

namespace Klxm\Maps\PmTiles;

use RuntimeException;

use function count;
use function gzdecode;
use function gzencode;
use function is_string;
use function ord;
use function pack;
use function strlen;
use function substr;
use function unpack;

/**
 * PMTiles v3 (https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md): header, varints, directories,
 * Hilbert tile ids. Pure functions, no I/O – the readers and the extractor build on them.
 *
 * Directory entries are lists [tileId, offset, length, runLength]; runLength 0 = pointer to a leaf directory
 * (offset/length relative to the leaf directory section), otherwise a tile (offset/length relative to the tile data
 * section) repeated for runLength consecutive tile ids.
 */
final class PmTiles
{
    public const int HEADER_BYTES = 127;
    /** The first request of a reader: header + root directory must fit in it */
    public const int ROOT_BYTES = 16384;

    public const int COMPRESSION_UNKNOWN = 0;
    public const int COMPRESSION_NONE = 1;
    public const int COMPRESSION_GZIP = 2;
    public const int COMPRESSION_BROTLI = 3;
    public const int COMPRESSION_ZSTD = 4;

    public const int TILE_UNKNOWN = 0;
    public const int TILE_MVT = 1;
    public const int TILE_PNG = 2;
    public const int TILE_JPEG = 3;
    public const int TILE_WEBP = 4;
    public const int TILE_AVIF = 5;

    /** Highest zoom whose tile ids fit into the 64-bit integers of PHP (spec: 26 for JavaScript doubles) */
    public const int MAX_ZOOM = 26;

    /** Read an unsigned LEB128 varint at $pos (advanced) */
    public static function readVarint(string $buf, int &$pos): int
    {
        $value = 0;
        $shift = 0;
        $len = strlen($buf);
        while (true) {
            if ($pos >= $len) {
                throw new RuntimeException('PMTiles: truncated varint');
            }
            $byte = ord($buf[$pos++]);
            if ($shift > 56) {
                throw new RuntimeException('PMTiles: varint too long');
            }
            $value |= ($byte & 0x7F) << $shift;
            if ($byte < 0x80) {
                return $value;
            }
            $shift += 7;
        }
    }

    /** Unsigned LEB128 varint (values 0 … PHP_INT_MAX) */
    public static function writeVarint(int $value): string
    {
        if ($value < 0) {
            throw new RuntimeException('PMTiles: negative varint');
        }
        $out = '';
        while ($value >= 0x80) {
            $out .= \chr(($value & 0x7F) | 0x80);
            $value >>= 7;
        }

        return $out . \chr($value);
    }

    /** Number of tiles on all zoom levels below $z: (4^z - 1) / 3 */
    public static function zoomBase(int $z): int
    {
        return intdiv((1 << (2 * $z)) - 1, 3);
    }

    /** Tile id on the Hilbert curve of its zoom level, plus the tiles of all lower zoom levels */
    public static function zxyToTileId(int $z, int $x, int $y): int
    {
        if ($z < 0 || $z > self::MAX_ZOOM) {
            throw new RuntimeException('PMTiles: zoom out of range');
        }
        $n = 1 << $z;
        if ($x < 0 || $y < 0 || $x >= $n || $y >= $n) {
            throw new RuntimeException('PMTiles: tile outside its zoom level');
        }

        return self::zoomBase($z) + self::hilbertIndex($z, $x, $y);
    }

    /** Position on the Hilbert curve of order $z (0 … 4^z - 1) – port of the reference implementation */
    public static function hilbertIndex(int $z, int $x, int $y): int
    {
        $d = 0;
        for ($s = $z > 0 ? 1 << ($z - 1) : 0; $s > 0; $s >>= 1) {
            $rx = ($x & $s) > 0 ? 1 : 0;
            $ry = ($y & $s) > 0 ? 1 : 0;
            $d += $s * $s * ((3 * $rx) ^ $ry);
            if (0 === $ry) {
                if (1 === $rx) {
                    $x = $s - 1 - $x;
                    $y = $s - 1 - $y;
                }
                [$x, $y] = [$y, $x];
            }
        }

        return $d;
    }

    /** @return array{0: int, 1: int, 2: int} [z, x, y] */
    public static function tileIdToZxy(int $id): array
    {
        if ($id < 0) {
            throw new RuntimeException('PMTiles: negative tile id');
        }
        $z = 0;
        while ($z <= self::MAX_ZOOM && self::zoomBase($z + 1) <= $id) {
            ++$z;
        }
        if ($z > self::MAX_ZOOM) {
            throw new RuntimeException('PMTiles: tile id too large');
        }
        $t = $id - self::zoomBase($z);
        $x = 0;
        $y = 0;
        for ($s = 1; $s < (1 << $z); $s <<= 1) {
            $rx = 1 & ($t >> 1);
            $ry = 1 & ($t ^ $rx);
            if (0 === $ry) {
                if (1 === $rx) {
                    $x = $s - 1 - $x;
                    $y = $s - 1 - $y;
                }
                [$x, $y] = [$y, $x];
            }
            $x += $s * $rx;
            $y += $s * $ry;
            $t >>= 2;
        }

        return [$z, $x, $y];
    }

    /**
     * Header of an archive (the first 127 bytes).
     *
     * @return array{root_offset: int, root_length: int, metadata_offset: int, metadata_length: int, leaf_offset: int, leaf_length: int, data_offset: int, data_length: int, addressed_tiles: int, tile_entries: int, tile_contents: int, clustered: bool, internal_compression: int, tile_compression: int, tile_type: int, min_zoom: int, max_zoom: int, min_lon: float, min_lat: float, max_lon: float, max_lat: float, center_zoom: int, center_lon: float, center_lat: float}
     */
    public static function parseHeader(string $bytes): array
    {
        if (strlen($bytes) < self::HEADER_BYTES || 'PMTiles' !== substr($bytes, 0, 7)) {
            throw new RuntimeException('PMTiles: not a PMTiles archive');
        }
        if (3 !== ord($bytes[7])) {
            throw new RuntimeException('PMTiles: only version 3 is supported (found ' . ord($bytes[7]) . ')');
        }
        /** @var array<string, int> $u */
        $u = unpack('Proot_offset/Proot_length/Pmetadata_offset/Pmetadata_length/Pleaf_offset/Pleaf_length/Pdata_offset/Pdata_length/Paddressed_tiles/Ptile_entries/Ptile_contents', $bytes, 8);
        $i32 = static function (int $offset) use ($bytes): int {
            $v = (int) unpack('V', $bytes, $offset)[1];

            return $v >= 0x80000000 ? $v - 0x100000000 : $v;
        };

        return $u + [
            'clustered' => 1 === ord($bytes[96]),
            'internal_compression' => ord($bytes[97]),
            'tile_compression' => ord($bytes[98]),
            'tile_type' => ord($bytes[99]),
            'min_zoom' => ord($bytes[100]),
            'max_zoom' => ord($bytes[101]),
            'min_lon' => $i32(102) / 1e7,
            'min_lat' => $i32(106) / 1e7,
            'max_lon' => $i32(110) / 1e7,
            'max_lat' => $i32(114) / 1e7,
            'center_zoom' => ord($bytes[118]),
            'center_lon' => $i32(119) / 1e7,
            'center_lat' => $i32(123) / 1e7,
        ];
    }

    /** @param array<string, int|float|bool> $h fields as returned by parseHeader() */
    public static function serializeHeader(array $h): string
    {
        $i32 = static fn (float $deg): string => pack('V', (int) round($deg * 1e7) & 0xFFFFFFFF);

        return 'PMTiles' . \chr(3)
            . pack('P11', $h['root_offset'], $h['root_length'], $h['metadata_offset'], $h['metadata_length'], $h['leaf_offset'],
                $h['leaf_length'], $h['data_offset'], $h['data_length'], $h['addressed_tiles'], $h['tile_entries'], $h['tile_contents'])
            . \chr(empty($h['clustered']) ? 0 : 1)
            . \chr((int) $h['internal_compression']) . \chr((int) $h['tile_compression']) . \chr((int) $h['tile_type'])
            . \chr((int) $h['min_zoom']) . \chr((int) $h['max_zoom'])
            . $i32((float) $h['min_lon']) . $i32((float) $h['min_lat']) . $i32((float) $h['max_lon']) . $i32((float) $h['max_lat'])
            . \chr((int) $h['center_zoom']) . $i32((float) $h['center_lon']) . $i32((float) $h['center_lat']);
    }

    /**
     * Entries of an (uncompressed) directory.
     *
     * @return list<array{0: int, 1: int, 2: int, 3: int}> [tileId, offset, length, runLength]
     */
    public static function deserializeDirectory(string $buf): array
    {
        $pos = 0;
        $n = self::readVarint($buf, $pos);
        if ($n > strlen($buf)) {
            throw new RuntimeException('PMTiles: corrupt directory');
        }
        $ids = $runs = $lengths = [];
        $last = 0;
        for ($i = 0; $i < $n; ++$i) {
            $last += self::readVarint($buf, $pos);
            $ids[] = $last;
        }
        for ($i = 0; $i < $n; ++$i) {
            $runs[] = self::readVarint($buf, $pos);
        }
        for ($i = 0; $i < $n; ++$i) {
            $lengths[] = self::readVarint($buf, $pos);
        }
        $entries = [];
        for ($i = 0; $i < $n; ++$i) {
            $v = self::readVarint($buf, $pos);
            if (0 === $v && $i > 0) {
                $offset = $entries[$i - 1][1] + $entries[$i - 1][2];
            } else {
                $offset = $v - 1;
            }
            $entries[] = [$ids[$i], $offset, $lengths[$i], $runs[$i]];
        }

        return $entries;
    }

    /** @param list<array{0: int, 1: int, 2: int, 3: int}> $entries sorted by tile id */
    public static function serializeDirectory(array $entries): string
    {
        $out = self::writeVarint(count($entries));
        $last = 0;
        foreach ($entries as $e) {
            $out .= self::writeVarint($e[0] - $last);
            $last = $e[0];
        }
        foreach ($entries as $e) {
            $out .= self::writeVarint($e[3]);
        }
        foreach ($entries as $e) {
            $out .= self::writeVarint($e[2]);
        }
        foreach ($entries as $i => $e) {
            $contiguous = $i > 0 && $e[1] === $entries[$i - 1][1] + $entries[$i - 1][2];
            $out .= $contiguous ? "\0" : self::writeVarint($e[1] + 1);
        }

        return $out;
    }

    public static function decompress(string $data, int $compression): string
    {
        return match ($compression) {
            self::COMPRESSION_NONE, self::COMPRESSION_UNKNOWN => $data,
            self::COMPRESSION_GZIP => is_string($out = @gzdecode($data)) ? $out : throw new RuntimeException('PMTiles: gzip data is corrupt'),
            default => throw new RuntimeException('PMTiles: compression ' . $compression . ' is not supported (only gzip and none)'),
        };
    }

    public static function compress(string $data, int $compression): string
    {
        return match ($compression) {
            self::COMPRESSION_NONE => $data,
            self::COMPRESSION_GZIP => (string) gzencode($data, 9),
            default => throw new RuntimeException('PMTiles: compression ' . $compression . ' is not supported'),
        };
    }

    /**
     * Entry of a directory for a tile id: the tile entry containing it, the leaf pointer covering it, or null.
     *
     * @param list<array{0: int, 1: int, 2: int, 3: int}> $entries
     * @return array{0: int, 1: int, 2: int, 3: int}|null
     */
    public static function findTile(array $entries, int $tileId): ?array
    {
        $lo = 0;
        $hi = count($entries) - 1;
        while ($lo <= $hi) {
            $mid = ($lo + $hi) >> 1;
            $cmp = $tileId - $entries[$mid][0];
            if ($cmp > 0) {
                $lo = $mid + 1;
            } elseif ($cmp < 0) {
                $hi = $mid - 1;
            } else {
                return $entries[$mid];
            }
        }
        if ($hi >= 0) {
            $e = $entries[$hi];
            if (0 === $e[3] || $tileId - $e[0] < $e[3]) {
                return $e;
            }
        }

        return null;
    }

    /** Tile x/y of a longitude/latitude at zoom $z (Web Mercator, clamped to the world) @return array{0: int, 1: int} */
    public static function lonLatToTile(float $lon, float $lat, int $z): array
    {
        $n = 1 << $z;
        $lat = max(-85.0511287798, min(85.0511287798, $lat));
        $x = (int) floor(($lon + 180.0) / 360.0 * $n);
        $rad = deg2rad($lat);
        $y = (int) floor((1.0 - log(tan($rad) + 1.0 / cos($rad)) / M_PI) / 2.0 * $n);

        return [max(0, min($n - 1, $x)), max(0, min($n - 1, $y))];
    }

    /** Name of a tile type (mvt, png …) */
    public static function tileTypeName(int $type): string
    {
        return match ($type) {
            self::TILE_MVT => 'mvt',
            self::TILE_PNG => 'png',
            self::TILE_JPEG => 'jpeg',
            self::TILE_WEBP => 'webp',
            self::TILE_AVIF => 'avif',
            default => 'unknown',
        };
    }
}
