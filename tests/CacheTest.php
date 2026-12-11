<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests;

use InvalidArgumentException;
use Klxm\Maps\Cache\CacheCleanup;
use Klxm\Maps\Cache\StyleTiles;
use Klxm\Maps\Cache\TileMath;
use Klxm\Maps\Cache\WarmArea;
use Klxm\Maps\Settings;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/autoload.php';

/** Proxy cache: tile math, pre-fill planning, clean-up selection */
final class CacheTest extends TestCase
{
    public function testTileOfPoint(): void
    {
        // Duisburg at zoom 10 (checked against openstreetmap.org)
        self::assertSame(531, TileMath::lngToX(6.77, 10));
        self::assertSame(340, TileMath::latToY(51.43, 10));
        self::assertSame(0, TileMath::lngToX(-180, 0));
        self::assertSame(1, TileMath::lngToX(180, 1));
        self::assertSame(0, TileMath::latToY(89.9, 3));
        self::assertSame(7, TileMath::latToY(-89.9, 3));
        [$lng, $lat] = TileMath::tileToLngLat(531, 340, 10);
        self::assertSame(531, TileMath::lngToX($lng + 0.0001, 10));
        self::assertSame(340, TileMath::latToY($lat - 0.0001, 10));
    }

    public function testCountAndTiles(): void
    {
        $world = [-180.0, -85.0, 180.0, 85.0];
        self::assertSame(1 + 4 + 16, TileMath::count($world, 0, 2));
        $bbox = [6.62, 51.33, 6.93, 51.56];
        $tiles = iterator_to_array(TileMath::tiles($bbox, 9, 11, 1000), false);
        self::assertCount(TileMath::count($bbox, 9, 11), $tiles);
        self::assertSame(['z' => 9, 'x' => TileMath::lngToX(6.62, 9), 'y' => TileMath::latToY(51.56, 9)], $tiles[0]);
        // zoom above the maximum is ignored
        self::assertSame(TileMath::count($bbox, 18, 18), TileMath::count($bbox, 18, 25));
    }

    public function testCap(): void
    {
        $this->expectException(InvalidArgumentException::class);
        iterator_to_array(TileMath::tiles([-180.0, -85.0, 180.0, 85.0], 0, 8, 1000));
    }

    public function testBbox(): void
    {
        self::assertSame([6.62, 51.33, 6.93, 51.56], TileMath::cleanBbox('6.62, 51.33, 6.93, 51.56'));
        self::assertNull(TileMath::cleanBbox('6.93, 51.33, 6.62, 51.56'));
        self::assertNull(TileMath::cleanBbox([1, 2, 3]));
        self::assertNull(TileMath::cleanBbox(['a', 1, 2, 3]));
        self::assertNull(TileMath::cleanBbox([-200, 1, 2, 3]));
        self::assertSame([1.0, 2.0, 5.0, 6.0], TileMath::bboxOfGeoJson(['type' => 'FeatureCollection', 'features' => [
            ['type' => 'Feature', 'geometry' => ['type' => 'Polygon', 'coordinates' => [[[1, 2], [5, 2], [5, 6], [1, 2]]]]],
            ['type' => 'Feature', 'geometry' => ['type' => 'Point', 'coordinates' => [3, 4]]],
        ]]));
        self::assertNull(TileMath::bboxOfGeoJson(['type' => 'FeatureCollection', 'features' => []]));
    }

    public function testUrl(): void
    {
        self::assertSame('https://t.example/3/4/5.pbf', TileMath::url('https://t.example/{z}/{x}/{y}.pbf', 3, 4, 5));
        self::assertSame('https://t.example/3/4/2.pbf', TileMath::url('https://t.example/{z}/{x}/{y}.pbf', 3, 4, 5, 'tms'));
        self::assertNull(TileMath::url('https://t.example/{quadkey}', 3, 4, 5));
    }

