<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests;

use InvalidArgumentException;
use Klxm\Maps\MapBuilder;
use Klxm\Maps\MapsSourceBuilder;
use Klxm\Maps\Source\GeoJsonBuilder;
use Klxm\Maps\Source\Source;
use Klxm\Maps\Source\SourceQuery;
use Klxm\Maps\Source\Sources;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/autoload.php';

/** Place sources: cleaning, SQL, GeoJSON, expansion of the source attribute */
final class SourceTest extends TestCase
{
    private static function stores(array $extra = []): Source
    {
        return Source::fromArray('stores', $extra + [
            'label' => 'Filialen', 'table' => 'rex_store', 'location' => 'position', 'title' => 'name',
            'description' => 'teaser', 'image' => 'image', 'link' => 'website', 'category' => 'type',
            'where' => [['status', '=', 1]], 'order' => 'name desc', 'limit' => 50,
        ]);
    }

    public function testFromArrayCleans(): void
    {
        $s = Source::fromArray('x', [
            'table' => 'rex_store; DROP TABLE x', 'location' => 'pos`ition', 'title' => 'name', 'image_type' => '../x',
            'link_type' => 'javascript', 'where' => [['status', 'LIKE', '%'], ['a', '=', 1], ['online' => true], 'b' => 2, ['c', 3], ['d', '=', ['x']]],
            'order' => 'name; --', 'limit' => 999999, 'link_pattern' => 'javascript:alert({id})',
        ]);
        self::assertSame('', $s->table);
        self::assertSame('', $s->location);
        self::assertSame('name', $s->title);
        self::assertSame('', $s->imageType);
        self::assertSame('url', $s->linkType);
        self::assertSame([['a', '=', 1], ['b', '=', 2], ['c', '=', 3]], $s->where);
        self::assertSame('', $s->order);
        self::assertSame(Source::LIMIT_MAX, $s->limit);
        self::assertSame('', $s->linkPattern);
        self::assertSame('NAME DESC', strtoupper(self::stores()->order));
    }

    public function testForbiddenTables(): void
    {
        self::assertFalse(Source::isAllowedTable('rex_user'));
        self::assertFalse(Source::isAllowedTable('REX_CONFIG'));
        self::assertFalse(Source::isAllowedTable('rex_user_passkey'));
        self::assertTrue(Source::isAllowedTable('rex_store'));
        self::assertSame('', Source::fromArray('x', ['table' => 'rex_user'])->table);
    }

    public function testLinkPattern(): void
    {
        self::assertSame('/filialen/{id}/', Source::cleanPattern('/filialen/{id}/'));
        self::assertSame('https://example.org/?s={slug}', Source::cleanPattern('https://example.org/?s={slug}'));
        self::assertSame('', Source::cleanPattern('//evil.example/{id}'));
        self::assertSame('', Source::cleanPattern('/x/{id; drop}'));
        self::assertSame('', Source::cleanPattern('/x/"><script>'));
    }

    public function testColumnsAndProblems(): void
    {
        $s = self::stores(['link_pattern' => '/f/{slug}/']);
        self::assertSame(['position', 'name', 'teaser', 'image', 'website', 'type', 'status', 'slug'], $s->columns());
        self::assertSame(['missing:slug'], $s->problems(['id', 'position', 'name', 'teaser', 'image', 'website', 'type', 'status']));
        self::assertSame(['no_position'], Source::fromArray('x', ['table' => 'rex_x'])->problems([]));
        self::assertSame(['no_table'], Source::fromArray('x', [])->problems([]));
    }

    public function testRoundTrip(): void
    {
        $s = self::stores();
        self::assertEquals($s, Source::fromArray('stores', $s->toArray()));
    }

    public function testBuilder(): void
    {
        $b = new MapsSourceBuilder()->table('rex_store')->latLng('lat', 'lng')->title('name')->linkArticle('article_id')
            ->online()->where('stock', '>', 0)->orderBy('name')->limit(10);
        $s = $b->toSource('stores', 'Filialen', 'App\\Stores');
        self::assertSame(Source::ORIGIN_CODE, $s->origin);
        self::assertSame([['status', '=', 1], ['stock', '>', 0]], $s->where);
        self::assertSame('article', $s->linkType);
        self::assertSame('name ASC', $s->order);
        self::assertSame(10, $s->limit);
    }

    public function testQuery(): void
    {
        $esc = static fn (string $n): string => '`' . $n . '`';
        [$sql, $params] = SourceQuery::build(self::stores(), ['id', 'position', 'name', 'teaser', 'image', 'website', 'type', 'status'], $esc);
        self::assertSame('SELECT `position`, `name`, `teaser`, `image`, `website`, `type`, `status`, `id` FROM `rex_store` WHERE `position` IS NOT NULL AND `position` != \'\' AND `status` = ? ORDER BY `name` DESC LIMIT 50', $sql);
        self::assertSame([1], $params);

        $this->expectException(InvalidArgumentException::class);
        SourceQuery::build(self::stores(), ['position'], $esc);
    }

