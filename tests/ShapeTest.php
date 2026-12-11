<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests;

use Klxm\Maps\Point;
use Klxm\Maps\Shape;
use PHPUnit\Framework\TestCase;

final class ShapeTest extends TestCase
{
    public function testParsesThePickerValues(): void
    {
        $polygon = Shape::parse('{"type":"Feature","properties":{},"geometry":{"type":"Polygon","coordinates":[[[6.7,51.4],[6.8,51.4],[6.8,51.5],[6.7,51.4]]]}}');
        self::assertSame('polygon', Shape::type($polygon));
        $circle = Shape::parse(['type' => 'Feature', 'properties' => ['radius' => 1499.6], 'geometry' => ['type' => 'Point', 'coordinates' => [6.77, 51.43]]]);
        self::assertSame('circle', Shape::type($circle));
        self::assertSame(1500, $circle['properties']['radius']);
        self::assertSame('point', Shape::type(Shape::parse(['type' => 'Point', 'coordinates' => [6.77, 51.43]])));
        self::assertSame('line', Shape::type(Shape::parse(['type' => 'LineString', 'coordinates' => [[6.7, 51.4], [6.8, 51.5]]])));
        // an open ring is closed
        $open = Shape::parse(['type' => 'Polygon', 'coordinates' => [[[1, 1], [2, 1], [2, 2]]]]);
        self::assertSame([1.0, 1.0], $open['geometry']['coordinates'][0][3]);
        self::assertSame('{"type":"Feature","properties":{},"geometry":{"type":"Point","coordinates":[6.77,51.43]}}', Shape::toJson(Shape::parse(['type' => 'Point', 'coordinates' => [6.77, 51.43]])));
    }

    public function testRejectsInvalidValues(): void
    {
        self::assertNull(Shape::parse(''));
        self::assertNull(Shape::parse('{nope'));
        self::assertNull(Shape::parse('51.43,6.77'));
        self::assertNull(Shape::parse(['type' => 'Point', 'coordinates' => [200, 51]]));
        self::assertNull(Shape::parse(['type' => 'LineString', 'coordinates' => [[6.7, 51.4]]]));
        self::assertNull(Shape::parse(['type' => 'Polygon', 'coordinates' => [[[1, 1], [2, 2]]]]));
        self::assertNull(Shape::parse(['type' => 'MultiPolygon', 'coordinates' => []]));
    }

    public function testShapeTypesOfThePicker(): void
    {
        self::assertSame(['polygon', 'circle'], \Klxm\Maps\Maps::shapeTypes('Polygon, circle,foo,polygon'));
        self::assertSame(['line'], \Klxm\Maps\Maps::shapeTypes(['line']));
        self::assertSame([], \Klxm\Maps\Maps::shapeTypes(''));
    }

    public function testContains(): void
    {
        $polygon = Shape::parse(['type' => 'Polygon', 'coordinates' => [[[6.7, 51.4], [6.8, 51.4], [6.8, 51.5], [6.7, 51.5]]]]);
        self::assertTrue(Shape::contains($polygon, new Point(51.45, 6.75)));
        self::assertFalse(Shape::contains($polygon, new Point(51.55, 6.75)));
        $circle = Shape::parse(['type' => 'Feature', 'properties' => ['radius' => 1000], 'geometry' => ['type' => 'Point', 'coordinates' => [6.77, 51.43]]]);
        self::assertTrue(Shape::contains($circle, new Point(51.435, 6.77)));
        self::assertFalse(Shape::contains($circle, new Point(51.45, 6.77)));
        self::assertFalse(Shape::contains(null, new Point(51.43, 6.77)));
        self::assertFalse(Shape::contains(Shape::parse(['type' => 'Point', 'coordinates' => [6.77, 51.43]]), new Point(51.43, 6.77)));
    }
}