    public function testStyleTiles(): void
    {
        self::assertSame('https://tiles.openfreemap.org/styles/positron', StyleTiles::styleUrl('positron'));
        self::assertSame(StyleTiles::EXTRA_STYLES['basemap-de'], StyleTiles::styleUrl('basemap-de'));
        self::assertSame('https://tiles.openfreemap.org/styles/liberty', StyleTiles::styleUrl('redaxo'));
        self::assertSame('https://tiles.openfreemap.org/styles/dark', StyleTiles::styleUrl('night', ['night' => 'dark']));
        self::assertNull(StyleTiles::styleUrl('satellite'));
        self::assertFalse(StyleTiles::mayPrefill('https://tile.openstreetmap.org/1/1/1.png'));
        self::assertFalse(StyleTiles::mayPrefill('https://server.arcgisonline.com/x'));
        self::assertTrue(StyleTiles::mayPrefill('https://tiles.openfreemap.org/planet/1/1/1.pbf'));

        $sources = StyleTiles::sources(['version' => 8, 'sources' => [
            'omt' => ['type' => 'vector', 'tiles' => ['https://a.example/{z}/{x}/{y}.pbf', 'https://b.example/{z}/{x}/{y}.pbf'], 'maxzoom' => 14, 'bounds' => [-180, -85, 180, 85]],
            'tilejson' => ['type' => 'vector', 'url' => 'https://x.example/tiles.json'],
            'geo' => ['type' => 'geojson', 'data' => []],
            'http' => ['type' => 'raster', 'tiles' => ['http://insecure.example/{z}/{x}/{y}.png']],
        ], 'layers' => []]);
        self::assertCount(1, $sources);
        self::assertSame(14, $sources[0]['maxzoom']);
        self::assertSame(0, $sources[0]['minzoom']);
        self::assertSame('https://b.example/{z}/{x}/{y}.pbf', StyleTiles::template($sources[0]['tiles'], 1, 2));
        self::assertSame([0.0, 0.0, 1.0, 1.0], StyleTiles::intersect([0.0, 0.0, 2.0, 2.0], [-1.0, -1.0, 1.0, 1.0]));
        self::assertNull(StyleTiles::intersect([0.0, 0.0, 1.0, 1.0], [2.0, 2.0, 3.0, 3.0]));
    }

    public function testWarmArea(): void
    {
        $area = WarmArea::fromArray(['name' => 'Duisburg', 'bbox' => '6.62,51.33,6.93,51.56', 'minzoom' => 14, 'maxzoom' => 30, 'style' => '<x>']);
        self::assertNotNull($area);
        self::assertSame(14, $area->minZoom);
        self::assertSame(TileMath::MAX_ZOOM, $area->maxZoom);
        self::assertSame('', $area->style);
        self::assertSame(5, WarmArea::fromArray(['bbox' => [1, 1, 2, 2], 'minzoom' => 5, 'maxzoom' => 2])?->maxZoom);
        self::assertNull(WarmArea::fromArray(['bbox' => 'x']));
        self::assertCount(1, WarmArea::cleanList([['bbox' => [1, 1, 2, 2]], ['bbox' => 'x'], 'nonsense']));
        self::assertSame([['name' => 'a', 'bbox' => [1.0, 1.0, 2.0, 2.0], 'minzoom' => 0, 'maxzoom' => 14, 'style' => '']],
            Settings::clean(['cache_warm_areas' => [['name' => 'a', 'bbox' => [1, 1, 2, 2]]]])['cache_warm_areas']);
    }

    public function testCleanupSelection(): void
    {
        $now = 1_000_000_000;
        $day = 86400;
        $entries = [
            ['path' => 'old.pbf', 'size' => 10, 'mtime' => $now - 70 * $day],
            ['path' => '.x.tmp', 'size' => 1, 'mtime' => $now - 7200],
            ['path' => '.y.tmp', 'size' => 1, 'mtime' => $now - 60],
            ['path' => 'a.pbf', 'size' => 100, 'mtime' => $now - 5 * $day],
            ['path' => 'b.pbf', 'size' => 100, 'mtime' => $now - 2 * $day],
            ['path' => 'c.pbf', 'size' => 100, 'mtime' => $now - 1 * $day],
        ];
        self::assertSame(['old.pbf', '.x.tmp'], CacheCleanup::select($entries, $now, 60));
        // size limit: the oldest of the rest go first until 301 - 200 <= 150
        self::assertSame(['old.pbf', '.x.tmp', 'a.pbf', 'b.pbf'], CacheCleanup::select($entries, $now, 60, 150));
        self::assertSame(['.x.tmp'], CacheCleanup::select($entries, $now, 0));
    }

    public function testSettings(): void
    {
        self::assertSame(['cache_max_age' => 1, 'cache_max_size' => 0], Settings::clean(['cache_max_age' => '-3', 'cache_max_size' => -1]));
        self::assertSame(60, Settings::value('cache_max_age', [], []));
    }
}