    public function testGeoJson(): void
    {
        $rows = [
            ['id' => 7, 'position' => '51.43,6.77', 'name' => 'A & B <i>x</i>', 'teaser' => '<p>Hallo</p><p>Welt</p>', 'image' => 'a.jpg,b.jpg', 'website' => 'https://example.org/a', 'type' => 'shop', 'status' => 1],
            ['id' => 8, 'position' => 'nonsense', 'name' => 'skip'],
            ['id' => 9, 'position' => '51,7', 'name' => 'C', 'image' => '../etc/passwd', 'website' => 'javascript:alert(1)', 'type' => ''],
        ];
        $geo = GeoJsonBuilder::build(self::stores(), $rows, static fn (string $f): string => '/media/small/' . $f);
        self::assertCount(2, $geo['features']);
        $f = $geo['features'][0];
        self::assertSame([6.77, 51.43], $f['geometry']['coordinates']);
        self::assertSame('stores:7', $f['properties']['id']);
        self::assertSame('A & B x', $f['properties']['title']);
        self::assertSame('Hallo Welt', $f['properties']['description']);
        self::assertSame('/media/small/a.jpg', $f['properties']['image']);
        self::assertSame('https://example.org/a', $f['properties']['url']);
        self::assertSame('shop', $f['properties']['category']);
        self::assertStringContainsString('<strong class="vm-popup-title">A &amp; B x</strong>', $f['properties']['popup']);
        self::assertStringNotContainsString('<i>', $f['properties']['popup']);
        $g = $geo['features'][1]['properties'];
        self::assertArrayNotHasKey('image', $g);
        self::assertArrayNotHasKey('url', $g);
        self::assertArrayNotHasKey('category', $g);
    }

    public function testGeoJsonLatLngAndLinks(): void
    {
        $s = Source::fromArray('ev', ['table' => 'rex_ev', 'lat' => 'la', 'lng' => 'lo', 'title' => 't', 'link' => 'art', 'link_type' => 'article']);
        $geo = GeoJsonBuilder::build($s, [['la' => '51.5', 'lo' => '7.1', 't' => 'x', 'art' => '5'], ['la' => '95', 'lo' => '7', 't' => 'y']], null, static fn (int $id): string => '/artikel-' . $id . '/');
        self::assertCount(1, $geo['features']);
        self::assertSame('/artikel-5/', $geo['features'][0]['properties']['url']);
        self::assertSame('ev:1', $geo['features'][0]['properties']['id']);

        $p = Source::fromArray('p', ['table' => 'rex_p', 'location' => 'pos', 'link_pattern' => '/orte/{slug}/']);
        self::assertSame('/orte/a%20b%2F/', GeoJsonBuilder::link($p, ['slug' => 'a b/'], null));
        self::assertSame('', GeoJsonBuilder::link($p, ['slug' => ''], null));
        self::assertSame('', GeoJsonBuilder::safeUrl('//evil.example/'));
        self::assertSame('', GeoJsonBuilder::safeUrl('data:text/html,x'));
        self::assertSame('', GeoJsonBuilder::text(['x'], 10));
        self::assertSame('abcd…', GeoJsonBuilder::text('abcdefgh', 5));
    }

    public function testRootPath(): void
    {
        self::assertSame('/media/x.jpg', Sources::rootPath('../media/x.jpg', '/'));
        self::assertSame('/sub/index.php?rex_media_type=a', Sources::rootPath('./index.php?rex_media_type=a', '/sub/'));
        self::assertSame('/media/x.jpg', Sources::rootPath('/media/x.jpg', '/sub/'));
        self::assertSame('https://cdn.example/x.jpg', Sources::rootPath('https://cdn.example/x.jpg', '/'));
    }

    public function testExpandAttributes(): void
    {
        $url = static fn (string $n): ?string => 'stores' === $n || 'events' === $n ? '/index.php?rex-api-call=maps_source&name=' . $n : null;
        self::assertSame(['zoom' => 5], Sources::expandAttributes(['zoom' => 5, 'source' => 'unknown'], $url));

        $one = Sources::expandAttributes(['source' => 'stores'], $url);
        self::assertSame('/index.php?rex-api-call=maps_source&name=stores', $one['geojson']);
        self::assertSame(Sources::GEOJSON_MAP, $one['geojson-map']);
        self::assertArrayNotHasKey('source', $one);

        $two = Sources::expandAttributes(['source' => 'stores, events', 'geojson-sources' => '[{"url":"/media/a.geojson"}]'], $url);
        self::assertCount(3, $two['geojson-sources']);
        self::assertSame('/media/a.geojson', $two['geojson-sources'][0]['url']);

        $withGeo = Sources::expandAttributes(['source' => 'stores', 'geojson' => '/media/x.geojson'], $url);
        self::assertSame('/media/x.geojson', $withGeo['geojson']);
        self::assertCount(1, $withGeo['geojson-sources']);
    }

    public function testExpandHtml(): void
    {
        $url = static fn (string $n): ?string => 'stores' === $n ? '/index.php?rex-api-call=maps_source&name=stores' : null;
        $html = Sources::expandHtml('<p><vectormap source="stores" cluster zoom="9"></vectormap><vectormap zoom="2"></vectormap></p>', $url);
        self::assertStringContainsString('<vectormap cluster zoom="9" geojson="/index.php?rex-api-call=maps_source&amp;name=stores" geojson-map="', $html);
        self::assertStringNotContainsString('source="stores"', $html);
        self::assertStringContainsString('<vectormap zoom="2">', $html);
    }

    public function testMapBuilderSource(): void
    {
        self::assertSame(['source' => 'stores,events'], new MapBuilder()->source('stores', ' events ', '')->attributes());
        self::assertSame([], new MapBuilder()->source('stores')->source()->attributes());
    }
}
