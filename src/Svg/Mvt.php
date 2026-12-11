<?php

declare(strict_types=1);

namespace Klxm\Maps\Svg;

use function count;
use function gzdecode;
use function in_array;
use function is_string;
use function ord;
use function str_starts_with;
use function strlen;
use function substr;
use function unpack;

/**
 * Decoder for Mapbox Vector Tiles (MVT 2.x, protobuf) in plain PHP: layers, features, properties and geometry in tile
 * coordinates (0 … extent, y down). Gzip-compressed tiles are unpacked first.
 *
 *     $layers = Mvt::decode($bytes, ['water', 'transportation']);
 *     foreach ($layers['water']['features'] as $f) { $f['type'], $f['props'], $f['geometry'] }
 *
 * Geometry: list of parts, each a list of [x, y] – one part per point (POINT), per line (LINE) or per ring (POLYGON,
 * closed: last point = first point). Rings keep their winding (outer rings clockwise in tile coordinates, holes
 * counter-clockwise), so they can be drawn with fill-rule nonzero.
 */
final class Mvt
{
    public const int POINT = 1;
    public const int LINE = 2;
    public const int POLYGON = 3;

    /** Read position after a truncated or broken message: beyond every end */
    private const int BEYOND = PHP_INT_MAX >> 2;

    /**
     * @param list<string>|null $only names of the layers to decode, null = all
     * @return array<string, array{extent: int, features: list<array{type: int, props: array<string, string|int|float|bool>, geometry: list<list<array{0: int, 1: int}>>}>}>
     */
    public static function decode(string $data, ?array $only = null): array
    {
        if (str_starts_with($data, "\x1f\x8b")) {
            $unpacked = @gzdecode($data);
            $data = is_string($unpacked) ? $unpacked : '';
        }
        $layers = [];
        $p = 0;
        $end = strlen($data);
        while ($p < $end) {
            $key = self::varint($data, $p);
            if (3 === $key >> 3 && 2 === ($key & 7)) {
                $len = self::varint($data, $p);
                $layer = self::layer($data, $p, min($end, $p + $len), $only);
                $p += $len;
                if (null !== $layer) {
                    // a name twice (invalid, but seen in the wild): features are merged
                    if (isset($layers[$layer[0]])) {
                        array_push($layers[$layer[0]]['features'], ...$layer[1]['features']);
                    } else {
                        $layers[$layer[0]] = $layer[1];
                    }
                }
                continue;
            }
            self::skip($data, $p, $key & 7);
        }

        return $layers;
    }

    /** Zigzag decoding of a signed value (protobuf sint32/sint64, MVT geometry parameters) */
    public static function zigzag(int $n): int
    {
        return ($n >> 1) ^ -($n & 1);
    }

    /** Read a varint at $p and move $p behind it */
    public static function varint(string $s, int &$p): int
    {
        $result = 0;
        $shift = 0;
        do {
            if (!isset($s[$p])) {
                // truncated tile: jump beyond every end, all loops stop
                $p = self::BEYOND;

                return $result;
            }
            $b = ord($s[$p++]);
            $result |= ($b & 0x7f) << $shift;
            $shift += 7;
        } while ($b >= 0x80 && $shift < 64);

        return $result;
    }

    /**
     * @param list<string>|null $only
     * @return array{0: string, 1: array{extent: int, features: list<array{type: int, props: array<string, string|int|float|bool>, geometry: list<list<array{0: int, 1: int}>>}>}}|null
     */
    private static function layer(string $s, int $p, int $end, ?array $only): ?array
    {
        $name = '';
        $extent = 4096;
        $keys = [];
        $values = [];
        $features = [];
        $end = min($end, strlen($s));
        while ($p < $end) {
            $key = self::varint($s, $p);
            $field = $key >> 3;
            $wire = $key & 7;
            if (2 === $wire && in_array($field, [1, 2, 3, 4], true)) {
                $len = self::varint($s, $p);
                match ($field) {
                    1 => $name = substr($s, $p, $len),
                    2 => $features[] = [$p, $p + $len],
                    3 => $keys[] = substr($s, $p, $len),
                    4 => $values[] = self::value($s, $p, $p + $len),
                };
                $p += $len;
                if (1 === $field && null !== $only && !in_array($name, $only, true)) {
                    return null;
                }
                continue;
            }
            if (5 === $field && 0 === $wire) {
                $extent = self::varint($s, $p);
                continue;
            }
            self::skip($s, $p, $wire);
        }
        if ('' === $name || (null !== $only && !in_array($name, $only, true))) {
            return null;
        }

        $out = [];
        foreach ($features as [$start, $stop]) {
            $feature = self::feature($s, $start, $stop, $keys, $values);
            if (null !== $feature) {
                $out[] = $feature;
            }
        }

        return [$name, ['extent' => $extent > 0 ? $extent : 4096, 'features' => $out]];
    }

