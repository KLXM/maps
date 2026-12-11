<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests\Svg;

use Klxm\Maps\Svg\Geometry;
use Klxm\Maps\Svg\Mvt;
use Klxm\Maps\Svg\StreetMap;
use Klxm\Maps\Theme;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/MvtEncoder.php';
require_once __DIR__ . '/SvgAssertions.php';

final class StreetMapTest extends TestCase
{
    private const float LAT = 50.941278;
    private const float LNG = 6.958281;

    /** One tile around the centre (zoom 14): a lake, a primary road with a name, a city and a building */
    private function renderer(?array &$requested = null): StreetMap
    {
        [$x, $y] = Geometry::project(self::LAT, self::LNG, 14);
        $tx = (int) floor($x / 512);
        $ty = (int) floor($y / 512);
        // centre in tile coordinates (extent 4096)
        $cx = (int) (($x - $tx * 512) * 8);
        $cy = (int) (($y - $ty * 512) * 8);
        $tile = MvtEncoder::tile([
            'water' => [['type' => Mvt::POLYGON, 'props' => ['class' => 'river'], 'parts' => [[[$cx + 400, 0], [4096, 0], [4096, 4096], [$cx + 400, 4096], [$cx + 400, 0]]]]],
            'building' => [['type' => Mvt::POLYGON, 'parts' => [[[$cx - 200, $cy - 200], [$cx - 100, $cy - 200], [$cx - 100, $cy - 100], [$cx - 200, $cy - 100], [$cx - 200, $cy - 200]]]]],
            'transportation' => [['type' => Mvt::LINE, 'props' => ['class' => 'primary'], 'parts' => [[[0, $cy], [$cx + 390, $cy]]]]],
            'transportation_name' => [['type' => Mvt::LINE, 'props' => ['class' => 'primary', 'name' => 'Domstraße', 'name:en' => 'Cathedral Street'], 'parts' => [[[0, $cy], [$cx + 390, $cy]]]]],
            'place' => [['type' => Mvt::POINT, 'props' => ['class' => 'city', 'name' => 'Köln', 'name:en' => 'Cologne', 'rank' => 1], 'parts' => [[[$cx, $cy - 300]]]]],
        ]);
        $requested = [];

        return new StreetMap(static function (int $z, int $x, int $y) use ($tx, $ty, $tile, &$requested): ?string {
            $requested[] = [$z, $x, $y];

            return $x === $tx && $y === $ty ? $tile : null;
        });
    }

    public function testRendersAnAccessibleCspCleanSvg(): void
    {
        $svg = $this->renderer($requested)->render(self::LAT, self::LNG, 14.5, 600, 400, Theme::derive([]), [
            'title' => 'Karte Köln', 'attribution' => '© OpenMapTiles © OpenStreetMap',
            'markers' => [['lat' => self::LAT, 'lng' => self::LNG, 'title' => 'Dom', 'label' => 'Dom', 'url' => '/dom']],
        ]);
        $xp = SvgAssertions::parse($svg);
        self::assertNotEmpty($requested);
        foreach ($requested as [$z]) {
            self::assertSame(14, $z, 'tile zoom = floor(zoom)');
        }
        self::assertSame('600', $xp->evaluate('string(/s:svg/@width)'));
        self::assertSame('0 0 600 400', $xp->evaluate('string(/s:svg/@viewBox)'));
        self::assertSame('Karte Köln', $xp->evaluate('string(/s:svg/s:title)'));
        self::assertSame('group', $xp->evaluate('string(/s:svg/@role)'), 'a marker with a link: role group, not img');
        self::assertSame(1, $xp->query('//s:path[contains(@class, "vm-f-water")]')->length);
        self::assertSame(1, $xp->query('//s:path[contains(@class, "vm-f-building")]')->length);
        self::assertGreaterThanOrEqual(2, $xp->query('//s:path[contains(@class, "vm-s-casing") or contains(@class, "vm-s-major")]')->length);
        // labels: city and road name, each once as halo and once as text
        self::assertSame(2, $xp->query('//s:text[.="Köln"]')->length);
        self::assertSame(2, $xp->query('//s:text[.="Domstraße"]')->length);
        // marker as link with a name, its label, attribution
        self::assertSame('/dom', $xp->evaluate('string(//s:a/@href)'));
        self::assertSame('Dom', $xp->evaluate('string(//s:a/@aria-label)'));
        self::assertSame(2, $xp->query('//s:text[.="Dom"]')->length);
        self::assertStringContainsString('OpenStreetMap', $xp->evaluate('string(//s:g[@class="vm-svg-attribution"]/s:text)'));
        self::assertStringNotContainsString('<style', $svg);
        self::assertStringContainsString(StreetMap::FONT, html_entity_decode($svg, ENT_QUOTES | ENT_XML1));
    }

