<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests\Svg;

use Klxm\Maps\Svg\Geometry;
use PHPUnit\Framework\TestCase;

final class GeometryTest extends TestCase
{
    public function testProjection(): void
    {
        self::assertEqualsWithDelta([256.0, 256.0], Geometry::project(0, 0, 0), 1e-9);
        self::assertEqualsWithDelta([512.0, 512.0], Geometry::project(0, 0, 1), 1e-9);
        [$x, $y] = Geometry::project(Geometry::MAX_LAT, -180, 0);
        self::assertEqualsWithDelta(0.0, $x, 1e-9);
        self::assertEqualsWithDelta(0.0, $y, 1e-6);
        // Köln at zoom 14 lies in tile 8508/5489 (512 px tiles: zoom 15 pixels / 512)
        [$x, $y] = Geometry::project(50.941278, 6.958281, 14);
        self::assertSame([8508, 5489], [(int) floor($x / 512), (int) floor($y / 512)]);
    }

    public function testTilesOfAViewport(): void
    {
        [$cx, $cy] = Geometry::project(50.941278, 6.958281, 15);
        $tiles = Geometry::tiles($cx - 400, $cy - 225, 800, 450, 15, 14);
        self::assertNotEmpty($tiles);
        foreach ($tiles as $t) {
            self::assertSame(14, $t['z']);
            self::assertSame(1024.0, (float) $t['size']);
            self::assertLessThan(800, $t['left']);
            self::assertGreaterThan(-1024, $t['left']);
        }
        self::assertLessThanOrEqual(4, count($tiles));
        // the world wraps across the antimeridian
        $wrap = Geometry::tiles(-100, 0, 200, 100, 1, 14);
        self::assertSame([1, 0], [$wrap[0]['x'], $wrap[count($wrap) - 1]['x']]);
    }

    public function testClipRing(): void
    {
        $square = [[-50, -50], [50, -50], [50, 50], [-50, 50], [-50, -50]];
        $clipped = Geometry::clipRing($square, 0, 0, 100, 100);
        self::assertEqualsWithDelta(2500.0, abs(Geometry::area($clipped)), 1e-9);
        self::assertSame($clipped[0], $clipped[count($clipped) - 1]);
        self::assertSame([], Geometry::clipRing([[200, 200], [300, 200], [300, 300], [200, 200]], 0, 0, 100, 100));
        // winding stays (holes keep working with fill-rule nonzero)
        self::assertGreaterThan(0, Geometry::area(Geometry::clipRing($square, 0, 0, 100, 100)) * Geometry::area($square));
    }

    public function testClipLine(): void
    {
        $parts = Geometry::clipLine([[-10, 50], [50, 50], [50, 150], [80, 150], [80, 50], [110, 50]], 0, 0, 100, 100);
        self::assertCount(2, $parts);
        self::assertEquals([[0.0, 50.0], [50.0, 50.0], [50.0, 100.0]], $parts[0]);
        self::assertEquals([[80.0, 100.0], [80.0, 50.0], [100.0, 50.0]], $parts[1]);
        self::assertSame([], Geometry::clipLine([[200, 0], [300, 0]], 0, 0, 100, 100));
    }

    public function testSimplify(): void
    {
        $line = [[0.0, 0.0], [1.0, 0.1], [2.0, -0.1], [3.0, 0.0], [4.0, 5.0]];
        self::assertSame([[0.0, 0.0], [3.0, 0.0], [4.0, 5.0]], Geometry::simplify($line, 0.5));
        $ring = [[0.0, 0.0], [10.0, 0.0], [10.0, 0.01], [10.0, 10.0], [0.0, 10.0], [0.0, 0.0]];
        self::assertCount(5, Geometry::simplify($ring, 0.5));
    }

    public function testPathIsCompactAndRelative(): void
    {
        self::assertSame('M10 20l5 0 0-5.5z', Geometry::path([[[10.0, 20.0], [15.0, 20.0], [15.0, 14.5], [10.0, 20.0]]], true));
        self::assertSame('M0 0l1.2-3.4-1.2 3.4', Geometry::path([[[0.0, 0.0], [1.2, -3.4], [0.0, 0.0]]], false));
        // no drift: relative steps of rounded coordinates
        self::assertSame('M0 0l0.3 0 0.4 0', Geometry::path([[[0.0, 0.0], [0.33, 0.0], [0.66, 0.0]]], false));
        // zero-length steps and degenerate rings are dropped
        self::assertSame('', Geometry::path([[[1.0, 1.0], [1.01, 1.0]]], false));
        self::assertSame('1.5', Geometry::num(1.50));
        self::assertSame('0', Geometry::num(-0.04));
    }

    public function testPoleOfInaccessibility(): void
    {
        [$x, $y, $d] = Geometry::pole([[[0.0, 0.0], [100.0, 0.0], [100.0, 100.0], [0.0, 100.0], [0.0, 0.0]]]);
        self::assertEqualsWithDelta(50, $x, 1.5);
        self::assertEqualsWithDelta(50, $y, 1.5);
        self::assertEqualsWithDelta(50, $d, 1.5);
        // L shape: the pole lies in the thick part, not in the corner of the bounding box
        [$x, $y] = Geometry::pole([[[0.0, 0.0], [100.0, 0.0], [100.0, 30.0], [30.0, 30.0], [30.0, 100.0], [0.0, 100.0], [0.0, 0.0]]]);
        self::assertGreaterThan(0, Geometry::distance($x, $y, Geometry::segments([[[0.0, 0.0], [100.0, 0.0], [100.0, 30.0], [30.0, 30.0], [30.0, 100.0], [0.0, 100.0], [0.0, 0.0]]])));
    }
}
