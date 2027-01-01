<?php

namespace Klxm\Maps;

use InvalidArgumentException;
use Klxm\Maps\Profile\Profile;
use Klxm\Maps\Profile\Profiles;
use Stringable;

use function in_array;

/**
 * Fluent builder for a `<vectormap>` element – every method sets attributes, render() returns the escaped element.
 *
 *     echo Maps::map()
 *         ->center(51.43, 6.77)->zoom(13)
 *         ->marker(51.43, 6.77, '<strong>Hier</strong>')
 *         ->style('positron')->theme('dark')
 *         ->route(to: 'Duisburg Hbf', panel: true)
 *         ->render();
 */
final class MapBuilder implements Stringable
{
    /** @var array<string, scalar|array<mixed>|null> */
    private array $attributes = [];

    /** @var list<array<string, mixed>> */
    private array $markers = [];

    private string $inner = '';

    private ?Profile $profile = null;

    /** @var array<string, true> attributes switched off explicitly (win over the profile) */
    private array $cleared = [];

    /**
     * Start from a map profile (#[AsMapsProfile], backend page "Profile", built-in maps.*): its attributes come
     * first, every other call of the builder wins – also when called before profile(); a method sets its whole group
     * (route(), geojson(), mapApps() … drop the profile's values of the arguments left out). Unknown names are ignored.
     */
    public function profile(string|Profile $profile): self
    {
        $this->profile = $profile instanceof Profile ? $profile : ('' === $profile ? null : Profiles::get($profile));

        return $this;
    }

    public function center(float $lat, float $lng): self
    {
        $point = new Point($lat, $lng);
        $this->attributes['lat'] = $point->lat;
        $this->attributes['lng'] = $point->lng;

        return $this;
    }

    /** Centre from "lat,lng", an array or a Point (ignored when invalid) */
    public function at(mixed $location): self
    {
        $point = Geo::parse($location);

        return null === $point ? $this : $this->center($point->lat, $point->lng);
    }

    public function zoom(float $zoom): self
    {
        return $this->set('zoom', max(0.0, min(22.0, $zoom)));
    }

    /** Map style (liberty, positron, dark, versatiles-…, basemap-de…, satellite) or a theme name / style URL */
    public function style(string $style): self
    {
        return $this->set('map-style', '' === $style ? null : $style);
    }

    public function theme(string $theme): self
    {
        return $this->set('theme', '' === $theme ? null : $theme);
    }

    /** Height: number → px, otherwise CSS ("60vh") */
    /**
     * Theme colours inline, without a saved theme (keys of the theme format: land, water, green, farmland, road_major,
     * road_minor, road_casing, rail, building, outline, boundary, label, label_halo, road_label, route_line, accent);
     * missing keys are derived (Theme::derive()). $dark applies when the page is in dark mode.
     *
     * @param array<string, string> $light
     * @param array<string, string>|null $dark
     */
    public function themeColors(array $light, ?array $dark = null): self
    {
        return $this->set('theme-colors', [] === $light ? null : $light)->set('theme-colors-dark', null === $dark || [] === $dark ? null : $dark);
    }

    /** Accessible list of all markers next to/below the map, in sync with it */
    public function markerList(bool $on = true): self
    {
        return $this->flag('marker-list', $on);
    }

    /** Category toggles above the marker list (shares the state with the legend) */
    public function markerFilter(bool $on = true): self
    {
        return $this->flag('marker-filter', $on);
    }

    /** Text search that filters markers, clusters and the marker list; optional own placeholder */
    public function markerSearch(bool $on = true, ?string $placeholder = null): self
    {
        return $this->flag('marker-search', $on)->set('marker-search-placeholder', $on ? $placeholder : null);
    }

    /** Button "near me": browser geolocation, marker list sorted by distance */
    public function markerNear(bool $on = true): self
    {
        return $this->flag('marker-near', $on);
    }

    /** Text alternative of the places: sr (default, for screen readers), visible or off */
    public function textAlternative(string $mode = 'sr'): self
    {
        if (!in_array($mode, ['sr', 'visible', 'off'], true)) {
            throw new InvalidArgumentException('Unknown text alternative "' . $mode . '", expected sr, visible or off.');
        }

        return $this->set('text-alternative', $mode);
    }