    /**
     * @param list<string> $keys
     * @param list<string|int|float|bool|null> $values
     * @return array{type: int, props: array<string, string|int|float|bool>, geometry: list<list<array{0: int, 1: int}>>}|null
     */
    private static function feature(string $s, int $p, int $end, array $keys, array $values): ?array
    {
        $type = 0;
        $props = [];
        $geometry = [];
        while ($p < $end) {
            $key = self::varint($s, $p);
            $field = $key >> 3;
            $wire = $key & 7;
            if (2 === $field && 2 === $wire) {
                $len = self::varint($s, $p);
                $stop = $p + $len;
                while ($p < $stop) {
                    $k = $keys[self::varint($s, $p)] ?? null;
                    $v = $values[self::varint($s, $p)] ?? null;
                    if (null !== $k && null !== $v) {
                        $props[$k] = $v;
                    }
                }
                continue;
            }
            if (3 === $field && 0 === $wire) {
                $type = self::varint($s, $p);
                continue;
            }
            if (4 === $field && 2 === $wire) {
                $len = self::varint($s, $p);
                $stop = $p + $len;
                $geometry = [$p, $stop];
                $p = $stop;
                continue;
            }
            self::skip($s, $p, $wire);
        }
        if ($type < 1 || $type > 3 || [] === $geometry) {
            return null;
        }

        return ['type' => $type, 'props' => $props, 'geometry' => self::geometry($s, $geometry[0], $geometry[1], $type)];
    }

    /**
     * Geometry commands: MoveTo (1), LineTo (2), ClosePath (7), parameters zigzag-encoded and relative to the cursor.
     *
     * @return list<list<array{0: int, 1: int}>>
     */
    private static function geometry(string $s, int $p, int $end, int $type): array
    {
        $parts = [];
        $part = [];
        $x = 0;
        $y = 0;
        while ($p < $end) {
            $command = self::varint($s, $p);
            $id = $command & 7;
            $count = $command >> 3;
            if (7 === $id) {
                if (count($part) > 1) {
                    $part[] = $part[0];
                    $parts[] = $part;
                }
                $part = [];
                continue;
            }
            if (1 !== $id && 2 !== $id) {
                break;
            }
            for ($i = 0; $i < $count && $p < $end; ++$i) {
                $x += self::zigzag(self::varint($s, $p));
                $y += self::zigzag(self::varint($s, $p));
                if (1 === $id) {
                    if (self::POINT === $type) {
                        $parts[] = [[$x, $y]];
                        continue;
                    }
                    if (count($part) > 1) {
                        $parts[] = $part;
                    }
                    $part = [[$x, $y]];
                } else {
                    $part[] = [$x, $y];
                }
            }
        }
        // lines end without ClosePath; unclosed rings of polygons are dropped (invalid)
        if (self::LINE === $type && count($part) > 1) {
            $parts[] = $part;
        }

        return $parts;
    }

    /** Value message: string, float, double, int64, uint64, sint64 or bool */
    private static function value(string $s, int $p, int $end): string|int|float|bool|null
    {
        $value = null;
        while ($p < $end) {
            $key = self::varint($s, $p);
            $field = $key >> 3;
            $wire = $key & 7;
            switch (true) {
                case 1 === $field && 2 === $wire:
                    $len = self::varint($s, $p);
                    $value = substr($s, $p, $len);
                    $p += $len;
                    break;
                case 2 === $field && 5 === $wire:
                    $value = (float) (unpack('g', substr($s, $p, 4))[1] ?? 0.0);
                    $p += 4;
                    break;
                case 3 === $field && 1 === $wire:
                    $value = (float) (unpack('e', substr($s, $p, 8))[1] ?? 0.0);
                    $p += 8;
                    break;
                case (4 === $field || 5 === $field) && 0 === $wire:
                    $value = self::varint($s, $p);
                    break;
                case 6 === $field && 0 === $wire:
                    $value = self::zigzag(self::varint($s, $p));
                    break;
                case 7 === $field && 0 === $wire:
                    $value = 0 !== self::varint($s, $p);
                    break;
                default:
                    self::skip($s, $p, $wire);
            }
        }

        return $value;
    }

    /** Skip a field of an unknown number */
    private static function skip(string $s, int &$p, int $wire): void
    {
        match ($wire) {
            0 => self::varint($s, $p),
            1 => $p += 8,
            2 => $p += self::varint($s, $p),
            5 => $p += 4,
            // groups (3/4) are not used by MVT: stop reading
            default => $p = self::BEYOND,
        };
    }
}
