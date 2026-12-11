<?php

namespace Klxm\Maps\Cache;

use function array_values;
use function in_array;
use function is_array;
use function is_numeric;
use function is_string;
use function preg_match;

/**
 * Map styles and their tile sources, as the component loads them (vectormaps.module.js: VM_OFM_STYLES,
 * VM_EXTRA_STYLES, vmResolveBaseStyle). Pure.
 */
final class StyleTiles
{
    public const array OFM_STYLES = ['liberty', 'bright', 'positron', 'fiord', 'dark'];

    public const array EXTRA_STYLES = [
        'versatiles-colorful' => 'https://tiles.versatiles.org/assets/styles/colorful/style.json',
        'versatiles-gray' => 'https://tiles.versatiles.org/assets/styles/gray/style.json',
        'versatiles-colorful-dark' => 'https://tiles.versatiles.org/assets/styles/colorful-dark/style.json',
        'versatiles-gray-dark' => 'https://tiles.versatiles.org/assets/styles/gray-dark/style.json',
        'basemap-de' => 'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/styles/bm_web_col.json',
        'basemap-de-gray' => 'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/styles/bm_web_gry.json',
        'basemap-de-relief' => 'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/styles/bm_web_top.json',
    ];

    /**
     * Hosts whose usage policy forbids bulk downloads (OpenStreetMap tile servers, Esri imagery): never pre-filled,
     * only cached when visitors view them.
     */
    public const array NO_PREFILL_HOSTS = ['tile.openstreetmap.org', 'a.tile.openstreetmap.org', 'b.tile.openstreetmap.org',
        'c.tile.openstreetmap.org', 'server.arcgisonline.com', 'services.arcgisonline.com'];

    /**
     * Style URL the component loads for a style or theme name; null for the satellite image (raster, not pre-filled).
     *
     * @param array<string, string> $themeBases custom theme → base style (ThemeManager::getBaseStyleMap())
     */
    public static function styleUrl(string $style, array $themeBases = []): ?string
    {
        if ('satellite' === $style) {
            return null;
        }
        if (1 === preg_match('~^https://~', $style)) {
            return $style;
        }
        $known = [...self::OFM_STYLES, ...array_keys(self::EXTRA_STYLES)];
        $base = in_array($style, $known, true) ? $style : ($themeBases[$style] ?? 'liberty');
        $base = in_array($base, $known, true) ? $base : 'liberty';

        return self::EXTRA_STYLES[$base] ?? 'https://tiles.openfreemap.org/styles/' . $base;
    }

    /**
     * Vector and raster sources of a style with inline tile URLs (the proxy puts TileJSON into the style).
     *
     * @param array<mixed> $style
     * @return list<array{tiles: list<string>, minzoom: int, maxzoom: int, bounds: array{0: float, 1: float, 2: float, 3: float}|null, scheme: string}>
     */
    public static function sources(array $style): array
    {
        $out = [];
        foreach (is_array($style['sources'] ?? null) ? $style['sources'] : [] as $source) {
            if (!is_array($source) || !in_array($source['type'] ?? '', ['vector', 'raster', 'raster-dem'], true) || !is_array($source['tiles'] ?? null)) {
                continue;
            }
            $tiles = array_values(array_filter($source['tiles'], static fn (mixed $t): bool => is_string($t) && 1 === preg_match('~^https://~i', $t)));
            if ([] === $tiles) {
                continue;
            }
            $out[] = [
                'tiles' => $tiles,
                'minzoom' => isset($source['minzoom']) && is_numeric($source['minzoom']) ? (int) $source['minzoom'] : 0,
                'maxzoom' => isset($source['maxzoom']) && is_numeric($source['maxzoom']) ? (int) $source['maxzoom'] : 22,
                'bounds' => TileMath::cleanBbox($source['bounds'] ?? null),
                'scheme' => 'tms' === ($source['scheme'] ?? '') ? 'tms' : 'xyz',
            ];
        }

        return $out;
    }

    /**
     * Template MapLibre uses for a tile when a source lists several (mirrors): tiles[(x + y) % count].
     *
     * @param list<string> $tiles
     */
    public static function template(array $tiles, int $x, int $y): string
    {
        return $tiles[($x + $y) % count($tiles)];
    }

    public static function mayPrefill(string $url): bool
    {
        return !in_array(strtolower((string) parse_url($url, PHP_URL_HOST)), self::NO_PREFILL_HOSTS, true);
    }

    /**
     * Intersection of two bboxes, null if they do not overlap.
     *
     * @param array{0: float, 1: float, 2: float, 3: float} $a
     * @param array{0: float, 1: float, 2: float, 3: float}|null $b
     * @return array{0: float, 1: float, 2: float, 3: float}|null
     */
    public static function intersect(array $a, ?array $b): ?array
    {
        if (null === $b) {
            return $a;
        }
        $box = [max($a[0], $b[0]), max($a[1], $b[1]), min($a[2], $b[2]), min($a[3], $b[3])];

        return $box[0] < $box[2] && $box[1] < $box[3] ? $box : null;
    }
}