    /** Button "save map as image" (PNG with attribution) */
    public function export(bool $on = true, ?string $filename = null): self
    {
        return $this->set('export', $on ? 'png' : null)->set('export-filename', $on ? $filename : null);
    }

    /** Accessible name of the map region */
    public function label(string $label): self
    {
        return $this->set('aria-label', '' === $label ? null : $label);
    }

    public function height(int|string $height): self
    {
        return $this->set('height', (string) $height);
    }

    public function pitch(float $pitch): self
    {
        return $this->set('pitch', $pitch);
    }

    public function bearing(float $bearing): self
    {
        return $this->set('bearing', $bearing);
    }

    public function language(string $language): self
    {
        return $this->set('language', $language);
    }

    /** Marker with popup (HTML), colour, icon URL or HTML pin */
    public function marker(float $lat, float $lng, ?string $popup = null, ?string $color = null, ?string $icon = null, ?string $html = null): self
    {
        $point = new Point($lat, $lng);
        $this->markers[] = array_filter(
            ['lat' => $point->lat, 'lng' => $point->lng, 'popup' => $popup, 'color' => $color, 'icon' => $icon, 'html' => $html],
            static fn (mixed $v): bool => null !== $v && '' !== $v,
        );

        return $this;
    }

    /**
     * Several markers at once: list of ['lat' => …, 'lng' => …, 'popup' => …].
     *
     * @param iterable<array<string, mixed>> $markers
     */
    public function markers(iterable $markers): self
    {
        foreach ($markers as $m) {
            $point = Geo::parse($m);
            if (null !== $point) {
                $this->markers[] = ['lat' => $point->lat, 'lng' => $point->lng] + array_diff_key($m, ['lat' => 1, 'lng' => 1, 'lon' => 1]);
            }
        }

        return $this;
    }

    public function cluster(bool $on = true): self
    {
        return $this->flag('cluster', $on);
    }

    /** Fit the view to all markers (default with several markers); false keeps centre and zoom */
    public function fitBounds(bool $on = true): self
    {
        return $this->set('fit-bounds', $on ? null : 'false');
    }

    /**
     * Route: start and destination as "lat,lng" or address, mode driving|walking|cycling, optionally the
     * interactive panel (destination locked, without turn-by-turn steps).
     */
    public function route(?string $from = null, ?string $to = null, string $mode = 'driving', bool $panel = false, bool $toLocked = false, bool $steps = true, ?string $toPopup = null): self
    {
        if (!in_array($mode, ['driving', 'walking', 'cycling'], true)) {
            throw new InvalidArgumentException('Unknown route mode "' . $mode . '", expected driving, walking or cycling.');
        }
        $this->set('route-from', $from)->set('route-to', $to)->set('route-mode', 'driving' === $mode ? null : $mode)->set('route-to-popup', $toPopup);
        $this->flag('route-panel', $panel)->flag('route-to-locked', $toLocked)->flag('route-no-steps', !$steps);

        return $this;
    }

    /** Button "open in map app" (google, apple, osm, waze; empty = all) */
    public function mapApps(array $apps = [], ?string $target = null, ?string $label = null): self
    {
        return $this->set('map-apps', [] === $apps ? true : implode(',', $apps))->set('map-apps-target', $target)->set('map-apps-label', $label);
    }

    public function locate(bool $on = true): self
    {
        return $this->flag('locate', $on);
    }

    public function fullscreen(bool $on = true): self
    {
        return $this->flag('fullscreen', $on);
    }

    /**
     * Scroll protection (default on, site default in the settings): the page scrolls over the map, Ctrl/⌘ + mouse
     * wheel zooms, two fingers move the map on touch screens. Off in fullscreen.
     */
    public function scrollProtection(bool $on = true): self
    {
        return $this->set('scroll-protection', $on ? 'on' : 'off');
    }

    public function buildings3d(bool $on = true): self
    {
        return $this->flag('3d', $on);
    }

