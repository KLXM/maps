<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests\Svg;

use Klxm\Maps\Svg\Boxes;
use PHPUnit\Framework\TestCase;

final class BoxesTest extends TestCase
{
    public function testCollisionsAndFrame(): void
    {
        $boxes = new Boxes(200, 100);
        self::assertTrue($boxes->fits([10, 10, 50, 30]));
        $boxes->add([10, 10, 50, 30]);
        self::assertFalse($boxes->fits([40, 20, 80, 40]), 'overlap');
        self::assertFalse($boxes->fits([51, 10, 90, 30]), 'padding');
        self::assertTrue($boxes->fits([60, 10, 90, 30]));
        self::assertFalse($boxes->fits([180, 10, 210, 30]), 'outside the frame');
    }

    public function testTextWidthAndRotation(): void
    {
        self::assertGreaterThan(Boxes::textWidth('Köln', 12), Boxes::textWidth('KÖLN', 12));
        self::assertGreaterThan(Boxes::textWidth('Köln', 12), Boxes::textWidth('Köln', 12, true));
        self::assertEqualsWithDelta(2 * Boxes::textWidth('Rhein', 10), Boxes::textWidth('Rhein', 20), 1e-9);
        self::assertEqualsWithDelta([-50.0, -5.0, 50.0, 5.0], Boxes::rotated(0, 0, 100, 10, 0), 1e-9);
        self::assertEqualsWithDelta([-5.0, -50.0, 5.0, 50.0], Boxes::rotated(0, 0, 100, 10, 90), 1e-9);
    }
}
