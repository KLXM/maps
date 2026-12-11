<?php

namespace Klxm\Maps\Cache;

use Generator;
use InvalidArgumentException;

use function atan;
use function count;
use function deg2rad;
use function floor;
use function is_array;
use function is_numeric;
use function log;
use function max;
use function min;
use function tan;

/**
 * Web-Mercator tile math (XYZ scheme as MapLibre requests it). Pure.
 * A bbox is [west, south, east, north] in degrees; areas across the antimeridian are not supported.
 */
final class TileMath
{
    /** Web-Mercator limit */
    public const float MAX_LAT = 85.0511287798;

    /** Highest zoom level that may be pre-filled */
    public const int MAX_ZOOM = 18;

    public static function lngToX(float $lng, int $zoom): int
    {
        $n = 2 ** $zoom;

        return (int) max(0, min($n - 1, floor(($lng + 180.0) / 360.0 * $n)));
    }

    public static function latToY(float $lat, int $zoom): int
    {
        $n = 2 ** $zoom;
        $lat = deg2rad(max(-self::MAX_LAT, min(self::MAX_LAT, $lat)));
        $y = (1.0 - log(tan($lat) + 1.0 / cos($lat)) / M_PI) / 2.0 * $n;

        return (int) max(0, min($n - 1, floor($y)));
    }

    /** North-west corner of a tile: [lng, lat] */
    public static function tileToLngLat(int $x, int $y, int $zoom): array
    {
        $n = 2 ** $zoom;

        return [$x / $n * 360.0 - 180.0, rad2deg(atan(sinh(M_PI * (1 - 2 * $y / $n))))];
    }

    /**
     * Valid bbox or null: four numbers, west < east, south < north, inside the world.
     *
     * @return array{0: float, 1: float, 2: float, 3: float}|null
     */
    public static function cleanBbox(mixed $bbox): ?array
    {
        if (is_string($bbox)) {
            $bbox = preg_split('/[\s,;]+/', trim($bbox)) ?: [];
        }
        if (!is_array($bbox) || 4 !== count($bbox)) {
            return null;
        }
        $bbox = array_values($bbox);
        foreach ($bbox as $v) {
            if (!is_numeric($v)) {
                return null;
            }
        }
        [$w, $s, $e, $n] = array_map(floatval(...), $bbox);
        if ($w < -180 || $e > 180 || $s < -90 || $n > 90 || $w >= $e || $s >= $n) {
            return null;
        }

        return [$w, $s, $e, $n];
    }

    /**
     * Tile range of a bbox at one zoom level.
     *
     * @param array{0: float, 1: float, 2: float, 3: float} $bbox
     * @return array{x0: int, x1: int, y0: int, y1: int}
     */
    public static function range(array $bbox, int $zoom): array
    {
        [$w, $s, $e, $n] = $bbox;

        return ['x0' => self::lngToX($w, $zoom), 'x1' => self::lngToX($e, $zoom), 'y0' => self::latToY($n, $zoom), 'y1' => self::latToY($s, $zoom)];
    }

    /**
     * Number of tiles of a bbox over a zoom range (without building the list).
     *
     * @param array{0: float, 1: float, 2: float, 3: float} $bbox
     */
    public static function count(array $bbox, int $minZoom, int $maxZoom): int
    {
        $total = 0;
        for ($z = max(0, $minZoom); $z <= min(self::MAX_ZOOM, $maxZoom); ++$z) {
            $r = self::range($bbox, $z);
            $total += ($r['x1'] - $r['x0'] + 1) * ($r['y1'] - $r['y0'] + 1);
        }

        return $total;
    }

    /**
     * Tiles of a bbox, zoom level by zoom level (coarse first). Throws if more than $cap tiles.
     *
     * @param array{0: float, 1: float, 2: float, 3: float} $bbox
     * @return Generator<int, array{z: int, x: int, y: int}>
     */
    public static function tiles(array $bbox, int $minZoom, int $maxZoom, int $cap): Generator
    {
        $count = self::count($bbox, $minZoom, $maxZoom);
        if ($count > $cap) {
            throw new InvalidArgumentException('Too many tiles: ' . $count . ' (at most ' . $cap . ').');
        }
        for ($z = max(0, $minZoom); $z <= min(self::MAX_ZOOM, $maxZoom); ++$z) {
            $r = self::range($bbox, $z);
            for ($x = $r['x0']; $x <= $r['x1']; ++$x) {
                for ($y = $r['y0']; $y <= $r['y1']; ++$y) {
                    yield ['z' => $z, 'x' => $x, 'y' => $y];
                }
            }
        }
    }

    /**
     * URL of a tile from a template ({z}, {x}, {y}; scheme "tms" flips y). Null for templates with other
     * placeholders ({quadkey}, {bbox-epsg-3857}, {s} …).
     */
    public static function url(string $template, int $z, int $x, int $y, string $scheme = 'xyz'): ?string
    {
        if (1 === preg_match('/\{(?!z\}|x\}|y\})[^}]*\}/', $template)) {
            return null;
        }
        if ('tms' === $scheme) {
            $y = (2 ** $z) - 1 - $y;
        }

        return strtr($template, ['{z}' => (string) $z, '{x}' => (string) $x, '{y}' => (string) $y]);
    }

    /**
     * Bounding box of GeoJSON (any geometry, FeatureCollection, Feature), null without coordinates.
     *
     * @return array{0: float, 1: float, 2: float, 3: float}|null
     */
    public static function bboxOfGeoJson(mixed $geojson): ?array
    {
        $box = [INF, INF, -INF, -INF];
        $walk = static function (mixed $node) use (&$walk, &$box): void {
            if (!is_array($node)) {
                return;
            }
            if (isset($node[0], $node[1]) && is_numeric($node[0]) && is_numeric($node[1]) && !is_array($node[0])) {
                $box = [min($box[0], (float) $node[0]), min($box[1], (float) $node[1]), max($box[2], (float) $node[0]), max($box[3], (float) $node[1])];

                return;
            }
            foreach (['features', 'geometry', 'geometries', 'coordinates'] as $key) {
                if (isset($node[$key])) {
                    $walk($node[$key]);
                }
            }
            if (array_is_list($node)) {
                foreach ($node as $child) {
                    $walk($child);
                }
            }
        };
        $walk($geojson);
        if (INF === $box[0]) {
            return null;
        }

        return self::cleanBbox($box) ?? null;
    }
}
