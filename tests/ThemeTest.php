<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests;

use Klxm\Maps\Theme;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

// runs without REDAXO and without the composer autoloader of a REDAXO installation
if (!class_exists(Theme::class)) {
    require_once dirname(__DIR__) . '/src/Theme.php';
}

/**
 * Theme::derive() / ::darkVariant() must give exactly what vmDeriveThemeColors() / vmDarkThemeColors() of the
 * component give – the expectations below are the same as in build/test/theme.test.mjs.
 */
final class ThemeTest extends TestCase
{
    public function testKeys(): void
    {
        self::assertSame([
            'land', 'water', 'green', 'farmland', 'road_major', 'road_minor', 'road_casing', 'rail', 'building',
            'outline', 'label', 'label_halo', 'road_label', 'route_line', 'boundary', 'accent',
        ], Theme::KEYS);
    }

    public function testEmptyInputGivesTheDefaultLightTheme(): void
    {
        self::assertSame([
            'land' => '#f2efe9', 'water' => '#adcfe8', 'green' => '#cddeba', 'farmland' => '#e1e7d4',
            'road_major' => '#fdfdfc', 'road_minor' => '#f9f8f5', 'road_casing' => '#cbc9c4', 'rail' => '#a6a5a0',
            'building' => '#dcd9d4', 'outline' => '#c6c4bf', 'label' => '#353533', 'label_halo' => '#f2efe9',
            'road_label' => '#51514e', 'route_line' => '#2b7095', 'boundary' => '#9d9b97', 'accent' => '#2b7095',
        ], Theme::derive([]));
    }

    public function testGivenValuesAreKeptAndOptionsPassThrough(): void
    {
        $c = Theme::derive(['route_line' => '#123456', 'label' => '#333', 'halo_width' => 1.5, 'customize_outlines' => false]);
        self::assertSame('#333', $c['label']);
        self::assertSame('#123456', $c['accent']);
        self::assertSame('#123456', $c['route_line']);
        self::assertSame('#504f4e', $c['road_label']);
        self::assertSame(1.5, $c['halo_width']);
        self::assertFalse($c['customize_outlines']);
    }

    public function testAccentWinsForDerivedKeys(): void
    {
        $c = Theme::derive(['accent' => '#c0392b', 'route_line' => '#00ff00']);
        self::assertSame('#c0392b', $c['accent']);
        self::assertSame('#00ff00', $c['route_line']);
    }

    public function testDarkLand(): void
    {
        $c = Theme::derive(['land' => '#16161d']);
        self::assertSame('#1e3650', $c['water']);
        self::assertSame('#d5d5d6', $c['label']);
        self::assertSame('#6cb4e4', $c['accent']);
    }

    #[DataProvider('lands')]
    public function testLabelsAreReadable(string $land): void
    {
        $c = Theme::derive(['land' => $land]);
        self::assertGreaterThanOrEqual(4.5, Theme::contrast($c['label'], $c['land']));
    }

    /** @return iterable<array{string}> */
    public static function lands(): iterable
    {
        foreach (['#ffffff', '#f2efe9', '#e0e0e0', '#202020', '#16161d', '#0b2030', '#fff4d6'] as $land) {
            yield $land => [$land];
        }
    }

    public function testNonHexValuesPassThrough(): void
    {
        $c = Theme::derive(['land' => 'rgba(0,0,0,1)', 'water' => ' #0af ']);
        self::assertSame('rgba(0,0,0,1)', $c['land']);
        self::assertSame('#0af', $c['water']);
        self::assertSame('#f2efe9', $c['label_halo']);
    }

    public function testDarkVariant(): void
    {
        $d = Theme::darkVariant(['land' => '#f4f1ea', 'accent' => '#c0392b']);
        self::assertSame('#1b1d22', $d['land']);
        self::assertSame('#d67e75', $d['accent']);
        self::assertSame('#d67e75', $d['route_line']);
        self::assertSame('#d6d6d7', $d['label']);
        self::assertSame(Theme::derive(['land' => '#16161d']), Theme::darkVariant(['land' => '#16161d']));
    }

    public function testHexHelpers(): void
    {
        self::assertSame([170, 187, 204], Theme::parseHex('#AbC'));
        self::assertNull(Theme::parseHex('red'));
        self::assertSame('#808080', Theme::mix('#000000', '#ffffff', 0.5));
        self::assertSame('rgb(0,0,0)', Theme::mix('rgb(0,0,0)', '#ffffff', 0.5));
        self::assertEqualsWithDelta(21.0, Theme::contrast('#000', '#fff'), 1e-9);
    }

    public function testBuiltInThemesMatchTheComponent(): void
    {
        $js = (string) file_get_contents(dirname(__DIR__) . '/assets/build/vectormaps.module.js');
        $block = substr($js, (int) strpos($js, 'const VM_BUILT_IN_THEMES = {'));
        $block = substr($block, 0, (int) strpos($block, "\n};"));
        preg_match_all("/\n    (\\w+): \\{\n        label: '[^']*',\n        colors: \\{(.*?)\n        \\},/s", $block, $themes, PREG_SET_ORDER);
        $parsed = [];
        foreach ($themes as [, $name, $body]) {
            preg_match_all("/(\\w+):\\s+'(#[0-9a-f]+)'/", $body, $pairs, PREG_SET_ORDER);
            foreach ($pairs as [, $key, $value]) {
                $parsed[$name][$key] = $value;
            }
        }
        self::assertSame(Theme::BUILT_IN, $parsed);
    }

    public function testResolve(): void
    {
        self::assertSame(Theme::derive(Theme::BUILT_IN['redaxo']), Theme::resolve('redaxo'));
        self::assertSame(Theme::derive(Theme::BUILT_IN['dark']), Theme::resolve('redaxo', true), 'built-in themes turn into "dark"');
        self::assertSame(Theme::derive([]), Theme::resolve('auto'));
        self::assertSame(Theme::darkVariant([]), Theme::resolve('', true));
        self::assertSame(Theme::darkVariant(['land' => '#ffffff']), Theme::resolve(['land' => '#ffffff'], true));

        $custom = static fn (string $name): ?array => match ($name) {
            'brand' => ['colors' => ['land' => '#fafafa', 'accent' => '#c00000'], 'dark' => 'brand-night'],
            'brand-night' => ['colors' => ['land' => '#101010']],
            'plain' => ['colors' => ['land' => '#fafafa']],
            'loop' => ['colors' => ['land' => '#fafafa'], 'dark' => 'loop'],
            default => null,
        };
        self::assertSame('#fafafa', Theme::resolve('brand', false, $custom)['land']);
        self::assertSame('#101010', Theme::resolve('brand', true, $custom)['land'], 'dark counterpart of a custom theme');
        self::assertSame(Theme::darkVariant(['land' => '#fafafa']), Theme::resolve('plain', true, $custom));
        self::assertSame(Theme::darkVariant(['land' => '#fafafa']), Theme::resolve('loop', true, $custom));
        self::assertSame(Theme::derive([]), Theme::resolve('unknown', false, $custom));
    }
}
