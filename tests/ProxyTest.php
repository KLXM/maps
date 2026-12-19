<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests;

use Klxm\Maps\ProxyRules;
use PHPUnit\Framework\TestCase;

use const JSON_UNESCAPED_SLASHES;
use const JSON_UNESCAPED_UNICODE;

require_once __DIR__ . '/autoload.php';

/**
 * Rules of the maps source of the central proxy: domain list, style sanitizing, TileJSON inlining, cache headers.
 * @internal
 */
final class ProxyTest extends TestCase
{
    public function testNormalizeDomains(): void
    {
        self::assertSame(
            ['https://tiles.example.org/', 'https://maps.example.com/v1/'],
            ProxyRules::normalizeDomains([
                'https://tiles.example.org',
                ' https://maps.example.com/v1/ ',
                '# comment',
                'ftp://files.example.org/',
                'https://tiles.example.org/',
                'https://bad host/',
                'https://x.example.org/?q=1',
                'javascript:alert(1)',
                42,
            ]),
        );
        // built-in addresses: https only, no query
        foreach (ProxyRules::DOMAINS as $domain) {
            self::assertMatchesRegularExpression('~^https://[a-z0-9.-]+/[^?#\s]*$~', $domain);
        }
    }

    public function testStyleSanitizing(): void
    {
        $style = json_encode([
            'version' => 8,
            'sources' => [],
            'layers' => [[
                'id' => 'a',
                'paint' => ['line-width' => ['get', 'w'], 'line-color' => ['get', 'c'], 'line-opacity' => null],
                'layout' => ['text-size' => ['interpolate', ['linear'], ['zoom'], 5, ['get', 's'], 10, 14]],
            ]],
        ]);
        $out = json_decode(ProxyRules::sanitizeStyleJsonString((string) $style), true);
        $layer = $out['layers'][0];
        self::assertSame(['coalesce', ['get', 'w'], 0], $layer['paint']['line-width']);
        self::assertSame(['get', 'c'], $layer['paint']['line-color'], 'colours are not numeric');
        self::assertSame(0, $layer['paint']['line-opacity']);
        self::assertSame(['interpolate', ['linear'], ['zoom'], 5, ['coalesce', ['get', 's'], 0], 10, 14], $layer['layout']['text-size']);
        // idempotent
        self::assertSame(json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), ProxyRules::sanitizeStyleJsonString((string) json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)));
        // not a style: untouched
        self::assertSame('{"type":"FeatureCollection","features":[]}', ProxyRules::sanitizeStyleJsonString('{"type":"FeatureCollection","features":[]}'));
        self::assertSame(['coalesce', ['get', 'a'], ['get', 'b'], 0], ProxyRules::sanitizeNumericStyleExpression(['coalesce', ['coalesce', ['get', 'a'], 0], ['get', 'b']]));
    }

    public function testTileJsonIsInlined(): void
    {
        $style = (string) json_encode(['version' => 8, 'layers' => [], 'sources' => [
            'omt' => ['type' => 'vector', 'url' => 'https://tiles.openfreemap.org/planet'],
            'own' => ['type' => 'vector', 'tiles' => ['https://x.example.org/{z}/{x}/{y}.pbf']],
            'geo' => ['type' => 'geojson', 'data' => 'https://x.example.org/a.json'],
            'broken' => ['type' => 'raster', 'url' => 'https://tiles.openfreemap.org/broken'],
        ]]);
        $calls = [];
        $out = json_decode(ProxyRules::inlineTileJson($style, static function (string $url) use (&$calls): ?array {
            $calls[] = $url;

            return str_ends_with($url, '/planet')
                ? ['tiles' => ['https://tiles.openfreemap.org/planet/v1/{z}/{x}/{y}.pbf'], 'minzoom' => 0, 'maxzoom' => 14, 'attribution' => '© OSM', 'evil' => 'x']
                : null;
        }), true);
        self::assertSame(['https://tiles.openfreemap.org/planet', 'https://tiles.openfreemap.org/broken'], $calls);
        self::assertSame(['type' => 'vector', 'tiles' => ['https://tiles.openfreemap.org/planet/v1/{z}/{x}/{y}.pbf'], 'minzoom' => 0, 'maxzoom' => 14, 'attribution' => '© OSM'], $out['sources']['omt']);
        self::assertSame('https://tiles.openfreemap.org/broken', $out['sources']['broken']['url']);
        self::assertSame(['https://x.example.org/{z}/{x}/{y}.pbf'], $out['sources']['own']['tiles']);

        // tile URLs that are not https are not taken over
        $kept = ProxyRules::inlineTileJson($style, static fn (string $url): array => ['tiles' => ['javascript:alert(1)']]);
        self::assertSame($style, $kept);
    }

    public function testBrowserCache(): void
    {
        self::assertSame('public, max-age=2592000, immutable', ProxyRules::browserCache('https://tiles.openfreemap.org/planet/v/1/2/3.pbf', 'application/x-protobuf', 30 * 86400));
        self::assertSame('public, max-age=2592000, immutable', ProxyRules::browserCache('x', 'image/png', 365 * 86400));
        self::assertSame('public, max-age=86400, stale-while-revalidate=86400', ProxyRules::browserCache('https://tiles.openfreemap.org/styles/liberty', 'application/json', 30 * 86400));
        self::assertSame('public, max-age=900, stale-while-revalidate=86400', ProxyRules::browserCache('https://api.open-meteo.com/v1', 'application/json', 900));
        // short-lived images (e.g. weather radar) are not immutable
        self::assertStringNotContainsString('immutable', ProxyRules::browserCache('x', 'image/png', 900));
    }

    public function testTileAssets(): void
    {
        self::assertTrue(ProxyRules::isTileAsset('https://tiles.openfreemap.org/planet/v/1/2/3.pbf'));
        self::assertTrue(ProxyRules::isTileAsset('https://tiles.openfreemap.org/fonts/Noto Sans Regular/0-255.pbf'));
        self::assertTrue(ProxyRules::isTileAsset('https://tiles.openfreemap.org/sprites/ofm/ofm@2x.json'));
        self::assertTrue(ProxyRules::isTileAsset('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/5/10/12'));
        self::assertFalse(ProxyRules::isTileAsset('https://tiles.openfreemap.org/styles/liberty'));
        self::assertFalse(ProxyRules::isTileAsset('https://tiles.openfreemap.org/planet'));
    }

    public function testTtl(): void
    {
        self::assertSame(5 * 86400, ProxyRules::ttlFor('https://tiles.openfreemap.org/planet/v/1/2/3.pbf', 5 * 86400));
        self::assertSame(30 * 86400, ProxyRules::ttlFor('https://nominatim.openstreetmap.org/search?q=x'));
        self::assertSame(900, ProxyRules::ttlFor('https://api.open-meteo.com/v1/forecast'));
        self::assertSame(3600, ProxyRules::ttlFor('https://router.project-osrm.org/route/v1/driving/1,2;3,4'));
        self::assertSame(86400, ProxyRules::ttlFor('https://tile.openstreetmap.org/styles/x'));
    }
}
