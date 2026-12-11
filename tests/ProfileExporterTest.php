<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests;

use Klxm\Maps\AsMapsProfile;
use Klxm\Maps\Maps;
use Klxm\Maps\MapsProfile;
use Klxm\Maps\MapsProfileBuilder;
use Klxm\Maps\Profile\Profile;
use Klxm\Maps\Profile\ProfileExporter;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use ReflectionClass;

require_once __DIR__ . '/autoload.php';

/** The generated PHP class lints and gives the same profile again (round trip) */
final class ProfileExporterTest extends TestCase
{
    private static int $counter = 0;

    /** @return iterable<string, array{Profile}> */
    public static function profiles(): iterable
    {
        yield 'empty' => [new Profile('empty')];
        yield 'full' => [new Profile(
            'stores',
            "Filialen 'Nord' \\ Süd",
            'Viele Orte – mit $dollar und "Anführung"',
            [
                'map-style' => 'positron', 'theme' => 'redaxo', 'height' => '60vh', 'language' => 'de', 'aria-label' => 'Unsere Filialen',
                'cluster' => true, 'marker-list' => true, 'locate' => true, 'fullscreen' => true, '3d' => true, 'show-satellite' => true,
                'no-navigation' => true, 'interactive' => 'false', 'zoom' => 12.0, 'max-zoom' => 18, 'lat' => 51.4332, 'lng' => 6.7625,
                'cluster-radius' => 0.5, 'height-mobile' => '40vh', 'theme-colors' => ['land' => '#f4f1ea', 'accent' => '#c0392b'],
                'markers' => [['lat' => 51.43, 'lng' => 6.77, 'popup' => "<b>A</b>\nB", 'tags' => ['x', 'y']]],
                'route-mode' => 'walking', 'cluster-steps' => [10, 50, 100],
            ],
            ['style' => 'positron', 'zoom' => 14.0, 'language' => 'en'],
        )];
        yield 'built-in name' => [new Profile('maps.contact', 'Kontakt', attributes: ['height' => '420', 'zoom' => 15, 'map-apps' => true], picker: ['zoom' => 15.0])];
        yield 'flag as string' => [new Profile('2nd-map', attributes: ['cluster' => '100', 'map-style' => 'dark'])];
    }

    #[DataProvider('profiles')]
    public function testLintsAndRoundTrips(Profile $profile): void
    {
        $class = 'Generated' . ++self::$counter . ProfileExporter::className($profile->name);
        $code = ProfileExporter::toPhp($profile, 'Klxm\\Maps\\Tests\\Generated', $class);

        $file = tempnam(sys_get_temp_dir(), 'maps-profile-') . '.php';
        file_put_contents($file, $code);
        try {
            exec(escapeshellarg(PHP_BINARY) . ' -l ' . escapeshellarg($file) . ' 2>&1', $output, $status);
            self::assertSame(0, $status, implode("\n", $output) . "\n" . $code);

            require $file;
        } finally {
            unlink($file);
        }

        $fqcn = 'Klxm\\Maps\\Tests\\Generated\\' . $class;
        $reflection = new ReflectionClass($fqcn);
        self::assertTrue($reflection->isFinal());
        self::assertTrue($reflection->implementsInterface(MapsProfile::class));
        $attribute = $reflection->getAttributes(AsMapsProfile::class)[0]->newInstance();
        self::assertSame($profile->name, $attribute->name);
        self::assertSame($profile->label, $attribute->label);
        self::assertSame($profile->description, $attribute->description);

        $builder = new MapsProfileBuilder();
        new $fqcn()->configure($builder);

        // same attributes, same rendered values, same order
        self::assertSame(array_keys($profile->attributes), array_keys($builder->toAttributes()));
        self::assertSame(self::rendered($profile->attributes), self::rendered($builder->toAttributes()));
        self::assertSame($profile->attributes, $builder->toAttributes());
        self::assertSame($profile->picker, $builder->toPicker());
    }

    public function testUsesTheFluentMethods(): void
    {
        $code = ProfileExporter::toPhp(new Profile('stores', attributes: ['map-style' => 'positron', 'cluster' => true, '3d' => true, 'zoom' => 12]));

        self::assertStringContainsString("namespace Project\\Maps;", $code);
        self::assertStringContainsString("#[AsMapsProfile('stores')]", $code);
        self::assertStringContainsString('final class StoresMap implements MapsProfile', $code);
        self::assertStringContainsString("->style('positron')\n            ->cluster()\n            ->buildings3d()\n            ->attr('zoom', 12);", $code);
    }

    public function testClassNames(): void
    {
        self::assertSame('StoresMap', ProfileExporter::className('stores'));
        self::assertSame('ContactMap', ProfileExporter::className('maps.contact'));
        self::assertSame('StoreFinderMap', ProfileExporter::className('store-finder'));
        self::assertSame('Profile2ndMap', ProfileExporter::className('2nd'));
        self::assertFalse(ProfileExporter::isValidNamespace('Project\\'));
        self::assertTrue(ProfileExporter::isValidNamespace('Project\\Maps'));
    }

    /**
     * @param array<string, mixed> $attributes
     * @return array<string, string>
     */
    private static function rendered(array $attributes): array
    {
        return array_map(static fn (mixed $v): string => Maps::attributeValue($v), $attributes);
    }
}
