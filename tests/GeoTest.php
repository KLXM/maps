<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests;

use InvalidArgumentException;
use Klxm\Maps\Geo;
use Klxm\Maps\Point;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/autoload.php';

/** Coordinate parsing, Point, distances, bounding boxes, radius SQL */
final class GeoTest extends TestCase
{
    /** @return iterable<string, array{mixed, ?array{float, float}}> */
    public static function inputs(): iterable
    {
        yield 'picker value' => ['51.430000,6.770000', [51.43, 6.77]];
        yield 'with space' => ['51.43, 6.77', [51.43, 6.77]];
        yield 'semicolon' => ['51.43;6.77', [51.43, 6.77]];
        yield 'blank separated' => [' 51.43 6.77 ', [51.43, 6.77]];
        yield 'negative' => ['-33.8688,151.2093', [-33.8688, 151.2093]];
        yield 'list' => [[51.43, 6.77], [51.43, 6.77]];
        yield 'lat/lon keys' => [['lat' => '51.43', 'lon' => '6.77'], [51.43, 6.77]];
        yield 'out of range' => ['91,0', null];
        yield 'lng out of range' => ['0,181', null];
        yield 'text' => ['Duisburg', null];
        yield 'empty' => ['', null];
        yield 'three numbers' => ['1,2,3', null];
        yield 'null' => [null, null];
    }

    #[DataProvider('inputs')]
    public function testParse(mixed $input, ?array $expected): void
    {
        $p = Geo::parse($input);
        self::assertSame($expected, null === $p ? null : [$p->lat, $p->lng]);
    }

    public function testPoint(): void
    {
        $p = new Point(51.43, 6.77);
        self::assertSame('51.430000,6.770000', $p->toValue());
        self::assertSame('51.43, 6.77', (string) $p);
        self::assertSame(['lat' => 51.43, 'lng' => 6.77], $p->toArray());
        self::assertEquals($p, Point::fromString('51.43,6.77'));
        $this->expectException(InvalidArgumentException::class);
        Point::fromString('nope');
    }

    public function testDistance(): void
    {
        // Duisburg Hbf – Düsseldorf Hbf ≈ 21.5 km
        $d = Geo::distance(new Point(51.4296, 6.7756), new Point(51.2203, 6.7943));
        self::assertEqualsWithDelta(23.3, $d, 0.3);
        self::assertSame(0.0, Geo::distance(new Point(1, 1), new Point(1, 1)));
        self::assertTrue(Geo::within(new Point(51.43, 6.78), new Point(51.43, 6.77), 1));
        self::assertFalse(Geo::within(new Point(51.43, 6.9), new Point(51.43, 6.77), 1));
    }

    public function testBounds(): void
    {
        $b = Geo::bounds(new Point(51.43, 6.77), 10);
        self::assertEqualsWithDelta(51.34, $b['south'], 0.01);
        self::assertEqualsWithDelta(51.52, $b['north'], 0.01);
        self::assertEqualsWithDelta(6.626, $b['west'], 0.01);
        self::assertEqualsWithDelta(6.914, $b['east'], 0.01);
        self::assertSame(['south' => 89.91006796363, 'west' => -180.0, 'north' => 90.0, 'east' => 180.0], array_map(static fn (float $v): float => round($v, 11), Geo::bounds(new Point(90, 0), 10)));
        $this->expectException(InvalidArgumentException::class);
        Geo::bounds(new Point(0, 0), -1);
    }

    public function testNearbySql(): void
    {
        $near = Geo::nearbySql('lat', 'shop.lng', new Point(51.43, 6.77), 25);
        self::assertStringStartsWith('`lat` BETWEEN ? AND ? AND `shop`.`lng` BETWEEN ? AND ? AND (', $near['where']);
        self::assertStringEndsWith(' <= ?', $near['where']);
        self::assertCount(5, $near['params']);
        self::assertSame(25.0, $near['params'][4]);
        self::assertStringNotContainsString('?', $near['distance']);
        $this->expectException(InvalidArgumentException::class);
        Geo::nearbySql('lat; DROP TABLE x', 'lng', new Point(0, 0), 1);
    }
}
