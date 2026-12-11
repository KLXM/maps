<?php

namespace Klxm\Maps;

use BadMethodCallException;
use Klxm\Maps\Profile\Profile;

use function in_array;

/**
 * Builder handed to MapsProfile::configure(): every method of the MapBuilder (style, theme, zoom, cluster, locate,
 * fullscreen, buildings3d, satellite, mapApps, markers, geojson, route, attr …) sets attributes of the profile, plus
 * picker() for the defaults of the coordinate picker and attrs() for several attributes at once.
 *
 *     $p->style('positron')->theme('redaxo')->height('60vh')->cluster()->locate()
 *       ->attr('max-zoom', 18)
 *       ->picker(style: 'positron', zoom: 14);
 *
 * @mixin MapBuilder
 */
final class MapsProfileBuilder
{
    private const array BLOCKED = ['render', 'inner', 'profile', 'attributes', '__toString'];

    private readonly MapBuilder $map;

    /** @var array<string, string|float> */
    private array $picker = [];

    public function __construct()
    {
        $this->map = new MapBuilder();
    }

    /** Defaults of the coordinate picker (YForm field, core form field) using this profile */
    public function picker(?string $style = null, ?string $theme = null, int|float|null $zoom = null, ?string $language = null): self
    {
        $this->picker = Profile::cleanPicker(array_filter(
            ['style' => $style, 'theme' => $theme, 'zoom' => null === $zoom ? null : (float) $zoom, 'language' => $language],
            static fn (mixed $v): bool => null !== $v,
        ) + $this->picker);

        return $this;
    }

    /**
     * Several attributes of <vectormap> at once (name → value; true = bare attribute, null/false = remove).
     *
     * @param array<string, scalar|array<mixed>|null> $attributes
     */
    public function attrs(array $attributes): self
    {
        foreach ($attributes as $name => $value) {
            $this->map->attr((string) $name, false === $value ? null : $value);
        }

        return $this;
    }

    /** @param list<mixed> $arguments */
    public function __call(string $name, array $arguments): mixed
    {
        if (in_array($name, self::BLOCKED, true) || !method_exists($this->map, $name)) {
            throw new BadMethodCallException('MapsProfileBuilder::' . $name . '() does not exist.');
        }
        $result = $this->map->{$name}(...$arguments);

        return $result === $this->map ? $this : $result;
    }

    /** @return array<string, scalar|array<mixed>> */
    public function toAttributes(): array
    {
        return Profile::cleanAttributes($this->map->attributes());
    }

    /** @return array<string, string|float> */
    public function toPicker(): array
    {
        return $this->picker;
    }
}
