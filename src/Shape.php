<?php

namespace Klxm\Maps;

use function count;
use function is_array;
use function is_numeric;
use function is_string;
use function json_decode;
use function json_encode;
use function round;

/**
 * Shape of the picker (data-vector-picker-shapes): one GeoJSON Feature – Polygon (outer ring), LineString, Point, or
 * a circle as Point with properties.radius in metres. Pure functions, usable without REDAXO.
 *
 *     $shape = Shape::parse($record->getValue('area'));      // normalized Feature (array) or null
 *     Shape::contains($shape, new Point(51.43, 6.77));       // delivery area: is the address inside?
 *     echo Maps::map()->shape($shape)->render();             // draw it
 */
final class Shape
{
    /** Kinds of shapes of the picker */
    public const array TYPES = ['point', 'polygon', 'line', 'circle'];

    /** Most vertices of a stored shape */
    public const int MAX_VERTICES = 5000;

    /**
     * Normalized Feature of a stored value (JSON text or array; Feature, geometry or the first feature of a
     * FeatureCollection), coordinates rounded to 6 decimals; null when empty or invalid.
     *
     * @return array{type: 'Feature', properties: array<string, mixed>, geometry: array{type: string, coordinates: array<mixed>}}|null
     */
    public static function parse(mixed $value): ?array
    {
        if (is_string($value)) {
            $value = '' === trim($value) ? null : json_decode($value, true);
        }
        if (!is_array($value)) {
            return null;
        }
        if ('FeatureCollection' === ($value['type'] ?? null)) {
            $value = $value['features'][0] ?? null;
            if (!is_array($value)) {
                return null;
            }
        }
        $props = 'Feature' === ($value['type'] ?? null) && is_array($value['properties'] ?? null) ? $value['properties'] : [];
        $geometry = 'Feature' === ($value['type'] ?? null) ? ($value['geometry'] ?? null) : $value;
        if (!is_array($geometry) || !is_array($geometry['coordinates'] ?? null)) {
            return null;
        }
        $c = $geometry['coordinates'];
        switch ($geometry['type'] ?? null) {
            case 'Point':
                $p = self::position($c);
                if (null === $p) {
                    return null;
                }
                $radius = $props['radius'] ?? null;
                $props = is_numeric($radius) && (float) $radius > 0 ? ['radius' => (int) round((float) $radius)] : [];

                return self::feature('Point', $p, $props);
            case 'LineString':
                $line = self::positions($c, 2);

                return null === $line ? null : self::feature('LineString', $line);
            case 'Polygon':
                $ring = is_array($c[0] ?? null) ? self::positions($c[0], 3) : null;
                if (null === $ring) {
                    return null;
                }
                if ($ring[0] !== $ring[count($ring) - 1]) {
                    $ring[] = $ring[0];
                }
                if (count($ring) < 4) {
                    return null;
                }

                return self::feature('Polygon', [$ring]);
        }

        return null;
    }

    /** Kind of a parsed shape: point, polygon, line, circle */
    public static function type(array $feature): string
    {
        return match ($feature['geometry']['type']) {
            'Polygon' => 'polygon',
            'LineString' => 'line',
            default => isset($feature['properties']['radius']) ? 'circle' : 'point',
        };
    }

    /** JSON of a parsed shape (the format the picker writes) */
    public static function toJson(array $feature): string
    {
        // empty properties stay an object ({}), as the picker writes them
        $feature['properties'] = (object) $feature['properties'];

        return (string) json_encode($feature, JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    }

    /** Is the point inside the area (polygon or circle)? Lines and points contain nothing. */
    public static function contains(?array $feature, Point $point): bool
    {
        if (null === $feature) {
            return false;
        }
        $type = self::type($feature);
        if ('circle' === $type) {
            [$lng, $lat] = $feature['geometry']['coordinates'];

            return Geo::distance(new Point($lat, $lng), $point) * 1000 <= (float) $feature['properties']['radius'];
        }
        if ('polygon' !== $type) {
            return false;
        }
        // ray casting on the outer ring (plane approximation, fine for areas of a city or region)
        $ring = $feature['geometry']['coordinates'][0];
        $inside = false;
        for ($i = 0, $j = count($ring) - 1; $i < count($ring); $j = $i++) {
            [$xi, $yi] = $ring[$i];
            [$xj, $yj] = $ring[$j];
            if (($yi > $point->lat) !== ($yj > $point->lat)
                && $point->lng < ($xj - $xi) * ($point->lat - $yi) / ($yj - $yi) + $xi) {
                $inside = !$inside;
            }
        }

        return $inside;
    }

    /** @return list<float>|null [lng, lat] */
    private static function position(mixed $c): ?array
    {
        if (!is_array($c) || !is_numeric($c[0] ?? null) || !is_numeric($c[1] ?? null)) {
            return null;
        }
        $lng = (float) $c[0];
        $lat = (float) $c[1];

        return Point::isValid($lat, $lng) ? [round($lng, 6), round($lat, 6)] : null;
    }

    /** @return list<list<float>>|null */
    private static function positions(mixed $list, int $min): ?array
    {
        if (!is_array($list) || count($list) < $min || count($list) > self::MAX_VERTICES) {
            return null;
        }
        $out = [];
        foreach ($list as $c) {
            $p = self::position($c);
            if (null === $p) {
                return null;
            }
            $out[] = $p;
        }

        return $out;
    }

    /** @param array<mixed> $coordinates @param array<string, mixed> $props */
    private static function feature(string $type, array $coordinates, array $props = []): array
    {
        return ['type' => 'Feature', 'properties' => $props, 'geometry' => ['type' => $type, 'coordinates' => $coordinates]];
    }
}