    /** Button to switch to the satellite image */
    public function satellite(bool $on = true): self
    {
        return $this->flag('show-satellite', $on);
    }

    public function interactive(bool $on = true): self
    {
        return $this->set('interactive', $on ? null : 'false');
    }

    /** GeoJSON: URL or data (array → JSON), colour, opacity of areas, property for popups */
    public function geojson(string|array $data, ?string $color = null, ?float $opacity = null, ?string $popup = null): self
    {
        return $this->set('geojson', $data)->set('geojson-color', $color)->set('geojson-opacity', $opacity)->set('geojson-popup', $popup);
    }

    /**
     * A shape of the picker (GeoJSON text or array, see Shape): polygon, line or circle as area, a point as marker.
     * Several calls add several shapes (geojson-sources).
     */
    public function shape(string|array|null $shape, ?string $color = null, ?float $opacity = null): self
    {
        $feature = Shape::parse($shape);
        if (null === $feature) {
            return $this;
        }
        $sources = is_array($this->attributes['geojson-sources'] ?? null) ? $this->attributes['geojson-sources'] : [];
        $sources[] = array_filter(['data' => $feature, 'color' => $color, 'opacity' => $opacity], static fn ($v): bool => null !== $v);

        return $this->set('geojson-sources', $sources);
    }

    /** Region group of the backend page "Regionen" (GeoJSON from the endpoint maps_regions) */
    public function regions(string $key): self
    {
        return $this->set('geojson', Maps::endpoint('maps_regions', ['action' => 'geojson', 'key' => RegionGroupManager::sanitizeKey($key)]));
    }

    /**
     * Places from records: one or more sources (#[AsMapsSource], backend page "Datenquellen"). Rendered as GeoJSON of
     * the endpoint maps_source with the property mapping of the sources (title, popup, link, category).
     */
    public function source(string ...$names): self
    {
        $names = array_values(array_filter(array_map(trim(...), $names), static fn (string $n): bool => '' !== $n));

        return $this->set('source', [] === $names ? null : implode(',', $names));
    }

    /** Points of interest from OpenStreetMap (Overpass filter like "amenity=charging_station") */
    public function nearby(string $filter, int $radius = 1000, ?string $label = null, bool $locate = false): self
    {
        return $this->set('nearby', $filter)->set('nearby-radius', $radius)->set('nearby-label', $label)->flag('nearby-locate', $locate);
    }

    /** Info box inside the map (HTML) */
    public function info(string $html, string $position = 'top-left', bool $closable = false): self
    {
        return $this->set('info-html', $html)->set('info-position', $position)->flag('info-closable', $closable);
    }

    /** Any further attribute of <vectormap> (see README) */
    public function attr(string $name, string|int|float|bool|array|null $value = true): self
    {
        return $this->set($name, $value);
    }

    /** HTML inside the element (e.g. <template> for info windows) */
    public function inner(string $html): self
    {
        $this->inner = $html;

        return $this;
    }

    /** @return array<string, scalar|array<mixed>|null> */
    public function attributes(): array
    {
        $attributes = $this->attributes;
        if ([] !== $this->markers) {
            $attributes['markers'] = $this->markers;
        }
        if (null !== $this->profile) {
            // switched off in the builder (null) removes the attribute of the profile
            $merged = $this->profile->apply($attributes + array_fill_keys(array_keys($this->cleared), null));
            $attributes = array_filter($merged, static fn (mixed $v): bool => null !== $v);
        }

        return $attributes;
    }

    public function render(): string
    {
        return Maps::tag($this->attributes(), $this->inner);
    }

    public function __toString(): string
    {
        return $this->render();
    }

    private function set(string $name, string|int|float|bool|array|null $value): self
    {
        if (null === $value) {
            unset($this->attributes[$name]);
            $this->cleared[$name] = true;
        } else {
            $this->attributes[$name] = $value;
            unset($this->cleared[$name]);
        }

        return $this;
    }

    private function flag(string $name, bool $on): self
    {
        return $this->set($name, $on ? true : null);
    }
}
