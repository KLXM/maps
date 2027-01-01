<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests;

use InvalidArgumentException;
use Klxm\Maps\Maps;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/autoload.php';

/** Maps::tag()/element() escaping and the fluent builder */
final class MapsTest extends TestCase
{
    public function testAttributesAreEscaped(): void
    {
        $html = Maps::tag([
            'lat' => 51.43,
            'lng' => 6.77,
            'zoom' => 13,
            'title' => '"><script>alert(1)</script>',
            'onload' => null,
            'locate' => true,
            'fullscreen' => false,
            'bad name' => 'x',
            '"onerror' => 'x',
            'markers' => [['lat' => 51.43, 'lng' => 6.77, 'popup' => '<b>A & B</b> "quoted" \'single\'']],
        ], '<a href="#">Fallback</a>');

        self::assertSame(
            '<vectormap lat="51.43" lng="6.77" zoom="13" title="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;" locate'
            . ' markers="[{&quot;lat&quot;:51.43,&quot;lng&quot;:6.77,&quot;popup&quot;:&quot;&lt;b&gt;A &amp; B&lt;/b&gt; \&quot;quoted\&quot; &apos;single&apos;&quot;}]">'
            . '<a href="#">Fallback</a></vectormap>',
            $html,
        );
        self::assertTrue(Maps::assetsNeeded());
    }

    public function testFloatsAreTrimmed(): void
    {
        self::assertSame('51.4300001', Maps::attributeValue(51.43000012));
        self::assertSame('6', Maps::attributeValue(6.0));
        self::assertSame('[1.0,2.5]', Maps::attributeValue([1.0, 2.5]));
    }

    public function testBuilder(): void
    {
        $html = Maps::map()
            ->center(51.43, 6.77)
            ->zoom(14)
            ->style('positron')
            ->theme('dark')
            ->marker(51.43, 6.77, 'Hier')
            ->marker(51.44, 6.78, color: '#c00')
            ->route(to: 'Duisburg Hbf', panel: true)
            ->themeColors(['land' => '#ffffff'], ['land' => '#000000'])
            ->markerList()
            ->label('Anfahrt')
            ->locate()
            ->locate(false)
            ->render();

        self::assertSame(
            '<vectormap lat="51.43" lng="6.77" zoom="14" map-style="positron" theme="dark" route-to="Duisburg Hbf" route-panel'
            . ' theme-colors="{&quot;land&quot;:&quot;#ffffff&quot;}" theme-colors-dark="{&quot;land&quot;:&quot;#000000&quot;}"'
            . ' marker-list aria-label="Anfahrt"'
            . ' markers="[{&quot;lat&quot;:51.43,&quot;lng&quot;:6.77,&quot;popup&quot;:&quot;Hier&quot;},{&quot;lat&quot;:51.44,&quot;lng&quot;:6.78,&quot;color&quot;:&quot;#c00&quot;}]"></vectormap>',
            $html,
        );
        self::assertSame($html, (string) Maps::map()->center(51.43, 6.77)->zoom(14)->style('positron')->theme('dark')
            ->marker(51.43, 6.77, 'Hier')->marker(51.44, 6.78, color: '#c00')->route(to: 'Duisburg Hbf', panel: true)
            ->themeColors(['land' => '#ffffff'], ['land' => '#000000'])->markerList()->label('Anfahrt'));
    }

    public function testBuilderRejectsInvalidInput(): void
    {
        $this->expectException(InvalidArgumentException::class);
        Maps::map()->marker(91, 0);
    }

    public function testUnknownRouteMode(): void
    {
        $this->expectException(InvalidArgumentException::class);
        Maps::map()->route(to: 'x', mode: 'flying');
    }

    public function testFilterSearchExportOptions(): void
    {
        $attrs = Maps::map()->markerFilter()->markerSearch(placeholder: 'Shop …')->markerNear()->textAlternative('visible')->export(filename: 'plan')->attributes();
        self::assertTrue($attrs['marker-filter']);
        self::assertTrue($attrs['marker-search']);
        self::assertSame('Shop …', $attrs['marker-search-placeholder']);
        self::assertTrue($attrs['marker-near']);
        self::assertSame('visible', $attrs['text-alternative']);
        self::assertSame('png', $attrs['export']);
        self::assertSame('plan', $attrs['export-filename']);

        $off = Maps::map()->markerSearch(placeholder: 'x')->markerSearch(false)->export()->export(false)->attributes();
        self::assertArrayNotHasKey('marker-search', $off);
        self::assertArrayNotHasKey('marker-search-placeholder', $off);
        self::assertArrayNotHasKey('export', $off);
    }

    public function testScrollProtection(): void
    {
        self::assertSame('off', Maps::map()->scrollProtection(false)->attributes()['scroll-protection']);
        self::assertSame('on', Maps::map()->scrollProtection()->attributes()['scroll-protection']);
        self::assertArrayNotHasKey('scroll-protection', Maps::map()->attributes());
    }

    public function testUnknownTextAlternative(): void
    {
        $this->expectException(InvalidArgumentException::class);
        Maps::map()->textAlternative('loud');
    }
}
