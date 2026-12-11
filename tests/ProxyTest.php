<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests;

use Klxm\Maps\Proxy;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/autoload.php';

/** Proxy: whitelist, domain list cleaning, style sanitizing, TileJSON inlining, cache headers */
final class ProxyTest extends TestCase
{
    /** @return iterable<string, array{string, bool}> */
    public static function urls(): iterable
    {
        yield 'tile' => ['https://tiles.openfreemap.org/planet/1/0/0.pbf', true];
        yield 'nominatim' => ['https://nominatim.openstreetmap.org/search?q=Duisburg', true];
        yield 'foreign host' => ['https://evil.example.com/x', false];
        yield 'look-alike host' => ['https://tiles.openfreemap.org.evil.com/x', false];
        yield 'http instead of https' => ['http://tiles.openfreemap.org/x', false];
        yield 'userinfo trick' => ['https://evil.com@tiles.openfreemap.org/', false];
        yield 'backslash' => ['https://tiles.openfreemap.org\\@evil.com/', false];
        yield 'newline' => ["https://tiles.openfreemap.org/x\nHost: evil", false];
        yield 'empty' => ['', false];
    }

    #[DataProvider('urls')]
    public function testWhitelist(string $url, bool $allowed): void
    {
        self::assertSame($allowed, Proxy::isAllowed($url, Proxy::DOMAINS));
    }

    public function testNormalizeDomains(): void
    {
        self::assertSame(
            ['https://tiles.example.org/', 'https://maps.example.com/v1/'],
            Proxy::normalizeDomains([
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
        // without the trailing slash a prefix would also allow https://tiles.example.org.evil.com
        self::assertFalse(Proxy::isAllowed('https://tiles.example.org.evil.com/', Proxy::normalizeDomains(['https://tiles.example.org'])));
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
        $out = json_decode(Proxy::sanitizeStyleJsonString((string) $style), true);
        $layer = $out['layers'][0];
        self::assertSame(['coalesce', ['get', 'w'], 0], $layer['paint']['line-width']);
        self::assertSame(['get', 'c'], $layer['paint']['line-color'], 'colours are not numeric');
        self::assertSame(0, $layer['paint']['line-opacity']);
        self::assertSame(['interpolate', ['linear'], ['zoom'], 5, ['coalesce', ['get', 's'], 0], 10, 14], $layer['layout']['text-size']);
        // idempotent
        self::assertSame(json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), Proxy::sanitizeStyleJsonString((string) json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)));
        // not a style: untouched
        self::assertSame('{"type":"FeatureCollection","features":[]}', Proxy::sanitizeStyleJsonString('{"type":"FeatureCollection","features":[]}'));
        self::assertSame(['coalesce', ['get', 'a'], ['get', 'b'], 0], Proxy::sanitizeNumericStyleExpression(['coalesce', ['coalesce', ['get', 'a'], 0], ['get', 'b']]));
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
        $out = json_decode(Proxy::inlineTileJson($style, static function (string $url) use (&$calls): ?array {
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
        $kept = Proxy::inlineTileJson($style, static fn (string $url): array => ['tiles' => ['javascript:alert(1)']]);
        self::assertSame($style, $kept);
    }

    public function testBrowserCache(): void
    {
        self::assertSame('public, max-age=2592000, immutable', Proxy::browserCache('https://tiles.openfreemap.org/planet/v/1/2/3.pbf', 'pbf', 30 * 86400));
        self::assertSame('public, max-age=2592000, immutable', Proxy::browserCache('x', 'png', 365 * 86400));
        self::assertSame('public, max-age=86400, stale-while-revalidate=86400', Proxy::browserCache('https://tiles.openfreemap.org/styles/liberty', 'json', 30 * 86400));
        self::assertSame('public, max-age=900, stale-while-revalidate=86400', Proxy::browserCache('https://api.open-meteo.com/v1', 'json', 900));
        // short-lived images (e.g. weather radar) are not immutable
        self::assertStringNotContainsString('immutable', Proxy::browserCache('x', 'png', 900));
    }

    public function testTileAssets(): void
    {
        self::assertTrue(Proxy::isTileAsset('https://tiles.openfreemap.org/planet/v/1/2/3.pbf'));
        self::assertTrue(Proxy::isTileAsset('https://tiles.openfreemap.org/fonts/Noto Sans Regular/0-255.pbf'));
        self::assertTrue(Proxy::isTileAsset('https://tiles.openfreemap.org/sprites/ofm/ofm@2x.json'));
        self::assertTrue(Proxy::isTileAsset('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/5/10/12'));
        self::assertFalse(Proxy::isTileAsset('https://tiles.openfreemap.org/styles/liberty'));
        self::assertFalse(Proxy::isTileAsset('https://tiles.openfreemap.org/planet'));
    }

    public function testEtagMatching(): void
    {
        self::assertTrue(Proxy::etagMatches('"abc-1"', '"abc-1"'));
        self::assertTrue(Proxy::etagMatches('W/"abc-1"', '"abc-1"'));
        self::assertTrue(Proxy::etagMatches('"x", "abc-1"', '"abc-1"'));
        self::assertTrue(Proxy::etagMatches('*', '"abc-1"'));
        self::assertFalse(Proxy::etagMatches('', '"abc-1"'));
        self::assertFalse(Proxy::etagMatches('"abc-2"', '"abc-1"'));
        self::assertTrue(Proxy::etagMatches('"x",W/"abc-1"', '"abc-1"'));
        self::assertTrue(Proxy::etagMatches('"a,b"', '"a,b"'));
        self::assertTrue(Proxy::etagMatches('"x", W/"a,b"', '"a,b"'));
        self::assertFalse(Proxy::etagMatches('"a", "b"', '"a,b"'));
        self::assertFalse(Proxy::etagMatches('"abc-10"', '"abc-1"'));
        self::assertFalse(Proxy::etagMatches('abc-1', '"abc-1"'));
    }

    public function testAcceptsGzip(): void
    {
        self::assertTrue(Proxy::acceptsGzip('gzip, deflate, br'));
        self::assertTrue(Proxy::acceptsGzip('br;q=1.0, gzip;q=0.8'));
        self::assertFalse(Proxy::acceptsGzip('gzip;q=0'));
        self::assertFalse(Proxy::acceptsGzip('br'));
        self::assertFalse(Proxy::acceptsGzip(''));
        self::assertFalse(Proxy::acceptsGzip('x-gzip2'));
    }
}
