<?php

namespace Klxm\Maps\Module;

use Klxm\Maps\Form\Location;
use Klxm\Maps\Form\StyleChoices;
use Klxm\Maps\Form\ThemeChoices;
use Klxm\Maps\Maps;
use Klxm\Maps\Point;
use Klxm\Maps\Profile\ProfileChoices;
use Klxm\Maps\Source\SourceChoices;
use Override;
use Redaxo\Core\Content\AsModule;
use Redaxo\Core\Content\Module;
use Redaxo\Core\Form\Field\Checkbox;
use Redaxo\Core\Form\Field\Choice;
use Redaxo\Core\Form\Field\Number;
use Redaxo\Core\Form\Field\Text;
use Redaxo\Core\Form\Field\Textarea;
use Redaxo\Core\Translation\Translatable;

use function Redaxo\Core\View\escape;

/**
 * „Karte“: place (picker with address search), marker with popup, places from a source (records), zoom, style,
 * theme, height, route panel to the place, location button, full screen, „open in map app“.
 */
#[AsModule('maps_map', new Translatable('maps_module'))]
final class MapModule extends Module
{
    #[Location(new Translatable('maps_module_location'), note: new Translatable('maps_module_location_note'))]
    public ?Point $location = null;

    #[Choice(new Translatable('maps_module_source'), note: new Translatable('maps_module_source_note'), choices: new SourceChoices())]
    public string $source = '';

    #[Choice(new Translatable('maps_module_profile'), note: new Translatable('maps_module_profile_note'), choices: new ProfileChoices())]
    public string $profile = '';

    #[Text(new Translatable('maps_module_title'), note: new Translatable('maps_module_title_note'), maxLength: 160)]
    public string $title = '';

    #[Textarea(new Translatable('maps_module_popup'), note: new Translatable('maps_module_popup_note'), rows: 3, maxLength: 1000)]
    public string $popup = '';

    #[Number(new Translatable('maps_module_zoom'), min: 1, max: 20, step: 1)]
    public int $zoom = 14;

    #[Choice(new Translatable('maps_module_style'), choices: new StyleChoices())]
    public string $style = '';

    #[Choice(new Translatable('maps_module_theme'), choices: new ThemeChoices())]
    public string $theme = '';

    #[Number(new Translatable('maps_module_height'), note: new Translatable('maps_module_height_note'), min: 150, max: 1200, step: 10)]
    public int $height = 400;

    #[Checkbox(new Translatable('maps_module_route'), note: new Translatable('maps_module_route_note'))]
    public bool $route = false;

    #[Checkbox(new Translatable('maps_module_locate'))]
    public bool $locate = false;

    #[Checkbox(new Translatable('maps_module_fullscreen'))]
    public bool $fullscreen = true;

    #[Checkbox(new Translatable('maps_module_map_apps'))]
    public bool $mapApps = false;

    #[Override]
    public function output(): string
    {
        if (null === $this->location && '' === $this->source) {
            return '';
        }
        $map = Maps::map();
        if (null !== $this->location) {
            $map->center($this->location->lat, $this->location->lng);
        }
        if ('' !== $this->source) {
            // places of the source; without a place of its own the map fits to them
            $map->source($this->source);
        }
        if ('' === $this->profile) {
            $map->zoom($this->zoom)->height($this->height)->locate($this->locate)->fullscreen($this->fullscreen);
        } else {
            // with a profile: the profile decides; only changed values and switched-on options of the module win
            $map->profile($this->profile);
            if (14 !== $this->zoom) {
                $map->zoom($this->zoom);
            }
            if (400 !== $this->height) {
                $map->height($this->height);
            }
            if ($this->locate) {
                $map->locate();
            }
        }
        if ('' !== $this->style) {
            $map->style($this->style);
        }
        if ('' !== $this->theme) {
            $map->theme($this->theme);
        }
        $title = trim($this->title);
        $popup = '' !== $title ? '<strong>' . escape($title) . '</strong>' : '';
        if ('' !== trim($this->popup)) {
            $popup .= ('' !== $popup ? '<br>' : '') . nl2br(escape(trim($this->popup)), false);
        }
        if ('' !== $title) {
            $map->label($title);
        }
        if (null === $this->location) {
            return $map->render();
        }
        $map->marker($this->location->lat, $this->location->lng, '' !== $popup ? $popup : null);
        if ($this->route) {
            $map->route(to: $this->location->toValue(), panel: true, toLocked: true, toPopup: '' !== $popup ? $popup : null);
        }
        if ($this->mapApps) {
            $map->mapApps(target: $this->location->toValue());
        }

        // text alternative without WebGL/JS: coordinates with a link to OpenStreetMap
        $osm = 'https://www.openstreetmap.org/?mlat=' . $this->location->lat . '&mlon=' . $this->location->lng . '#map=' . $this->zoom . '/' . $this->location->lat . '/' . $this->location->lng;
        $map->inner('<a href="' . escape($osm) . '">' . escape('' !== $title ? $title : (string) $this->location) . '</a>');

        return $map->render();
    }
}
