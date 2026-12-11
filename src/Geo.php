<?php

namespace Klxm\Maps;

use InvalidArgumentException;
use Redaxo\Core\Filesystem\Path;

use function asin;
use function cos;
use function deg2rad;
use function fclose;
use function flock;
use function fopen;
use function in_array;
use function is_array;
use function is_numeric;
use function is_string;
use function max;
use function min;
use function preg_match;
use function sin;
use function sprintf;
use function sqrt;

/**
 * Geo functions without a map – for addons, console commands and cronjobs. Nothing is rendered, no assets are loaded.
 *
 * Pure functions: parse(), distance(), bounds(), within(), nearbySql().
 * Network (server-side, cached in the addon cache): geocode() and reverse() via Nominatim (usage policy: own user
 * agent, at most one request per second, no bulk requests), route() via OSRM.
 */
final class Geo
{
    /** Mean earth radius in km */
    public const float EARTH_RADIUS = 6371.0088;

    public const string NOMINATIM = 'https://nominatim.openstreetmap.org';

    /** Routing services per mode (same as the route panel of the map) */
    public const array ROUTERS = [
        'driving' => 'https://router.project-osrm.org/route/v1/driving',
        'cycling' => 'https://routing.openstreetmap.de/routed-bike/route/v1/driving',
        'walking' => 'https://routing.openstreetmap.de/routed-foot/route/v1/driving',
    ];

    /**
     * Point from "lat,lng" (also "lat, lng", "lat;lng", "lat lng"), an array [lat, lng] / ['lat' => …, 'lng' => …]
     * (also lon) or a Point; null when invalid or out of range.
     */
    public static function parse(mixed $value): ?Point
    {
        if ($value instanceof Point) {
            return $value;
        }
        $lat = $lng = null;
        if (is_array($value)) {
            $lat = $value['lat'] ?? $value['latitude'] ?? $value[0] ?? null;
            $lng = $value['lng'] ?? $value['lon'] ?? $value['longitude'] ?? $value[1] ?? null;
        } elseif (is_string($value)) {
            if (1 !== preg_match('/^\s*(-?\d{1,3}(?:\.\d+)?)\s*(?:[,;]\s*|\s+)(-?\d{1,3}(?:\.\d+)?)\s*$/', $value, $m)) {
                return null;
            }
            [, $lat, $lng] = $m;
        }
        if (!is_numeric($lat) || !is_numeric($lng)) {
            return null;
        }
        $lat = (float) $lat;
        $lng = (float) $lng;

        return Point::isValid($lat, $lng) ? new Point($lat, $lng) : null;
    }

    /** Great-circle distance in km (haversine) */
    public static function distance(Point $a, Point $b): float
    {
        $dLat = deg2rad($b->lat - $a->lat);
        $dLng = deg2rad($b->lng - $a->lng);
        $h = sin($dLat / 2) ** 2 + cos(deg2rad($a->lat)) * cos(deg2rad($b->lat)) * sin($dLng / 2) ** 2;

        return 2 * self::EARTH_RADIUS * asin(min(1.0, sqrt($h)));
    }

    /**
     * Bounding box around a point (km). Clamped to the valid ranges (no wrap around the antimeridian); near the
     * poles the whole longitude range.
     *
     * @return array{south: float, west: float, north: float, east: float}
     */
    public static function bounds(Point $center, float $radiusKm): array
    {
        if ($radiusKm < 0) {
            throw new InvalidArgumentException('The radius must not be negative.');
        }
        $dLat = $radiusKm / self::EARTH_RADIUS * 180 / M_PI;
        $cos = cos(deg2rad($center->lat));
        $dLng = $cos > 1e-9 ? $dLat / $cos : 180.0;
        $south = max(-90.0, $center->lat - $dLat);
        $north = min(90.0, $center->lat + $dLat);
        if (-90.0 === $south || 90.0 === $north || $dLng >= 180.0) {
            return ['south' => $south, 'west' => -180.0, 'north' => $north, 'east' => 180.0];
        }

        return ['south' => $south, 'west' => max(-180.0, $center->lng - $dLng), 'north' => $north, 'east' => min(180.0, $center->lng + $dLng)];
    }

    /** Is the point within the radius (km) around the centre? */
    public static function within(Point $p, Point $center, float $radiusKm): bool
    {
        return self::distance($p, $center) <= $radiusKm;
    }

    /**
     * SQL for a radius search on two columns with decimal coordinates: bounding box (uses indexes) plus the exact
     * haversine distance. `distance` is an expression in km for SELECT/ORDER BY (numbers inlined, no parameters).
     *
     *     $near = Geo::nearbySql('lat', 'lng', $center, 25);
     *     $sql->getArray('SELECT *, ' . $near['distance'] . ' AS km FROM shops WHERE ' . $near['where'] . ' ORDER BY km', $near['params']);
     *
     * @return array{where: string, params: list<float>, distance: string}
     */
    public static function nearbySql(string $latColumn, string $lngColumn, Point $center, float $radiusKm): array
    {
        $lat = self::column($latColumn);
        $lng = self::column($lngColumn);
        $b = self::bounds($center, $radiusKm);
        $distance = sprintf(
            '(%1$.4F * 2 * ASIN(LEAST(1, SQRT(POWER(SIN(RADIANS(%2$s - %4$.8F) / 2), 2) + COS(RADIANS(%4$.8F)) * COS(RADIANS(%2$s)) * POWER(SIN(RADIANS(%3$s - %5$.8F) / 2), 2)))))',
            self::EARTH_RADIUS,
            $lat,
            $lng,
            $center->lat,
            $center->lng,
        );

        return [
            'where' => $lat . ' BETWEEN ? AND ? AND ' . $lng . ' BETWEEN ? AND ? AND ' . $distance . ' <= ?',
            'params' => [$b['south'], $b['north'], $b['west'], $b['east'], $radiusKm],
            'distance' => $distance,
        ];
    }

