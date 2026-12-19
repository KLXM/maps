<?php

declare(strict_types=1);

namespace Klxm\Maps\Svg;

use Klxm\Maps\Cache\StyleTiles;
use Klxm\Maps\Cache\TileMath;
use Klxm\Maps\Http;
use Klxm\Maps\Maps;
use Klxm\Maps\MapsAddon;
use Klxm\Maps\MapsProxySource;
use Klxm\Maps\Point;
use Klxm\Maps\RegionGroupManager;
use Klxm\Maps\Theme;
use Klxm\Maps\ThemeManager;
use Klxm\Proxy\Proxy as CentralProxy;
use Redaxo\Core\Filesystem\Path;
use Redaxo\Core\Translation\I18n;

use function base64_decode;
use function base64_encode;
use function bin2hex;
use function count;
use function hash_equals;
use function hash_hmac;
use function is_array;
use function is_file;
use function is_numeric;
use function is_string;
use function json_decode;
use function json_encode;
use function max;
use function md5;
use function min;
use function random_bytes;
use function rtrim;
use function strlen;
use function strtr;

use const JSON_PRESERVE_ZERO_FRACTION;
use const JSON_UNESCAPED_SLASHES;
use const JSON_UNESCAPED_UNICODE;

/**
 * Server-side SVG maps with REDAXO: vector tiles through the proxy cache (whitelist, upstream pause – never from the
 * browser), themes of the addon, finished SVGs in the addon cache, signed addresses for the endpoint maps_svg.
 * The public API is Maps::static(), Maps::staticUrl(), Maps::staticImage() and Maps::regionsSvg().
 */
final class SvgMaps
{
    /** Part of every cache key: a new drawing style renders again */
    public const int VERSION = 1;

    /** Cache lifetime of a finished map (seconds); tiles have their own lifetime in the proxy cache */
    public const int TTL = 7 * 86400;

    public const int MAX_SIZE = 2048;
    public const int MAX_MARKERS = 50;

    /** Style whose tiles are drawn: OpenFreeMap with the OpenMapTiles schema (the drawing knows its layers) */
    public const string TILE_STYLE = 'liberty';

    /**
     * Street map as SVG string (see Maps::static()).
     *
     * @param string|array<string, mixed> $theme
     * @param list<array<string, mixed>|Point> $markers
     * @param array<string, mixed> $options
     */
    public static function street(Point $center, float $zoom, int $width, int $height, string|array $theme = 'auto', array $markers = [], array $options = []): string
    {
        $p = self::streetParams($center, $zoom, $width, $height, $theme, $markers, $options);
        $cache = self::cacheFile('street', $p);
        if (is_file($cache) && time() - (int) @filemtime($cache) < self::TTL) {
            $svg = @file_get_contents($cache);
            if (is_string($svg) && '' !== $svg) {
                return $svg;
            }
        }

        $loaded = 0;
        $source = self::tileSource();
        $tiles = static function (int $z, int $x, int $y) use ($source, &$loaded): ?string {
            if (null === $source) {
                return null;
            }
            $url = TileMath::url(StyleTiles::template($source['tiles'], $x, $y), $z, $x, $y, $source['scheme']);
            $data = null !== $url ? CentralProxy::get($url, MapsProxySource::NAME)?->body() : null;
            if (null !== $data) {
                ++$loaded;
            }

            return $data;
        };
        $dark = $p['d'];
        $colors = self::colors($p['t'], 1 === $dark);
        $title = '' !== $p['title'] ? $p['title'] : I18n::rawMsg('maps_svg_title', (string) $center);
        $svg = new StreetMap($tiles(...), null !== $source ? $source['maxzoom'] : 14)->render($p['lat'], $p['lng'], $p['z'], $p['w'], $p['h'], $colors, [
            'markers' => $p['m'],
            'language' => $p['lang'],
            'labels' => 1 === $p['l'],
            'title' => $title,
            'attribution' => I18n::rawMsg('maps_svg_attribution'),
            'print' => 1 === $p['p'],
            'dark' => 2 === $dark ? self::colors($p['t'], true) : null,
            'id' => 'vm-svg-' . substr(md5((string) json_encode($p)), 0, 8),
        ]);
        // without any tile the map is empty (upstream down): do not keep it
        if ($loaded > 0) {
            Http::write($cache, $svg);
        }

        return $svg;
    }

