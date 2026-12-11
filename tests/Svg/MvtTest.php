<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests\Svg;

use Klxm\Maps\Svg\Mvt;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/MvtEncoder.php';

final class MvtTest extends TestCase
{
    private function fixture(): string
    {
        return MvtEncoder::tile([
            'water' => [
                ['type' => Mvt::POLYGON, 'props' => ['class' => 'lake'], 'parts' => [[[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]]]],
            ],
            'transportation' => [
                ['type' => Mvt::LINE, 'props' => ['class' => 'primary', 'layer' => -1, 'oneway' => true, 'width' => 7.5, 'rank' => 300], 'parts' => [[[10, 20], [30, 40], [5, 60]], [[1, 1], [2, 2]]]],
            ],
            'place' => [
                ['type' => Mvt::POINT, 'props' => ['name' => 'Köln', 'class' => 'city'], 'parts' => [[[2048, 1024]]]],
            ],
        ], 512);
    }

    public function testDecodesLayersPropertiesAndGeometry(): void
    {
        $layers = Mvt::decode($this->fixture());
        self::assertSame(['water', 'transportation', 'place'], array_keys($layers));
        self::assertSame(512, $layers['water']['extent']);

        $water = $layers['water']['features'][0];
        self::assertSame(Mvt::POLYGON, $water['type']);
        self::assertSame(['class' => 'lake'], $water['props']);
        self::assertSame([[[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]]], $water['geometry']);

        $road = $layers['transportation']['features'][0];
        self::assertSame(['class' => 'primary', 'layer' => -1, 'oneway' => true, 'width' => 7.5, 'rank' => 300], $road['props']);
        self::assertSame([[[10, 20], [30, 40], [5, 60]], [[1, 1], [2, 2]]], $road['geometry']);

        self::assertSame([[[2048, 1024]]], $layers['place']['features'][0]['geometry']);
        self::assertSame('Köln', $layers['place']['features'][0]['props']['name']);
    }

    public function testOnlyRequestedLayersAndGzip(): void
    {
        $layers = Mvt::decode(gzencode($this->fixture()), ['place']);
        self::assertSame(['place'], array_keys($layers));
    }

    public function testZigzagAndVarint(): void
    {
        foreach ([0, 1, -1, 2, -2, 63, -64, 1000000, -1000000] as $n) {
            self::assertSame($n, Mvt::zigzag(MvtEncoder::zigzag($n)));
        }
        $p = 0;
        self::assertSame(300, Mvt::varint(MvtEncoder::varint(300), $p));
        self::assertSame(2, $p);
    }

    public function testBrokenInputGivesNoError(): void
    {
        self::assertSame([], Mvt::decode(''));
        $truncated = substr($this->fixture(), 0, 40);
        self::assertIsArray(Mvt::decode($truncated));
    }
}
