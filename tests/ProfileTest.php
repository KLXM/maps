<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests;

use Klxm\Maps\MapBuilder;
use Klxm\Maps\MapsProfileBuilder;
use Klxm\Maps\Profile\Profile;
use Klxm\Maps\Profile\ProfileForm;
use Klxm\Maps\Profile\Profiles;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/autoload.php';

/** Profiles: resolution order, merging, cleaning, HTML expansion, form round trip – without REDAXO */
final class ProfileTest extends TestCase
{
    public function testCodeWinsOverConfigWinsOverBuiltin(): void
    {
        $code = ['stores' => new Profile('stores', 'Code', source: Profile::SOURCE_CODE)];
        $config = [
            'stores' => new Profile('stores', 'Config'),
            'maps.contact' => new Profile('maps.contact', 'Customized'),
            'own' => new Profile('own', 'Own'),
        ];
        $builtin = [
            'maps.contact' => new Profile('maps.contact', 'Builtin', source: Profile::SOURCE_BUILTIN),
            'maps.quiet' => new Profile('maps.quiet', 'Quiet', source: Profile::SOURCE_BUILTIN),
        ];

        $all = Profile::resolve($code, $config, $builtin);

        self::assertSame(['stores', 'maps.contact', 'maps.quiet', 'own'], array_keys($all));
        self::assertSame('Code', $all['stores']->label);
        self::assertSame('Customized', $all['maps.contact']->label);
        self::assertSame('Quiet', $all['maps.quiet']->label);
        self::assertSame('Own', $all['own']->label);
    }

    public function testElementAttributesWin(): void
    {
        $profile = new Profile('stores', attributes: ['map-style' => 'positron', 'zoom' => 12, 'locate' => true, 'cluster' => true]);

        $attributes = $profile->apply(['profile' => 'stores', 'zoom' => 15, 'locate' => false, 'lat' => 51.4]);

        self::assertSame('stores', $attributes['data-maps-profile']);
        self::assertArrayNotHasKey('profile', $attributes);
        self::assertSame('positron', $attributes['map-style']);
        self::assertSame(15, $attributes['zoom']);
        self::assertFalse($attributes['locate']); // omitted by Maps::element()
        self::assertTrue($attributes['cluster']);
        self::assertSame(51.4, $attributes['lat']);
    }

    public function testBuilderMergeOrder(): void
    {
        $profile = new Profile('stores', attributes: ['map-style' => 'positron', 'zoom' => 12.0, 'locate' => true, 'fullscreen' => true, 'height' => '60vh']);

        // calls before and after profile() win; switched off (false) removes the attribute of the profile
        $attributes = new MapBuilder()->zoom(15)->profile($profile)->locate(false)->style('dark')->attributes();

        self::assertSame('dark', $attributes['map-style']);
        self::assertSame(15.0, $attributes['zoom']);
        self::assertArrayNotHasKey('locate', $attributes);
        self::assertTrue($attributes['fullscreen']);
        self::assertSame('60vh', $attributes['height']);
        self::assertSame('stores', $attributes['data-maps-profile']);
        // the profile comes first in the element
        self::assertSame('data-maps-profile', array_key_first($attributes));
    }

    public function testBuilderMarkersReplaceTheProfileMarkers(): void
    {
        $profile = new Profile('p', attributes: ['markers' => [['lat' => 1.0, 'lng' => 2.0]]]);

        self::assertSame([['lat' => 1.0, 'lng' => 2.0]], new MapBuilder()->profile($profile)->attributes()['markers']);
        self::assertSame([['lat' => 3.0, 'lng' => 4.0]], new MapBuilder()->profile($profile)->marker(3.0, 4.0)->attributes()['markers']);
    }

    public function testBuilderWithoutProfileIsUnchanged(): void
    {
        self::assertSame(['zoom' => 3.0], new MapBuilder()->zoom(3)->locate(false)->attributes());
    }

    public function testProfileBuilderForwardsToTheMapBuilder(): void
    {
        $p = new MapsProfileBuilder();
        $p->style('positron')->cluster()->markerList()->height('60vh')->attr('max-zoom', 18)->attrs(['no-navigation' => true, 'locate' => false])
            ->picker(style: 'positron', zoom: 14)->picker(language: 'en');

        self::assertSame(['map-style' => 'positron', 'cluster' => true, 'marker-list' => true, 'height' => '60vh', 'max-zoom' => 18, 'no-navigation' => true], $p->toAttributes());
        self::assertSame(['style' => 'positron', 'zoom' => 14.0, 'language' => 'en'], $p->toPicker());
    }

    public function testProfileBuilderBlocksRender(): void
    {
        $this->expectException(\BadMethodCallException::class);
        new MapsProfileBuilder()->render();
    }