    /**
     * Region group as SVG (see Maps::regionsSvg()); null if the group does not exist.
     *
     * @param array<string, mixed> $options
     */
    public static function regions(string $key, array $options = []): ?string
    {
        $file = RegionGroupManager::file($key);
        if (null === $file) {
            return null;
        }
        $o = self::regionParams($options);
        $cache = self::cacheFile('regions', ['key' => RegionGroupManager::sanitizeKey($key), 'mtime' => (int) @filemtime($file), 'size' => (int) @filesize($file)] + $o);
        if (is_file($cache) && time() - (int) @filemtime($cache) < self::TTL) {
            $svg = @file_get_contents($cache);
            if (is_string($svg) && '' !== $svg) {
                return $svg;
            }
        }
        $group = RegionGroupManager::get($key) ?? [];
        $geojson = is_array($group['geojson'] ?? null) ? $group['geojson'] : ['type' => 'FeatureCollection', 'features' => []];
        $background = null;
        $ink = null;
        if (1 === $o['bg']) {
            $colors = self::colors($o['t'], 1 === $o['d']);
            $background = (string) $colors['land'];
            $ink = (string) $colors['label'];
        }
        $svg = RegionMap::render($geojson, [
            'width' => $o['w'],
            'height' => $o['h'] > 0 ? $o['h'] : null,
            'title' => '' !== $o['title'] ? $o['title'] : (string) ($group['name'] ?? $key),
            'labels' => 1 === $o['l'],
            'place_labels' => 1 === $o['pl'],
            'links' => 1 === $o['links'],
            'background' => $background,
            'ink' => $ink,
            'attribution' => self::regionAttribution($geojson),
            'print' => 1 === $o['p'],
            'id' => 'vm-regions-' . RegionGroupManager::sanitizeKey($key),
        ]);
        Http::write($cache, $svg);

        return $svg;
    }

    /**
     * Attribution of the boundaries: OpenStreetMap (Nominatim) and/or geoBoundaries (countries).
     *
     * @param array<string, mixed> $geojson
     */
    public static function regionAttribution(array $geojson): string
    {
        $osm = false;
        $gb = false;
        foreach (is_array($geojson['features'] ?? null) ? $geojson['features'] : [] as $f) {
            if ('city' !== ($f['properties']['level'] ?? '')) {
                continue;
            }
            if ((int) ($f['properties']['osm_id'] ?? 0) > 0) {
                $osm = true;
            } else {
                $gb = true;
            }
        }
        $parts = [];
        if ($osm) {
            $parts[] = I18n::rawMsg('maps_svg_attribution_osm');
        }
        if ($gb) {
            $parts[] = I18n::rawMsg('maps_svg_attribution_geoboundaries');
        }

        return implode(' · ', $parts);
    }

    /**
     * Colours of a theme for light or dark: 'auto' / '' = default theme of the settings, built-in, custom or own colours.
     *
     * @param string|array<string, mixed> $theme
     * @return array<string, mixed>
     */
    public static function colors(string|array $theme, bool $dark): array
    {
        if (is_string($theme) && ('' === $theme || 'auto' === $theme)) {
            $theme = (string) MapsAddon::instance()->setting('default_theme');
        }

        return Theme::resolve($theme, $dark, static fn (string $name): ?array => ThemeManager::getTheme($name));
    }

    /**
     * Signed address of the endpoint maps_svg for a street map or a region group.
     *
     * @param array<string, mixed> $params streetParams() / regionParams() plus kind
     */
    public static function url(array $params): string
    {
        $q = rtrim(strtr(base64_encode((string) json_encode($params, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION)), '+/', '-_'), '=');

        return Maps::endpoint('maps_svg', ['q' => $q, 's' => self::sign($q)]);
    }

    /**
     * Parameters of a signed address, null if the signature does not match (only addresses made by this server are
     * rendered – the endpoint cannot be used to render arbitrary maps).
     *
     * @return array<string, mixed>|null
     */
    public static function verify(string $q, string $signature): ?array
    {
        if ('' === $q || !hash_equals(self::sign($q), $signature)) {
            return null;
        }
        $json = base64_decode(strtr($q, '-_', '+/'), true);
        $params = is_string($json) ? json_decode($json, true) : null;

        return is_array($params) ? $params : null;
    }