    /**
     * Address search (Nominatim, cached for 30 days).
     *
     * @return list<GeoResult>
     */
    public static function geocode(string $query, ?string $language = null, int $limit = 5): array
    {
        $query = trim($query);
        if ('' === $query || mb_strlen($query) > 300) {
            return [];
        }
        $limit = max(1, min(10, $limit));
        $url = self::NOMINATIM . '/search?' . http_build_query([
            'format' => 'jsonv2',
            'addressdetails' => 1,
            'limit' => $limit,
            'q' => $query,
            'accept-language' => self::language($language),
        ]);
        $data = Http::getJson($url, 6, 30 * 86400, self::throttle(...));
        $results = [];
        foreach (is_array($data) ? $data : [] as $row) {
            if (is_array($row) && null !== $result = self::result($row)) {
                $results[] = $result;
            }
        }

        return $results;
    }

    /** Address of a point (Nominatim reverse, cached for 30 days) */
    public static function reverse(Point $p, ?string $language = null): ?GeoResult
    {
        $url = self::NOMINATIM . '/reverse?' . http_build_query([
            'format' => 'jsonv2',
            'addressdetails' => 1,
            'lat' => sprintf('%.6F', $p->lat),
            'lon' => sprintf('%.6F', $p->lng),
            'accept-language' => self::language($language),
        ]);
        $data = Http::getJson($url, 6, 30 * 86400, self::throttle(...));

        return is_array($data) && !isset($data['error']) ? self::result($data) : null;
    }

    /**
     * Route between two points (OSRM, cached for one day): distance in km and duration in minutes.
     *
     * @param 'driving'|'cycling'|'walking' $mode
     * @return array{distanceKm: float, durationMin: float}|null
     */
    public static function route(Point $from, Point $to, string $mode = 'driving'): ?array
    {
        if (!isset(self::ROUTERS[$mode])) {
            throw new InvalidArgumentException('Unknown mode "' . $mode . '", expected one of driving, cycling, walking.');
        }
        $url = sprintf('%s/%.6F,%.6F;%.6F,%.6F?overview=false', self::ROUTERS[$mode], $from->lng, $from->lat, $to->lng, $to->lat);
        $data = Http::getJson($url, 8, 86400);
        $route = $data['routes'][0] ?? null;
        if (!is_array($route) || !is_numeric($route['distance'] ?? null) || !is_numeric($route['duration'] ?? null)) {
            return null;
        }

        return ['distanceKm' => round((float) $route['distance'] / 1000, 3), 'durationMin' => round((float) $route['duration'] / 60, 1)];
    }

    /** @param array<string, mixed> $row */
    private static function result(array $row): ?GeoResult
    {
        $point = self::parse(['lat' => $row['lat'] ?? null, 'lng' => $row['lon'] ?? null]);
        if (null === $point) {
            return null;
        }
        $address = [];
        foreach ((array) ($row['address'] ?? []) as $k => $v) {
            if (is_string($k) && (is_string($v) || is_numeric($v))) {
                $address[$k] = (string) $v;
            }
        }
        $bounds = null;
        $bb = $row['boundingbox'] ?? null;
        if (is_array($bb) && 4 === count($bb)) {
            $bounds = ['south' => (float) $bb[0], 'west' => (float) $bb[2], 'north' => (float) $bb[1], 'east' => (float) $bb[3]];
        }

        return new GeoResult((string) ($row['display_name'] ?? ''), $point, $address, (string) ($row['type'] ?? $row['addresstype'] ?? ''), $bounds);
    }

    private static function language(?string $language): string
    {
        $language = strtolower(substr((string) ($language ?? MapsAddon::instance()->language()), 0, 2));

        return 1 === preg_match('/^[a-z]{2}$/', $language) ? $language : 'de';
    }

    /** Nominatim: at most one request per second for the whole site (lock file in the cache) */
    private static function throttle(): void
    {
        $file = Path::addonCache('maps', 'nominatim.lock');
        if (!is_dir(dirname($file))) {
            @mkdir(dirname($file), 0o777, true);
        }
        $fp = @fopen($file, 'c+');
        if (false === $fp) {
            return;
        }
        flock($fp, LOCK_EX);
        $last = (float) stream_get_contents($fp);
        $wait = $last + 1.0 - microtime(true);
        if ($wait > 0) {
            usleep((int) min(1_000_000, $wait * 1_000_000));
        }
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, (string) microtime(true));
        flock($fp, LOCK_UN);
        fclose($fp);
    }

    /** Column name for SQL: letters, digits, underscore, optionally table.column – quoted */
    private static function column(string $name): string
    {
        if (1 !== preg_match('/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?$/', $name)) {
            throw new InvalidArgumentException('Invalid column name: ' . $name);
        }

        return '`' . str_replace('.', '`.`', $name) . '`';
    }
}
