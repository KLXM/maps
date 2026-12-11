<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests\Svg;

use Klxm\Maps\Svg\RegionMap;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/SvgAssertions.php';

final class RegionMapTest extends TestCase
{
    /** Two regions as stored by RegionGroupManager::buildGeoJson(): places, outlines, labels */
    private function geojson(): array
    {
        $square = static fn (float $x, float $y, float $s): array => ['type' => 'Polygon', 'coordinates' => [[[$x, $y], [$x + $s, $y], [$x + $s, $y + $s], [$x, $y + $s], [$x, $y]]]];
        $f = static fn (array $geometry, array $props): array => ['type' => 'Feature', 'geometry' => $geometry, 'properties' => $props];

        return ['type' => 'FeatureCollection', 'features' => [
            $f($square(6.0, 50.0, 1.0), ['level' => 'city', 'region_key' => 'west', 'region_name' => 'Region West', 'name' => 'Köln', 'fill' => '#2f855a', 'fill_opacity' => 0.42, 'url' => '', 'osm_id' => 1]),
            $f($square(7.0, 50.0, 1.0), ['level' => 'city', 'region_key' => 'west', 'region_name' => 'Region West', 'name' => 'Bonn', 'fill' => '#2f855a', 'fill_opacity' => 0.42, 'url' => '', 'osm_id' => 2]),
            $f(['type' => 'MultiPolygon', 'coordinates' => []], ['level' => 'region', 'region_key' => 'west', 'region_name' => 'Region West', 'fill' => '#2f855a', 'url' => '/west']),
            $f(['type' => 'Point', 'coordinates' => [7.0, 50.5]], ['level' => 'label', 'label_kind' => 'region', 'region_key' => 'west', 'label' => 'West']),
            $f($square(9.0, 50.0, 1.5), ['level' => 'city', 'region_key' => 'east', 'region_name' => 'Region Ost', 'name' => 'Erfurt', 'fill' => 'rgba(37, 99, 235, 0.5)', 'fill_opacity' => 0.5, 'url' => '/erfurt', 'osm_id' => 3]),
            $f(['type' => 'MultiPolygon', 'coordinates' => []], ['level' => 'region', 'region_key' => 'east', 'region_name' => 'Region Ost', 'fill' => '#2563eb', 'url' => 'javascript:alert(1)']),
        ]];
    }

    public function testRegionsAsLinksWithNamesAndLabels(): void
    {
        $svg = RegionMap::render($this->geojson(), ['width' => 600, 'title' => 'Regionen', 'attribution' => '© OpenStreetMap']);
        $xp = SvgAssertions::parse($svg);
        self::assertSame('600', $xp->evaluate('string(/s:svg/@width)'));
        self::assertSame('Regionen', $xp->evaluate('string(/s:svg/s:title)'));
        // region with a link: one link with its name around its places
        $west = $xp->query('//s:a[@data-region="west"]');
        self::assertSame(1, $west->length);
        self::assertSame('/west', $west->item(0)->getAttribute('href'));
        self::assertSame('Region West', $west->item(0)->getAttribute('aria-label'));
        self::assertSame(2, $xp->query('//s:a[@data-region="west"]//s:path[@class="vm-svg-area"]')->length);
        // place with its own link: a link of its own; unsafe region link dropped
        self::assertSame('/erfurt', $xp->evaluate('string(//s:g[@data-region="east"]/s:a/@href)'));
        self::assertSame(0, $xp->query('//s:a[starts-with(@href, "javascript")]')->length);
        // region name as pill, attribution
        self::assertSame(1, $xp->query('//s:g[@class="vm-svg-pill"]/s:text[.="West"]')->length);
        self::assertSame('© OpenStreetMap', $xp->evaluate('string(//s:text[@class="vm-svg-attribution"])'));
        // transparent by default
        self::assertSame(0, $xp->query('//s:rect[@class="vm-svg-bg"]')->length);
    }

    public function testFrameFollowsTheShapeAndOptions(): void
    {
        $svg = RegionMap::render($this->geojson(), ['width' => 500, 'links' => false, 'labels' => false, 'background' => '#f2efe9', 'print' => true]);
        $xp = SvgAssertions::parse($svg);
        $height = (int) $xp->evaluate('string(/s:svg/@height)');
        self::assertGreaterThan(100, $height);
        self::assertLessThan(500, $height, 'wide shape: lower than wide');
        self::assertSame(0, $xp->query('//s:a')->length);
        self::assertSame(0, $xp->query('//s:text')->length);
        self::assertSame('#f2efe9', $xp->evaluate('string(//s:rect[@class="vm-svg-bg"]/@fill)'));
        self::assertSame('sans-serif', $xp->evaluate('string(/s:svg/@font-family)'));
    }

    public function testEmptyGroup(): void
    {
        SvgAssertions::parse(RegionMap::render(['type' => 'FeatureCollection', 'features' => []]));
    }
}