    public function testCleanAttributesDropsUnsafeNames(): void
    {
        $clean = Profile::cleanAttributes([
            'zoom' => 3, 'onclick' => 'x', 'style' => 'color:red', 'class' => 'x', 'id' => 'x', 'profile' => 'loop',
            'data-maps-profile' => 'x', 'Bad Name' => 1, 'aria-label' => 'Map', 'data-foo' => 'bar', 'locate' => false, 'x' => null,
            'markers' => [['lat' => 1, 'lng' => 2]], 'obj' => new \stdClass(),
        ]);

        self::assertSame(['zoom' => 3, 'aria-label' => 'Map', 'data-foo' => 'bar', 'markers' => [['lat' => 1, 'lng' => 2]]], $clean);
    }

    public function testNames(): void
    {
        self::assertTrue(Profile::isValidName('stores'));
        self::assertTrue(Profile::isValidName('maps.contact'));
        self::assertTrue(Profile::isValidName('a_b-2'));
        self::assertFalse(Profile::isValidName('Stores'));
        self::assertFalse(Profile::isValidName('-x'));
        self::assertFalse(Profile::isValidName('a.b.c'));
        self::assertFalse(Profile::isValidName(str_repeat('a', 61)));
    }

    public function testPickerOptionsFallBackToTheMap(): void
    {
        $profile = new Profile('p', attributes: ['map-style' => 'positron', 'theme' => 'dark', 'zoom' => 12], picker: ['zoom' => 16.0]);

        self::assertSame(['style' => 'positron', 'theme' => 'dark', 'zoom' => 16.0], $profile->pickerOptions());
        self::assertSame(['zoom' => 22.0, 'language' => 'de'], Profile::cleanPicker(['zoom' => 99, 'language' => 'de', 'style' => 'Bad!']));
    }

    public function testExpandHtml(): void
    {
        $profiles = ['stores' => new Profile('stores', attributes: ['map-style' => 'positron', 'zoom' => 12, 'locate' => true, 'markers' => [['lat' => 1.5, 'lng' => 2, 'popup' => '<b>"A"</b>']]])];
        $resolve = static fn (string $name): ?Profile => $profiles[$name] ?? null;

        $html = '<p>x</p><vectormap profile="stores" zoom="15" data-popup=\'a > b\'></vectormap><vector-map PROFILE=stores></vector-map><vectormap profile="nope"></vectormap><vectormap zoom="3"></vectormap>';
        $out = Profiles::expandHtml($html, $resolve);

        self::assertStringContainsString('<vectormap zoom="15" data-popup=\'a > b\' data-maps-profile="stores" map-style="positron" locate markers="[{&quot;lat&quot;:1.5,&quot;lng&quot;:2,&quot;popup&quot;:&quot;&lt;b&gt;\&quot;A\&quot;&lt;/b&gt;&quot;}]"></vectormap>', $out);
        self::assertStringContainsString('<vector-map data-maps-profile="stores" map-style="positron" zoom="12" locate', $out);
        self::assertStringContainsString('<vectormap profile="nope"></vectormap>', $out);
        self::assertStringContainsString('<vectormap zoom="3"></vectormap>', $out);
        self::assertStringNotContainsString(' profile="stores"', $out);
    }

    public function testParseAttributes(): void
    {
        self::assertSame(['a' => '1', 'b' => 'x y', 'c' => '', 'd' => '<&>'], Profiles::parseAttributes(' a=1 b="x y" c d=\'&lt;&amp;&gt;\''));
    }

    public function testFormRoundTrip(): void
    {
        $attributes = [
            'map-style' => 'positron', 'height' => '60vh', 'lat' => 51.43, 'lng' => 6.77, 'zoom' => 12.5, 'max-zoom' => 18,
            'locate' => true, 'interactive' => 'false', 'cluster' => true, 'markers' => [['lat' => 1, 'lng' => 2]],
            'dark-mode' => 'off', 'info-html' => '<b>x</b>', 'nearby' => 'amenity=cafe',
        ];
        $values = ProfileForm::values($attributes);
        $errors = [];
        $parsed = ProfileForm::parse($values['fields'], $values['extra'], $errors);

        self::assertSame([], $errors);
        ksort($attributes);
        ksort($parsed);
        self::assertSame($attributes, $parsed);
    }

    public function testFormReportsInvalidInput(): void
    {
        $errors = [];
        $parsed = ProfileForm::parse(['zoom' => 'abc', 'markers' => '[oops', 'dark-mode' => 'sometimes', 'height' => '10 parsecs', 'center' => '999,1', 'pitch' => '200'], '[1]', $errors);

        self::assertSame(['extra', 'height', 'center', 'zoom', 'dark-mode', 'markers'], $errors);
        self::assertSame(['pitch' => 85], $parsed); // clamped
    }
}
