<?php

namespace Klxm\Maps;

use function array_slice;
use function count;
use function in_array;
use function is_array;
use function is_scalar;
use function is_string;
use function strlen;

use const JSON_PRESERVE_ZERO_FRACTION;
use const JSON_UNESCAPED_SLASHES;
use const JSON_UNESCAPED_UNICODE;
use const PHP_URL_HOST;
use const PHP_URL_PATH;

/**
 * Rules of the maps source of the central proxy (klxm/proxy, MapsProxySource): allowed addresses, lifetimes, browser
 * cache, fixes of map styles. Pure functions without REDAXO (tested without an installation).
 *
 * @internal
 */
final class ProxyRules
{
    /** Default list of allowed address prefixes */
    public const array DOMAINS = [
        // OpenFreeMap: vector tiles, styles, fonts (main provider)
        'https://tiles.openfreemap.org/',
        // VersaTiles: free vector maps (OSM, hosted in Germany)
        'https://tiles.versatiles.org/',
        // basemap.de (BKG): official German vector map
        'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/',
        'https://sgx.geodatenzentrum.de/wms_basemapde_schummerung',
        // OSM Nominatim: address search
        'https://nominatim.openstreetmap.org/',
        // Raw GitHub: static country outlines (GeoJSON)
        'https://raw.githubusercontent.com/',
        // GitHub raw redirects (e.g. from geoBoundaries metadata)
        'https://github.com/',
        // geoBoundaries API: download links for ADM0 outlines
        'https://www.geoboundaries.org/',
        // OSRM: Open Source Routing Machine (driving/walking/cycling)
        'https://router.project-osrm.org/',
        // OSM routing servers: bike and foot profiles (OSRM)
        'https://routing.openstreetmap.de/',
        // Transitous: public transport routing (MOTIS 2 API, Europe)
        'https://api.transitous.org/',
        // MapTiler Cloud: tiles, styles, geocoding
        'https://api.maptiler.com/',
        // Stadia Maps (formerly Stamen): vector and raster styles
        'https://tiles.stadiamaps.com/',
        // Protomaps CDN: fonts (PMTiles setups)
        'https://cdn.protomaps.com/',
        // Protomaps basemap assets: glyph ranges of local maps that are not bundled (non-Latin scripts)
        'https://protomaps.github.io/basemaps-assets/',
        // OpenStreetMap community raster tiles
        'https://tile.openstreetmap.org/',
        // OSM tile mirrors
        'https://a.tile.openstreetmap.org/',
        'https://b.tile.openstreetmap.org/',
        'https://c.tile.openstreetmap.org/',
        // Overpass API: OSM data queries (POI, nearby search)
        'https://overpass-api.de/',
        'https://lz4.overpass-api.de/',
        'https://z.overpass-api.de/',
        // Bright Sky: official DWD weather data (free, no key, hosted in Germany)
        'https://api.brightsky.dev/',
        // Open-Meteo: worldwide forecast (free, no key, open source)
        'https://api.open-meteo.com/',
        // Esri ArcGIS Online: satellite imagery (World Imagery)
        'https://server.arcgisonline.com/',
        'https://services.arcgisonline.com/',
        // Protomaps: list of the planet builds (page "Offline", admins only)
        'https://build-metadata.protomaps.dev/',
    ];
    /** Largest JSON document that is checked and fixed as a style */
    private const int STYLE_MAX_BYTES = 3 * 1024 * 1024;

    /** Expressions without numeric arguments (comparisons, conditions, text) */
    private const GUARD_SKIP = ['==', '!=', '<', '<=', '>', '>=', '!', 'all', 'any', 'none', 'has', '!has', 'in', '!in',
        'to-boolean', 'to-string', 'typeof', 'geometry-type', 'id', 'properties', 'feature-state', 'zoom', 'literal',
        'within', 'distance', 'is-supported-script', 'collator', 'format', 'image', 'number-format', 'concat',
        'downcase', 'upcase', 'resolved-locale', 'at', 'index-of', 'slice', 'length'];

    /** Content types of tiles, glyphs and images: URLs are stable, content never changes within the cache time */
    private const array TILE_TYPES = ['application/x-protobuf', 'application/vnd.mapbox-vector-tile'];

    /**
     * Clean list of extra domains: only http(s) addresses with a host, always ending with "/" (so that
     * https://example.org does not allow https://example.org.evil.com).
     *
     * @param array<mixed> $lines
     * @return list<string>
     */
    public static function normalizeDomains(array $lines): array
    {
        $out = [];
        foreach ($lines as $line) {
            if (!is_string($line)) {
                continue;
            }
            $line = trim($line);
            if ('' === $line || str_starts_with($line, '#') || 1 !== preg_match('~^https?://[^/\s?#@]+(/[^\s?#]*)?$~i', $line)) {
                continue;
            }
            if (!str_ends_with($line, '/')) {
                $line .= '/';
            }
            $out[] = $line;
        }

        return array_values(array_unique($out));
    }