    /**
     * Clean parameters of a street map: one array for cache keys, addresses and rendering.
     *
     * @param string|array<string, mixed> $theme
     * @param list<array<string, mixed>|Point> $markers
     * @param array<string, mixed> $options
     * @return array{lat: float, lng: float, z: float, w: int, h: int, t: string|array<string, mixed>, d: int, m: list<array<string, string|float>>, l: int, p: int, lang: string, title: string}
     */
    public static function streetParams(Point $center, float $zoom, int $width, int $height, string|array $theme, array $markers, array $options): array
    {
        $list = [];
        foreach ($markers as $m) {
            if ($m instanceof Point) {
                $m = ['lat' => $m->lat, 'lng' => $m->lng];
            }
            if (!is_array($m) || !is_numeric($m['lat'] ?? null) || !is_numeric($m['lng'] ?? null) || !Point::isValid((float) $m['lat'], (float) $m['lng'])) {
                continue;
            }
            $clean = ['lat' => round((float) $m['lat'], 6), 'lng' => round((float) $m['lng'], 6)];
            foreach (['title', 'label', 'color', 'url'] as $k) {
                if (is_string($m[$k] ?? null) && '' !== trim($m[$k])) {
                    $clean[$k] = mb_substr(trim($m[$k]), 0, 'url' === $k ? 500 : 120);
                }
            }
            $list[] = $clean;
            if (count($list) >= self::MAX_MARKERS) {
                break;
            }
        }
        $dark = $options['dark'] ?? false;
        $language = is_string($options['language'] ?? null) ? $options['language'] : (string) MapsAddon::instance()->setting('language');

        return [
            'lat' => round($center->lat, 6),
            'lng' => round($center->lng, 6),
            'z' => round(max(0.0, min(20.0, $zoom)), 2),
            'w' => max(64, min(self::MAX_SIZE, $width)),
            'h' => max(64, min(self::MAX_SIZE, $height)),
            't' => is_array($theme) ? array_intersect_key($theme, array_flip(Theme::KEYS)) : ThemeManager::sanitizeName($theme),
            'd' => 'auto' === $dark ? 2 : (true === $dark ? 1 : 0),
            'm' => $list,
            'l' => false === ($options['labels'] ?? true) ? 0 : 1,
            'p' => true === ($options['print'] ?? false) ? 1 : 0,
            'lang' => 1 === preg_match('/^[a-z]{2}$/', $language) ? $language : '',
            'title' => mb_substr(trim((string) ($options['title'] ?? '')), 0, 200),
        ];
    }

    /**
     * Clean options of a region map.
     *
     * @param array<string, mixed> $options
     * @return array{w: int, h: int, t: string|array<string, mixed>, d: int, bg: int, l: int, pl: int, links: int, p: int, title: string}
     */
    public static function regionParams(array $options): array
    {
        $theme = $options['theme'] ?? 'auto';
        $print = true === ($options['print'] ?? false);

        return [
            'w' => max(64, min(self::MAX_SIZE, (int) ($options['width'] ?? 800))),
            'h' => isset($options['height']) && is_numeric($options['height']) ? max(64, min(self::MAX_SIZE, (int) $options['height'])) : 0,
            't' => is_array($theme) ? array_intersect_key($theme, array_flip(Theme::KEYS)) : ThemeManager::sanitizeName((string) $theme),
            'd' => true === ($options['dark'] ?? false) ? 1 : 0,
            // print mode draws the land colour behind the regions (paper is white, the regions stay framed)
            'bg' => (bool) ($options['background'] ?? $print) ? 1 : 0,
            'l' => false === ($options['labels'] ?? true) ? 0 : 1,
            'pl' => false === ($options['place_labels'] ?? true) ? 0 : 1,
            'links' => false === ($options['links'] ?? true) ? 0 : 1,
            'p' => $print ? 1 : 0,
            'title' => mb_substr(trim((string) ($options['title'] ?? '')), 0, 200),
        ];
    }

    /**
     * Vector source of the tile style (TileJSON inlined by the proxy): tile templates, highest zoom, scheme.
     *
     * @return array{tiles: list<string>, maxzoom: int, scheme: string}|null
     */
    private static function tileSource(): ?array
    {
        $url = StyleTiles::styleUrl(self::TILE_STYLE);
        $raw = null !== $url ? CentralProxy::get($url, MapsProxySource::NAME)?->body() : null;
        $style = is_string($raw) ? json_decode($raw, true) : null;
        if (!is_array($style)) {
            return null;
        }
        foreach (StyleTiles::sources($style) as $source) {
            // the vector source (OpenMapTiles); raster sources end in an image format
            if (1 !== preg_match('~\.(png|jpe?g|webp)(\?|$)~i', $source['tiles'][0])) {
                return ['tiles' => $source['tiles'], 'maxzoom' => max(0, min(16, $source['maxzoom'])), 'scheme' => $source['scheme']];
            }
        }

        return null;
    }

    /** @param array<string, mixed> $params */
    private static function cacheFile(string $kind, array $params): string
    {
        $hash = md5($kind . '|' . self::VERSION . '|' . json_encode($params) . '|' . I18n::getLanguage());

        return Path::addonCache('maps', 'svg/' . substr($hash, 0, 2) . '/' . $hash . '.svg');
    }

    private static function sign(string $q): string
    {
        return substr(hash_hmac('sha256', 'maps_svg|' . $q, self::secret()), 0, 32);
    }

    /** Key of the signatures: random, created once in the data folder of the addon */
    private static function secret(): string
    {
        static $secret = null;
        if (null !== $secret) {
            return $secret;
        }
        $file = MapsAddon::instance()->getDataPath('svg.key');
        $key = is_file($file) ? trim((string) @file_get_contents($file)) : '';
        if (strlen($key) < 32) {
            $key = bin2hex(random_bytes(32));
            Http::write($file, $key);
        }

        return $secret = $key;
    }
}