    public function testLanguageThemeAndPrint(): void
    {
        $dark = Theme::resolve('dark');
        $svg = $this->renderer()->render(self::LAT, self::LNG, 14.5, 600, 400, $dark, ['language' => 'en', 'print' => true]);
        $xp = SvgAssertions::parse($svg);
        self::assertSame(2, $xp->query('//s:text[.="Cologne"]')->length);
        self::assertSame($dark['land'], $xp->evaluate('string(//s:rect[contains(@class, "vm-f-land")]/@fill)'));
        self::assertSame('sans-serif', $xp->evaluate('string(/s:svg/@font-family)'), 'dompdf knows only generic fonts');
        self::assertSame(0, $xp->query('//@stroke-linecap')->length, 'print: no round caps beyond the frame');
        self::assertSame('img', $xp->evaluate('string(/s:svg/@role)'));
    }

    public function testDarkStyleForStandaloneFilesAndNoLabels(): void
    {
        $svg = $this->renderer()->render(self::LAT, self::LNG, 14.5, 600, 400, Theme::derive([]), ['dark' => Theme::darkVariant([]), 'labels' => false]);
        $xp = SvgAssertions::parse($svg);
        $style = $xp->evaluate('string(//s:style)');
        self::assertStringStartsWith('@media (prefers-color-scheme: dark)', $style);
        self::assertStringContainsString('.vm-f-land{fill:' . Theme::darkVariant([])['land'] . '}', $style);
        self::assertSame(0, $xp->query('//s:text[.="Köln"]')->length);
    }

    public function testWithoutTilesTheFrameStays(): void
    {
        $svg = new StreetMap(static fn (): ?string => null)->render(0, 0, 3, 300, 200, Theme::derive([]), ['markers' => [['lat' => 80, 'lng' => 0]]]);
        $xp = SvgAssertions::parse($svg);
        self::assertSame(2, $xp->query('//s:rect[contains(@class, "vm-f-land")]')->length, 'land and the box of the attribution');
        self::assertSame(0, $xp->query('//s:path')->length);
        self::assertSame(0, $xp->query('//s:g[@class="vm-svg-marker"]')->length, 'markers outside the frame are dropped');
    }

    public function testHelpers(): void
    {
        self::assertSame(1.2, StreetMap::interpolate([[10, 1.0], [12, 1.4]], 11));
        self::assertSame(1.0, StreetMap::interpolate([[10, 1.0], [12, 1.4]], 3));
        self::assertSame(1.4, StreetMap::interpolate([[10, 1.0], [12, 1.4]], 20));
        self::assertSame('motorway', StreetMap::roadGroup('trunk'));
        self::assertNull(StreetMap::roadGroup('rail'));
        self::assertSame('Köln', StreetMap::name(['name' => 'Köln', 'name:en' => 'Cologne'], 'de'));
        self::assertSame('Cologne', StreetMap::name(['name' => 'Köln', 'name:en' => 'Cologne'], 'en'));
    }
}
