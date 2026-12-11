<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests\Svg;

/**
 * Minimal MVT encoder for test fixtures: layers with features (type, properties, geometry as parts of [x, y]).
 */
final class MvtEncoder
{
    /**
     * @param array<string, list<array{type: int, props?: array<string, mixed>, parts: list<list<array{0: int, 1: int}>>}>> $layers
     */
    public static function tile(array $layers, int $extent = 4096): string
    {
        $tile = '';
        foreach ($layers as $name => $features) {
            $keys = [];
            $values = [];
            $body = self::field(15, 0, self::varint(2)) . self::bytes(1, $name);
            foreach ($features as $f) {
                $tags = '';
                foreach ($f['props'] ?? [] as $k => $v) {
                    $ki = $keys[$k] ??= count($keys);
                    $vk = get_debug_type($v) . ':' . var_export($v, true);
                    $vi = $values[$vk] ??= [count($values), $v];
                    $tags .= self::varint($ki) . self::varint($vi[0]);
                }
                $feature = ('' !== $tags ? self::bytes(2, $tags) : '') . self::field(3, 0, self::varint($f['type'])) . self::bytes(4, self::geometry($f['type'], $f['parts']));
                $body .= self::bytes(2, $feature);
            }
            foreach (array_keys($keys) as $k) {
                $body .= self::bytes(3, (string) $k);
            }
            foreach ($values as [, $v]) {
                $body .= self::bytes(4, self::value($v));
            }
            $body .= self::field(5, 0, self::varint($extent));
            $tile .= self::bytes(3, $body);
        }

        return $tile;
    }

    public static function varint(int $n): string
    {
        $out = '';
        do {
            $b = $n & 0x7f;
            $n = ($n >> 7) & (PHP_INT_MAX >> 6);
            $out .= chr($n > 0 ? $b | 0x80 : $b);
        } while ($n > 0);

        return $out;
    }

    public static function zigzag(int $n): int
    {
        return ($n << 1) ^ ($n >> 63);
    }

    /** @param list<list<array{0: int, 1: int}>> $parts */
    private static function geometry(int $type, array $parts): string
    {
        $out = '';
        $x = $y = 0;
        $move = static function (array $p) use (&$x, &$y): string {
            $s = self::varint(self::zigzag($p[0] - $x)) . self::varint(self::zigzag($p[1] - $y));
            [$x, $y] = $p;

            return $s;
        };
        if (1 === $type) {
            $out .= self::varint((count($parts) << 3) | 1);
            foreach ($parts as $part) {
                $out .= $move($part[0]);
            }

            return $out;
        }
        foreach ($parts as $part) {
            if (3 === $type) {
                array_pop($part); // closed by ClosePath
            }
            $out .= self::varint((1 << 3) | 1) . $move($part[0]);
            $out .= self::varint(((count($part) - 1) << 3) | 2);
            foreach (array_slice($part, 1) as $p) {
                $out .= $move($p);
            }
            if (3 === $type) {
                $out .= self::varint((1 << 3) | 7);
            }
        }

        return $out;
    }

    private static function value(mixed $v): string
    {
        return match (true) {
            is_string($v) => self::bytes(1, $v),
            is_float($v) => self::field(3, 1, pack('e', $v)),
            is_bool($v) => self::field(7, 0, self::varint($v ? 1 : 0)),
            is_int($v) && $v < 0 => self::field(6, 0, self::varint(self::zigzag($v))),
            default => self::field(5, 0, self::varint((int) $v)),
        };
    }

    private static function field(int $number, int $wire, string $payload): string
    {
        return self::varint(($number << 3) | $wire) . $payload;
    }

    private static function bytes(int $number, string $payload): string
    {
        return self::field($number, 2, self::varint(strlen($payload)) . $payload);
    }
}