    /** Server cache lifetime (seconds): tiles and fonts long, styles a day, search, routes and weather short. */
    public static function ttlFor(string $url, int $tileTtl = 30 * 86400): int
    {
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));

        return match (true) {
            in_array($host, ['api.brightsky.dev', 'api.open-meteo.com'], true) => 900,
            in_array($host, ['router.project-osrm.org', 'routing.openstreetmap.de', 'api.transitous.org'], true),
            str_contains($host, 'overpass-api.de') => 3600,
            'nominatim.openstreetmap.org' === $host => 30 * 86400,
            in_array($host, ['raw.githubusercontent.com', 'github.com', 'www.geoboundaries.org'], true) => 7 * 86400,
            in_array($host, ['tiles.openfreemap.org', 'tiles.versatiles.org', 'sgx.geodatenzentrum.de', 'api.maptiler.com', 'tiles.stadiamaps.com', 'cdn.protomaps.com',
                'server.arcgisonline.com', 'services.arcgisonline.com'], true),
            str_ends_with($host, 'tile.openstreetmap.org') => self::isTileAsset($url) ? $tileTtl : 86400,
            default => 86400,
        };
    }

    /**
     * Tiles, glyphs and sprites keep their URL for good; styles and TileJSON (no such extension) change when the
     * provider publishes a new tile set and must be refreshed daily.
     */
    public static function isTileAsset(string $url): bool
    {
        $path = strtolower((string) parse_url($url, PHP_URL_PATH));

        return 1 === preg_match('#\.(pbf|mvt|png|jpe?g|webp|gif)$#', $path) || str_contains($path, '/fonts/') || str_contains($path, '/sprites/') || str_contains($path, '/tile/');
    }

    /**
     * Cache-Control for the browser. Tiles, glyphs and images are immutable for the server cache time (max. 30 days),
     * so the browser never revalidates them. Styles and other JSON get at most one day and revalidate via ETag
     * (a style or TileJSON points to versioned tile sets, which must not be cached longer than upstream keeps them).
     */
    public static function browserCache(string $url, string $type, int $ttl): string
    {
        $type = strtolower($type);
        if ((str_starts_with($type, 'image/') || in_array($type, self::TILE_TYPES, true)) && $ttl >= 86400) {
            return 'public, max-age=' . min($ttl, 30 * 86400) . ', immutable';
        }

        return 'public, max-age=' . min($ttl, 86400) . ', stale-while-revalidate=86400';
    }

    public static function sanitizeStyleJsonString(string $raw): string
    {
        // only real style documents: small enough and with layers/sources; large GeoJSON is never decoded
        if (strlen($raw) > self::STYLE_MAX_BYTES || !str_contains($raw, '"layers"') || !str_contains($raw, '"sources"')) {
            return $raw;
        }
        $data = json_decode($raw, true);
        if (!is_array($data)) {
            return $raw;
        }

        // only style documents (not geocoder or routing JSON)
        if (!isset($data['version'], $data['layers'], $data['sources']) || !is_array($data['layers'])) {
            return $raw;
        }

        $changed = false;

        foreach ($data['layers'] as $layerIndex => $layer) {
            if (!is_array($layer)) {
                continue;
            }

            foreach (['paint', 'layout'] as $section) {
                if (!isset($layer[$section]) || !is_array($layer[$section])) {
                    continue;
                }

                foreach ($layer[$section] as $prop => $value) {
                    if (!self::isLikelyNumericStyleProperty((string) $prop)) {
                        continue;
                    }

                    $patched = self::sanitizeNumericStyleExpression($value);
                    if ($patched !== $value) {
                        $data['layers'][$layerIndex][$section][$prop] = $patched;
                        $changed = true;
                    }
                }
            }
        }

        if (!$changed) {
            return $raw;
        }

        $encoded = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        return is_string($encoded) ? $encoded : $raw;
    }

    /**
     * Replace `"url": "https://…/tilejson"` of vector and raster sources with the TileJSON fields (tiles, zoom range,
     * bounds, attribution), so MapLibre requests tiles directly after the style instead of fetching the TileJSON
     * first. Sources whose TileJSON cannot be fetched stay untouched.
     *
     * @param callable(string):?array $fetch
     */
    public static function inlineTileJson(string $raw, callable $fetch): string
    {
        if (strlen($raw) > self::STYLE_MAX_BYTES || !str_contains($raw, '"sources"') || !str_contains($raw, '"url"')) {
            return $raw;
        }
        $data = json_decode($raw, true);
        if (!is_array($data) || !isset($data['version'], $data['layers'], $data['sources']) || !is_array($data['sources'])) {
            return $raw;
        }
        $changed = false;
        foreach ($data['sources'] as $id => $source) {
            if (!is_array($source) || !in_array($source['type'] ?? '', ['vector', 'raster', 'raster-dem'], true)
                || !is_string($source['url'] ?? null) || isset($source['tiles'])
                || 1 !== preg_match('#^https://#i', $source['url'])) {
                continue;
            }
            $tileJson = $fetch($source['url']);
            if (!is_array($tileJson) || !isset($tileJson['tiles']) || !is_array($tileJson['tiles']) || [] === $tileJson['tiles']
                || [] !== array_filter($tileJson['tiles'], static fn (mixed $t): bool => !is_string($t) || 1 !== preg_match('#^https://#i', $t))) {
                continue;
            }
            unset($source['url']);
            $source['tiles'] = array_values($tileJson['tiles']);
            foreach (['minzoom', 'maxzoom', 'bounds', 'scheme', 'attribution', 'tileSize', 'encoding'] as $key) {
                if (!isset($source[$key]) && isset($tileJson[$key]) && (is_scalar($tileJson[$key]) || is_array($tileJson[$key]))) {
                    $source[$key] = $tileJson[$key];
                }
            }
            $data['sources'][$id] = $source;
            $changed = true;
        }
        if (!$changed) {
            return $raw;
        }
        $encoded = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);

        return is_string($encoded) ? $encoded : $raw;
    }

    private static function isLikelyNumericStyleProperty(string $prop): bool
    {
        return (bool) preg_match('/(width|radius|opacity|size|height|base|blur|offset|padding|gap|spacing|max-width|line-height|letter-spacing|rotate)$/i', $prop);
    }

    /**
     * Recursive: null → 0 and ['get', …] → ['coalesce', ['get', …], 0] for numeric style expressions.
     *
     * Idempotent (like vmGuardGets() in the JS component): a get directly inside a coalesce is already guarded;
     * nested coalesce expressions are flattened, a fallback 0 in the middle of the chain is dropped, and so are
     * arguments after the first constant value. Calling it again changes nothing.
     */
    public static function sanitizeNumericStyleExpression(mixed $value): mixed
    {
        if (null === $value) {
            return 0;
        }
        if (!is_array($value)) {
            return $value;
        }
        // objects (e.g. legacy stops functions) and lists without an operator: only process the values
        if (!array_is_list($value) || [] === $value || !is_string($value[0])) {
            return array_map(self::sanitizeNumericStyleExpression(...), $value);
        }
        $op = $value[0];
        if ('get' === $op) {
            return ['coalesce', $value, 0];
        }
        // comparisons, conditions, text: no numeric values, nothing to guard
        if (in_array($op, self::GUARD_SKIP, true)) {
            return $value;
        }
        // guard output values only; inputs, conditions and stops stay (like vmGuardGets())
        $last = count($value) - 1;
        $isOutput = match ($op) {
            'match' => static fn (int $i): bool => $i >= 3 && (1 === $i % 2 || $i === $last),
            'case' => static fn (int $i): bool => $i >= 2 && (0 === $i % 2 || $i === $last),
            'interpolate', 'interpolate-hcl', 'interpolate-lab' => static fn (int $i): bool => $i >= 4 && 0 === $i % 2,
            'step' => static fn (int $i): bool => $i >= 2 && 0 === $i % 2,
            'coalesce' => null,
            default => static fn (int $i): bool => $i >= 1,
        };
        if (null !== $isOutput) {
            $out = [];
            foreach ($value as $i => $entry) {
                $out[] = $isOutput($i) ? self::sanitizeNumericStyleExpression($entry) : $entry;
            }

            return $out;
        }

        $isGet = static fn (mixed $e): bool => is_array($e) && array_is_list($e) && 'get' === ($e[0] ?? null);
        $rest = array_slice($value, 1);
        $args = [];
        foreach ($rest as $i => $arg) {
            $done = $isGet($arg) ? $arg : self::sanitizeNumericStyleExpression($arg);
            if (is_array($done) && array_is_list($done) && 'coalesce' === ($done[0] ?? null)) {
                $inner = array_slice($done, 1);
                if ($i < count($rest) - 1 && count($inner) > 1 && 0 === end($inner)) {
                    array_pop($inner);
                }
                array_push($args, ...$inner);
            } else {
                $args[] = $done;
            }
        }
        // nothing after the first constant value is evaluated
        foreach ($args as $i => $arg) {
            if (!is_array($arg)) {
                $args = array_slice($args, 0, $i + 1);
                break;
            }
        }
        if ($isGet(end($args))) {
            $args[] = 0;
        }

        return ['coalesce', ...$args];
    }
}
