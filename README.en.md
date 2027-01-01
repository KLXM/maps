# Maps – Vector maps for REDAXO 6

Interactive maps with [MapLibre GL](https://maplibre.org/): no API key, no cookies, all requests go through your
own server (proxy). Free map styles, themes in your website's colours, markers with custom icons,
clustering of many places, GeoJSON, regions, routes, nearby search and a coordinate picker.
Successor to [vector_maps](https://github.com/FriendsOfREDAXO/vector_maps) for REDAXO 5.

**Compatible with fluid:** The "Map" element of fluid plus uses Maps. Maps also works without fluid: as a module,
as an HTML tag, from PHP or on static pages.

| Light | Dark |
|---|---|
| ![Map in the colours of the website, light](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/fluid-map-light.png) | ![The same map in dark mode](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/fluid-map-dark.png) |

*The "Map" element of fluid plus with the theme "Matching the website" – light and dark.*

```bash
composer require klxm/maps
```

PHP 8.5, REDAXO 6. YForm 6 is optional (the "Place" field).

[Deutsche Fassung](README.md)

## In 1 minute

**Module:** In the backend under *Modules* there is a "Map" module – choose a place in the picker, title, popup, zoom, style, theme, route.

**HTML** (article, template, module, editor):

```html
<vectormap lat="51.43" lng="6.77" zoom="13"></vectormap>
```

**PHP:**

```php
use Klxm\Maps\Maps;

echo Maps::map()
    ->center(51.43, 6.77)
    ->zoom(14)
    ->marker(51.43, 6.77, '<strong>KLXM</strong><br>Duisburg')
    ->route(to: '51.43,6.77', panel: true)
    ->theme('redaxo');
```

**YForm** (table with coordinates):

```php
use Klxm\Maps\YForm\Location;

yield Location::new('position')->label('Place');        // stores "51.430000,6.770000"
```

The scripts are only loaded on pages that contain a map or a picker (setting
"Load frontend automatically").

## Contents

- [Features](#features)
- [Embedding](#embedding)
- [Attributes](#attributes)
- [Markers, icons, many places](#markers-icons-many-places)
- [External GeoJSON](#external-geojson)
- [Places from records (data sources)](#places-from-records-data-sources)
- [Theme from website colours](#theme-from-website-colours)
- [Dark mode and accessibility](#dark-mode-and-accessibility)
- [Profiles](#profiles)
- [PHP API](#php-api)
- [Form field, module, YForm](#form-field-module-yform)
- [Drawing shapes (areas, lines, circles)](#drawing-shapes-areas-lines-circles)
- [Offline maps (own tiles with PMTiles)](#offline-maps-own-tiles-with-pmtiles)
- [JavaScript API](#javascript-api)
- [Maps as SVG (without JavaScript)](#maps-as-svg-without-javascript)
- [Geo functions without a map](#geo-functions-without-a-map)
- [Without REDAXO / static pages](#without-redaxo--static-pages)
- [Proxy, privacy, CSP](#proxy-privacy-csp)
- [Settings](#settings)
- [Backend pages](#backend-pages)
- [Migrating from vector_maps](#migrating-from-vector_maps)
- [Development](#development)

## Features

- Map styles from OpenFreeMap, VersaTiles, basemap.de and satellite imagery – no key, no registration.
- Themes: bundled ones (`dark`, `warm`, `mono`, `redaxo` …), your own from the theme editor, or directly from two or
  three colours of the website (`theme-colors`).
- Markers with popup, custom shapes, colours and icons; categories with legend and filter.
- Many places: clustering from 50 markers, places at the same address are fanned out, accessible list of places.
- GeoJSON from a file, the media pool or an external source – with property mapping, filter and refresh.
- Regions (groups of areas with colours) from the backend.
- Maps as SVG from the server: street map and regions without JavaScript – for PDFs, e-mails and preview images.
- Routes (car, bike, on foot) with panel and turn-by-turn directions, "Open in map app".
- Nearby search (Overpass), location, fullscreen, 3D buildings, satellite, info box.
- Coordinate picker as a dialog for any input field, in the backend and on the website.
- Profiles: map presets as a PHP class or assembled in the backend.
- Dark mode, keyboard operation and screen reader texts, tested with axe-core (WCAG 2.2 AA).
- CSP-friendly: no inline script, configuration via `data-*` attributes.

## Embedding

Automatic (default): The output filter detects `<vectormap>`, `<vector-map>` and `data-vector-picker` and appends
CSS and JS to the page. Manual (setting off):

```php
<?= \Klxm\Maps\Maps::assets() ?>   <!-- in the <head> -->
```

`Maps::tag()` and the builder register their own requirements; the output filter then does not add the files a second
time even when automatic loading is switched off.

## Attributes

All attributes apply to `<vectormap>` and `<vector-map>`. Values containing JSON go in single quotes.

### Map

| Attribute | Default | Description |
|---|---|---|
| `lat`, `lng` | – | Map centre |
| `center` | – | Map centre as `lat,lng` |
| `zoom` | `6` | Zoom level (0–22) |
| `min-zoom`, `max-zoom` | `0`, `22` | Zoom limits |
| `height` | `400` | Height (number = px, or a CSS value such as `60vh`) |
| `pitch`, `bearing` | `0` | Tilt and rotation in degrees |
| `map-style` | setting | `liberty`, `bright`, `positron`, `dark`, `fiord`, `versatiles-colorful`, `versatiles-gray`, `versatiles-colorful-dark`, `versatiles-gray-dark`, `basemap-de`, `basemap-de-gray`, `basemap-de-relief`, `satellite` |
| `theme` | setting | Theme name (bundled or from the theme editor) |
| `theme-colors`, `theme-colors-dark` | – | Theme directly from colours, see [below](#theme-from-website-colours) |
| `theme-transition` | `350` | Fade-in after a theme change in ms |
| `dark-mode` | `auto` | `auto` (follows the page), `on`, `off` |
| `language` | page | Language of the map labels |
| `aria-label` | "Map" | Accessible name of the map |
| `profile` | – | Profile, see [Profiles](#profiles) |
| `fit-bounds` | automatic | Fit the view to the markers; `fit-bounds="false"` switches it off |
| `fly-to` | – | Animated fly to `lat,lng` after loading |
| `interactive` | `true` | `interactive="false"` = static map |
| `3d` | – | 3D buildings |

### Controls

| Attribute | Description |
|---|---|
| `locate` | "My location" button |
| `fullscreen` | Fullscreen (whole element, with panel and info box) |
| `scroll-protection` | Scroll protection, on by default (setting *Scroll protection*): the page scrolls past the map, Ctrl or ⌘ + mouse wheel zooms, on touch screens two fingers move the map; a hint shows how. Off in fullscreen. `off` switches it off per map, `on` on against the setting |
| `show-satellite` | Satellite imagery toggle |
| `no-navigation`, `no-attribution` | Hide the zoom buttons or the attribution line |
| `controls-position` | Corner of the navigation: `top-left`, `top-right`, `bottom-left`, `bottom-right` |
| `controls-cluster` | `left`/`right`: navigation, location and satellite together in one corner |
| `controls-style` | `soft`, `rail`, `minimal`, `bold` |
| `fullscreen-position`, `buttons-position`, `locate-position`, `satellite-position` | Corners of individual buttons |
| `buttons-offset`, `buttons-gap` | Distance from the edge or between the buttons (px) |
| `popup-focus-mode` | Focus after closing a popup: `restore`, `canvas`, `none` |
| `info-html`, `info-position`, `info-offset`, `info-class`, `info-visible`, `info-closable` | Info box in the map |

### Markers

| Attribute | Description |
|---|---|
| `markers` | JSON list, fields see [Markers](#markers-icons-many-places) |
| `categories` | Rules per category (colour, icon, shape, label) |
| `legend` | Legend with show/hide per category; `legend="static"` without toggles |
| `legend-position` | `below` (default) or a corner of the map |
| `cluster` | absent = clustering from 50 markers; empty = always; `off` = never; number = from that many markers |
| `marker-list` | Accessible list of all places below the map |
| `marker-filter` | Toggle per category (symbol, name, count) above the list; same state as the legend toggles |
| `marker-search` | Search field: filters markers, clusters and list by title, address, category and popup text (all words, case and accents ignored); `marker-search-placeholder` for an own placeholder |
| `marker-near` | "Near me" button: location from the browser (no request to a server), sorts the list by distance, shows the distances and the nearest places |
| `text-alternative` | Text version of the places after the map (title, category, address or coordinates, link): `sr` (default, screen readers only), `visible`, `off`; off without a value when `marker-list` is set |
| `export` | "Save map as image" button: PNG with attribution; `export-position` (corner), `export-filename` (file name without extension) |

### Route

| Attribute | Description |
|---|---|
| `route-from`, `route-to` | Start and destination: `lat,lng` or address |
| `route-mode` | `driving` (default), `walking`, `cycling` |
| `route-panel` | "From/To" panel on the map |
| `route-to-locked` | Destination fixed in the panel |
| `route-to-popup` | Popup HTML at the destination |
| `route-no-steps` | without turn-by-turn directions |
| `route-panel-position`, `route-panel-offset`, `route-panel-style` (`glass`, `contrast`, `brand`), `route-panel-layout` (`overlay`, `side-right`, `side-left`), `route-panel-width` | Design of the panel |
| `map-apps` | "Open in map app" button (`google,apple,osm,waze`, empty = all) |
| `map-apps-target`, `map-apps-label`, `map-apps-position` | Target, label, corner |

### Data

| Attribute | Description |
|---|---|
| `geojson` | URL or JSON, see [External GeoJSON](#external-geojson) |
| `geojson-color`, `geojson-opacity`, `geojson-popup` | Colour, opacity, property used for the popup |
| `geojson-map`, `geojson-filter`, `geojson-refresh`, `geojson-sources` | Mapping, filter, refresh, multiple sources |
| `source` | Data source(s), comma separated – see [Places from records](#places-from-records-data-sources) |
| `nearby` | Overpass filter `key=value`, several separated by `\|` |
| `nearby-radius`, `nearby-label`, `nearby-locate` | Radius in m, fallback name, location as centre |

Regions from the backend: `Maps::map()->regions('my-group')` or `geojson` with the URL shown by the
*Regions* page.

## Markers, icons, many places

![Custom pin icons, colours and legend](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/pins-legend.png)

![Three places at the same address in one popup](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/stacked-popup.png)


```html
<vectormap cluster legend marker-list
    categories='{"shop":{"label":"Shops","color":"#c0392b","icon":"shop"},
                 "food":{"label":"Food","color":"#2b7095","icon":"food","shape":"circle"}}'
    markers='[{"lat":51.43,"lng":6.77,"title":"Shop","category":"shop","url":"/shop"},
              {"lat":51.44,"lng":6.78,"title":"Café","category":"food","popup":"<b>Café</b><br>until 6 pm"}]'>
</vectormap>
```

Fields of a marker:

| Field | Description |
|---|---|
| `lat`, `lng` | Position (required) |
| `title` | Plain text: accessible name, entry in the list, heading in the popup |
| `popup` | Popup HTML (otherwise title, address, link) |
| `url`, `address`, `id` | Link, address line, custom identifier |
| `category` | Key from `categories` |
| `shape` | `pin` (default), `drop`, `circle`, `square`, `diamond`, `none` (icon only) |
| `icon` | Name of a bundled icon, an image URL (SVG/PNG, e.g. `/media/logo.svg`; `currentColor` is tinted) or 1–2 characters |
| `color`, `stroke`, `icon_color` | Fill, outline, icon colour; empty = accent colour of the theme, light/dark as appropriate |
| `size` | Height in px (12–96) |
| `anchor` | Anchor point for `shape="none"` and HTML pins |
| `html` | Custom pin made of HTML (not clustered) |

Bundled icons are in `assets/icons/pins/` (list: `VectorMaps.pinIcons`).

**Many places:** From 50 markers, nearby places are clustered into a number; a click zooms in. Places at the same
address cannot be separated by zooming – they appear as a stack and fan out on click (Esc closes),
the popup shows all of them. With `marker-list`, a list of all places appears below the map; it can be operated by
keyboard and screen reader and controls the map. `marker-search` (search field), `marker-filter` (toggle per category)
and `marker-near` (sort by distance) go with it – they act on map, clusters and list at once:

```html
<vectormap cluster marker-list marker-search marker-filter marker-near export="png" categories='{…}' markers='[…]'>
</vectormap>
```

Tested with more than 1000 points (markers are drawn as a map layer,
not as individual HTML elements).

## External GeoJSON

```html
<vectormap geojson="/media/stores.geojson" cluster legend marker-list
    geojson-map='{"title":"name","popup":"<strong>{name}</strong><br>{street}, {city}","url":"website","category":"type"}'
    geojson-filter='{"type":["shop","cafe"],"!closed":true}'
    geojson-refresh="300"
    categories='{"shop":{"label":"Shops","icon":"shop"},"cafe":{"label":"Cafés","icon":"cafe","color":"#8e5b2b"}}'>
</vectormap>
```

- The same server (`/media/…`, relative paths) is loaded directly, external servers via the proxy (allow list).
- `geojson-map`: property per field (`"name"`, also `"address.city"`) or a template with `{name}`. Placeholders are
  escaped; `{{name}}` inserts HTML unfiltered (popup only). **Caution:** `{{…}}` and
  `geojson-popup` take HTML from the source unchecked – use them only with your own, trusted data, never with foreign sources.
- `geojson-filter`: all keys must match; list = any one of them; `"!prop"` = not.
- `geojson-refresh`: seconds (at least 5), pauses while the tab is hidden and while a popup is open.
- Points become markers (clustering, legend, list); areas and lines remain map layers.
- Multiple sources: `geojson-sources='[{"url":"…","map":{…},"filter":{…},"marker":{"category":"shop"}},{"data":{…}}]'`.

## Places from records (data sources)

Markers straight from a table, e.g. stores, events or members from YForm. A **data source** defines which table is
read and which fields are title, text, image, link and category. The map loads the places as GeoJSON from the own
server (`index.php?rex-api-call=maps_source&name=…`, ETag/304).

```html
<vectormap source="stores" cluster legend marker-list
    categories='{"shop":{"label":"Shops","icon":"shop"},"cafe":{"label":"Cafés","icon":"cafe"}}'></vectormap>
```

```php
echo Maps::map()->source('stores')->cluster()->markerList()->render();
echo Maps::tag(['source' => 'stores,events', 'cluster' => true]);   // several sources
// in a profile: $p->source('stores')->cluster()->legend();
```

Selectable in the module "Map" under *Places from data source*; without a place of its own the map fits to the places.

**Data source in code** (wins over the backend, any table except the user/configuration tables of the core):

```php
use Klxm\Maps\AsMapsSource;
use Klxm\Maps\MapsSource;
use Klxm\Maps\MapsSourceBuilder;

#[AsMapsSource('stores', label: 'Stores')]
final class StoreSource implements MapsSource
{
    public function configure(MapsSourceBuilder $s): void
    {
        $s->table('rex_store')
            ->location('position')                // field "lat,lng" (YForm field of Maps) – or ->latLng('lat', 'lng')
            ->title('name')
            ->description('teaser')               // plain text, at most 300 characters
            ->image('image', 'rex_media_small')   // media field (first file) + media manager type
            ->linkPattern('/stores/{id}/')        // or ->link('website') / ->linkArticle('article_id')
            ->category('type')                    // key of categories (colours, icons, legend)
            ->online('status')                    // only status = 1; in general ->where('stock', '>', 0)
            ->orderBy('name')->limit(2000);       // at most 5000
    }
}
```

**Data source in the backend:** page *Data sources* (admins only) – choose a YForm table, "Load fields", map the
fields, optionally "Online only" (field + value). Without YForm there are no tables to choose; sources from code always
work.

**Security:** the request names only the source – never a table or a field. Only the mapped fields are output, all
escaped as text (the server builds the popup from escaped parts). Links only `http(s)` or paths of the own site.
Tables of the core holding credentials (`rex_user*`, `rex_config` …) are blocked.

## Theme from website colours

![Theme "Dark" and map style "Positron" side by side](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/fluid-themes.png)


Two or three colours are enough, the rest is derived (including a dark version):

```html
<vectormap lat="51.43" lng="6.77" theme-colors='{"land":"#f4f1ea","water":"#a9cbe0","accent":"#c0392b"}'></vectormap>
```

```php
echo Maps::map()->center(51.43, 6.77)->themeColors(['land' => '#f4f1ea', 'accent' => '#c0392b']);
$colors = \Klxm\Maps\Theme::derive(['land' => '#f4f1ea', 'accent' => '#c0392b']);   // all keys
$dark   = \Klxm\Maps\Theme::darkVariant($colors);
```

Keys: `land`, `water`, `green`, `farmland`, `road_major`, `road_minor`, `road_casing`, `rail`, `building`,
`outline`, `label`, `label_halo`, `road_label`, `route_line`, `boundary`, `accent`. In saved themes there are also
`halo_width` and `customize_outlines`.

Custom themes are created in the backend under *Maps → Themes*: colours in groups, templates, contrast check,
dark counterpart, undo, export/import (including files from vector_maps for REDAXO 5).

## Dark mode and accessibility

- `dark-mode="auto"` (default) follows the page: `body.rex-theme-dark` in the backend, `data-theme`/`data-bs-theme`,
  class `dark` on `<html>`, `color-scheme`, otherwise `prefers-color-scheme`. The map then uses `theme-colors-dark`,
  the dark counterpart of the theme or a derived dark version. Built-in light themes keep their accent colour in
  dark mode. In dark versions roads are clearly lighter than land and buildings (major roads lighter than minor
  ones), road number shields keep their dark text.
- Every map is a named region (`aria-label`), zoom by keyboard, popups as a dialog with a name and focus return,
  status of route and nearby search as a live region, list of places as an alternative to the map.
- Places by keyboard: Tab reaches the places, arrow keys (and Home/End) move between them, Enter opens the popup
  (focus inside), Esc closes it and returns the focus to the place. Popups opened by mouse are announced in a live
  region, as are search and filter results.
- Text alternative: maps with markers automatically get a list of the places for screen readers with title and
  address or coordinates (`text-alternative="visible"` shows it, `off` switches it off).
- Printing: the map is printed as an image, buttons and search fields are left out, attribution and list stay.
- Tested with axe-core (WCAG 2.0–2.2 A/AA) in light and dark mode: website maps, picker and all
  backend pages without violations.

## Profiles

A profile bundles presets (style, theme, controls, categories, GeoJSON, picker …) under one name:

```php
namespace App\Maps;

use Klxm\Maps\AsMapsProfile;
use Klxm\Maps\MapsProfile;
use Klxm\Maps\MapsProfileBuilder;

#[AsMapsProfile('stores', label: 'Stores')]
final class StoresMap implements MapsProfile
{
    public function configure(MapsProfileBuilder $p): void
    {
        $p->style('positron')->height('60vh')->cluster()->markerList()->locate()
          ->attr('categories', ['shop' => ['label' => 'Shops', 'icon' => 'shop']])
          ->picker(style: 'positron', zoom: 15);
    }
}
```

Usage:

```html
<vectormap profile="stores" markers='[…]'></vectormap>
```

```php
Maps::map()->profile('stores')->markers($places);
#[Location('Place', profile: 'stores')]   // form field
Location::new('position')->profile('stores');   // YForm
```

The "Map" module has a profile selection.

- The `MapsProfileBuilder` knows all methods of the builder (`Maps::map()`), plus `picker()` and `attrs()`.
- Precedence: **class in code > profile from the backend > bundled profile** (`maps.contact`, `maps.stores`,
  `maps.quiet`). Attributes on the element or calls on the builder always win over the profile.
- Backend *Maps → Profiles* (admins only): assemble profiles with a live preview, save them, and **export as a PHP
  class** (copy or download). Profiles from code are read-only there.
- On the website, the output filter resolves `profile="…"` on the server; maps created by JavaScript fetch the
  profile once via the `maps_profile` endpoint.

## PHP API

```php
use Klxm\Maps\Maps;

Maps::tag(array $attributes, string $inner = ''): string          // <vectormap …> with escaped attributes
Maps::map(): MapBuilder                                            // Builder, see below
Maps::styles(): array<string,string>                               // Map styles: key → name
Maps::themes(): array<string,string>                               // Themes: key → name
Maps::geocode(string $query, string $language = 'de'): list<array{label: string, lat: float, lng: float}>
Maps::pickerAttributes(array $options = []): array<string,string>  // Attributes for an input field with picker
Maps::assets(): string                                             // <link>/<script> for the <head>
```

`pickerAttributes()` understands `style`, `theme`, `themes` (bool or list), `zoom`, `language`, `button` (false =
no button, picker via JS) and `profile`:

```php
<input name="place" <?= \Redaxo\Core\View\attributes(Maps::pickerAttributes(['style' => 'positron', 'zoom' => 15])) ?>>
```

Builder (`Maps::map()`, every method returns the builder, `render()` or `echo` outputs HTML):

```php
->center(float $lat, float $lng)   ->at(mixed $place)   ->zoom(float)   ->height(int|string)
->style(string)   ->theme(string)   ->themeColors(array $light, ?array $dark = null)   ->language(string)
->pitch(float)   ->bearing(float)   ->label(string)   ->profile(string|Profile)
->marker(float $lat, float $lng, ?string $popup = null, ?string $color = null, ?string $icon = null, ?string $html = null)
->markers(iterable)   ->cluster(bool = true)   ->markerList(bool = true)   ->fitBounds(bool = true)
->route(?string $from = null, ?string $to = null, string $mode = 'driving', bool $panel = false,
        bool $toLocked = false, bool $steps = true, ?string $toPopup = null)
->mapApps(array $apps = [], ?string $target = null, ?string $label = null)
->locate()   ->fullscreen()   ->scrollProtection(bool)   ->buildings3d()   ->satellite()   ->interactive(bool)
->geojson(string|array $data, ?string $color = null, ?float $opacity = null, ?string $popup = null)
->regions(string $group)   ->nearby(string $filter, int $radius = 1000, ?string $label = null, bool $locate = false)
->info(string $html, string $position = 'top-left', bool $closable = false)
->attr(string $name, mixed $value)   ->inner(string $html)   ->attributes(): array   ->render(): string
```

`->inner()` is the content without JavaScript (e.g. a link to OpenStreetMap).

## Form field, module, YForm

![Place picker with address search and map styles](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/picker.png)


**Core forms** (modules, your own form classes):

```php
use Klxm\Maps\Form\Location;
use Klxm\Maps\Point;

#[Location('Place', style: 'positron', zoom: 14)]
public ?Point $place = null;          // or string: "51.430000,6.770000"
```

**"Map" module** (`maps_map`): place, title, popup, zoom, style, theme, height, route, location, fullscreen,
map app, profile.

**YForm 6** (`Klxm\Maps\YForm\Location`, successor to `vector_map_location`): text field with picker, stores
`lat,lng`, validates the input, shows a link to OpenStreetMap in lists.

```php
yield Location::new('position')->label('Place')->pickerStyle('positron')->pickerTheme('redaxo')->pickerZoom(14)->required();
$point = Location::point($record->getValue('position'));   // ?Point
```

**Any field:** `data-vector-picker="1"` on an `<input>` is enough (options `data-vector-picker-style`,
`-theme`, `-themes`, `-zoom`, `-language`, `-button="0"`).

Value format of the picker: `"51.430000,6.770000"` (latitude, longitude, six decimal places, full stop as decimal separator).


## Drawing shapes (areas, lines, circles)

For delivery areas, catchment areas or routes the picker also draws shapes. Switch it on with
`data-vector-picker-shapes` (or the option `shapes`); without it everything stays as before (point, `lat,lng`).

- **Area** (`polygon`): click to set corners, at least three.
- **Line** (`line`): click to set points, at least two.
- **Circle** (`circle`): click the centre, then a point on the edge – or enter the radius in metres.
- **Point** (`point`): like the normal picker, but as GeoJSON.

Points can be dragged on the map. Without a mouse: “Set a point at the map centre” (move the map with the arrow
keys), “Undo the last step”, “Clear the shape” and the list “Edit points” with latitude/longitude fields and a remove
button per point.

The value is **one GeoJSON Feature**: `Polygon`, `LineString`, `Point` – a circle is a `Point` with
`properties.radius` in metres:

```json
{"type":"Feature","properties":{"radius":1500},"geometry":{"type":"Point","coordinates":[6.77,51.43]}}
```

```php
use Klxm\Maps\Form\Shape;

#[Shape('Delivery area', shapes: ['polygon', 'circle'])]
public string $area = '';             // GeoJSON text; ?array gives the Feature as array

// YForm 6 (column mediumtext)
yield \Klxm\Maps\YForm\Shape::new('area')->label('Delivery area')->shapes('polygon', 'circle');

// any field
echo Maps::picker('area', $value, [], ['shapes' => 'polygon,line,circle']);
```

Show and evaluate:

```php
use Klxm\Maps\Shape;

echo Maps::map()->shape($area, '#c0392b')->render();            // several calls = several shapes
$feature = Shape::parse($area);                                 // checked and normalized, otherwise null
if (Shape::contains($feature, new Point(51.43, 6.77))) { … }    // is the address inside the delivery area?
```

In HTML, `geojson='…'` with the stored value works as well: circles (point with `radius`) are drawn as areas.

## Offline maps (own tiles with PMTiles)

A map can come entirely from your own server – tiles, fonts and icons, without OpenFreeMap & co. It is based on a
[PMTiles](https://docs.protomaps.com/pmtiles/) file (an archive of vector tiles) in the data folder of the addon and
the map style of [Protomaps](https://protomaps.com/).

```html
<vectormap map-style="local:duisburg" center="51.43,6.77" zoom="13"></vectormap>
<vectormap map-style="local:duisburg:grayscale"></vectormap>   <!-- variants: light, dark, white, grayscale, black -->
```

- `local:<name>` uses the local map `<name>` (light variant); in dark mode it switches to `:dark` by itself. Themes
  (`theme="…"`, `theme-colors`) colour local maps as well.
- Local maps are listed in the style choices of the settings, profiles, module and playground.
- The file is served by the endpoint `maps_pmtiles` (HTTP range requests, strong ETag, cached for a year with the
  version in the address, never compressed). If a file is public on your own server (e.g. in the media pool),
  `map-style="local:/media/map.pmtiles"` works too – the web server serves it (faster); only the same origin is
  allowed.
- Fonts (Noto Sans: Latin, Greek, Cyrillic) and icons ship with the addon (`assets/protomaps`); rare glyph ranges are
  fetched by the proxy from `protomaps.github.io` when needed.

**Backend page “Offline maps”** (admins only):

- **Create an extract:** name, source (the daily Protomaps world map, another local map or your own https address),
  area (find a place, use the map view or enter degrees) and zoom levels. “Check size” reads only the directories and
  reports tiles and size; “Download” then fetches only the needed bytes (HTTP range, nearby ranges merged) and writes
  a .pmtiles file of its own. The work runs in small steps (a few seconds per request) with a progress bar and can be
  cancelled; limit: setting `offline_max_mb` (default 2048 MB, via `#[AsMapsSettings]`).
- **Upload** a ready-made .pmtiles file (e.g. from `pmtiles extract`), or put it via SFTP into
  `var/data/addons/maps/pmtiles/<name>.pmtiles`.
- List with size, zoom levels, area, preview and delete.

Rough sizes: a city up to zoom 15 a few MB to some 10 MB, a German state up to zoom 14 some 100 MB, Germany up to
zoom 14 several GB.

**Console** (without the time limit of the web server):

```bash
bin/console maps:offline:extract duisburg --bbox=6.6,51.33,6.94,51.56 --max-zoom=15
bin/console maps:offline:extract nrw --bbox=5.86,50.32,9.46,52.53 --max-zoom=13 --yes
# --source=https://…/file.pmtiles or --source=local:<name>, --min-zoom, --max-mb
```

The extractor is plain PHP (PMTiles v3: header, directories with varints and gzip, Hilbert tile ids; no `pmtiles`
program needed). Licences: map data © OpenStreetMap contributors (ODbL), Protomaps style and tiles BSD-3-Clause, fonts
Noto Sans (SIL Open Font License), icons MIT (tangrams/icons) – please keep the attribution on the map visible.

## JavaScript API

```js
await VectorMaps.ready;                          // Promise, as soon as the component is loaded
const pos = await VectorMaps.openPicker(input, { style: 'positron', zoom: 15 });
// → {lat, lng} or null (cancelled); sets input.value = "51.430000,6.770000"
//   and fires input/change (bubbles, composed)
```

The picker is a native `<dialog>` (`showModal()`: top layer, Esc closes, focus returns).

On the element (`document.querySelector('vectormap')`):

| Method / property | Description |
|---|---|
| `map` | the `maplibregl.Map` |
| `setMarkers(list)`, `getMarkers()` | Replace or read markers |
| `openMarker(index)` | go to the marker, fan out, open popup (Promise) |
| `setThemeColors(light, dark?)`, `setDarkMode('auto'\|'on'\|'off')`, `isDark()` | Appearance |
| `setLanguage(lang)` | Language of the labels |
| `reloadGeoJson()`, `rebuild()` | Reload data, rebuild the map |
| `setInfoHtml()`, `showInfoWindow()`, `hideInfoWindow()`, `setInfoPosition()` | Info box |

Events (on the element, they bubble): `vectormap:ready` `{map}`, `vectormap:appearance` `{dark}`,
`vectormap:markeropen` `{marker, markers}`.

Global: `VectorMaps.geocode(query)`, `parseLatLng()`, `proxyUrl(url)`, `deriveThemeColors()`,
`darkThemeColors()`, `isDarkPage()`, `pinIcons`, `pinShapes`, `maplibregl`.

Attributes can be changed at any time (`el.setAttribute('map-style', 'dark')`); the map applies them without a
rebuild where MapLibre allows it.

## Maps as SVG (without JavaScript)

Street maps and regions can be drawn on the server as **SVG** – no JavaScript, no map library in the browser. Meant
for PDFs (dompdf), e-mails, preview images that load the interactive map on click, and pages without scripts. The
browser never talks to third parties: the server fetches the vector tiles (OpenFreeMap, OpenMapTiles schema) through
the proxy – allow list, cache and pause on failures – and keeps the finished SVG in the addon cache for a week.

```php
use Klxm\Maps\Maps;
use Klxm\Maps\Point;

$dom = new Point(50.941278, 6.958281);

// SVG right in the page (or in a PDF)
echo Maps::static($dom, 15, 800, 450, 'auto', [
    ['lat' => 50.941278, 'lng' => 6.958281, 'title' => 'Cologne Cathedral', 'label' => 'Cathedral'],
]);

// as image: <img> or <picture> with a dark version (prefers-color-scheme)
echo Maps::staticImage($dom, 15, 800, 450, 'auto', [$dom], ['dark' => 'auto', 'alt' => 'Location of the cathedral']);

// the address only (endpoint maps_svg, signed by the server)
$url = Maps::staticUrl($dom, 15, 800, 450, 'redaxo');
```

`Maps::static(Point $center, int|float $zoom, int $width, int $height, string|array $theme = 'auto', array $markers = [], array $options = [])`

| Parameter / option | Meaning |
|---|---|
| `$theme` | `auto` (default theme of the settings), a built-in (`dark`, `redaxo`, `warm` …) or custom theme, or colours as array like `theme-colors` – the same colours as the interactive map |
| `$markers` | `Point` or `['lat', 'lng', 'title', 'label', 'color', 'url']` – `label` is shown next to the pin, `url` turns the pin into a link |
| `dark` | `true` = dark version of the theme; `'auto'` = light with dark colours via `prefers-color-scheme` (standalone files/images only – a `<style>` in the SVG) |
| `labels` | `false` = no place, road and water names |
| `print` | for dompdf: generic font (`sans-serif`), square line ends |
| `language` | language of the names (`de`, `en` …), otherwise the setting, otherwise local names |
| `title` | accessible name of the SVG (`<title>`) |

The drawing is a reduced print style: land, water, green areas, buildings (from zoom 14), roads by class with
casings, rail, boundaries, place, road and water names with a halo, markers and the attribution
“OpenFreeMap © OpenMapTiles © OpenStreetMap contributors” (mandatory, in the image and in `<desc>`). A map of
800 × 450 pixels is about 90–170 KB and drawn in about 0.1 s (tiles cached).

**Regions** of a group from the backend (page Regions) as accessible SVG:

```php
echo Maps::regionsSvg('germany');                                   // SVG
echo Maps::regionsSvg('germany', ['figure' => true, 'width' => 600]); // <figure> with list and attribution
echo '<img src="' . htmlspecialchars(Maps::regionsUrl('germany', ['print' => true])) . '" alt="Regions">';
```

Every region is a link with its name (areas with a link of their own become links of their own), names sit as tags
where there is most room (pole of inaccessibility), area names only where they fit. Without `background` the SVG is
transparent and fits light and dark pages. Options: `width`, `height`, `title`, `labels`, `place_labels`, `links`,
`background` (land colour of the theme), `theme`, `dark`, `print`, `figure`.

CSP: no `style` attributes, no script; colours as SVG attributes plus classes (`vm-svg-region`, `vm-svg-area`,
`vm-svg-label`, `vm-f-water`, `vm-s-casing` …) that your own CSS can override. The endpoint `maps_svg` renders only
addresses signed by the server itself (key in the data folder of the addon), answers with ETag/304 and sends a strict
CSP of its own for the SVG document.

**dompdf:** `<img src="data:image/svg+xml;base64,…">` with `print => true` (or the image address). php-svg-lib draws no
halos around texts (names appear without halo but stay readable), knows only generic font names, no `clip-path` and
no `letter-spacing`; print mode takes care of that. Three maps on one page take about 0.1 s.

## Geo functions without a map

`Klxm\Maps\Geo` and `Klxm\Maps\Point` – for lists, search, filters:

```php
use Klxm\Maps\Geo;

$p = Geo::parse('51.43, 6.77');                    // ?Point (also arrays, "lat;lng", "lat lng")
$km = Geo::distance($p, Geo::parse('51.22,6.79')); // as the crow flies (haversine)
$box = Geo::bounds($p, 25);                        // ['south','west','north','east']
Geo::within($q, $p, 25);                           // bool

$near = Geo::nearbySql('lat', 'lng', $p, 25);      // radius search in SQL
$sql->getArray('SELECT *, ' . $near['distance'] . ' AS km FROM shops WHERE ' . $near['where'] . ' ORDER BY km', $near['params']);

$results = Geo::geocode('Friedrich-Wilhelm-Str. 1, Duisburg');   // list<GeoResult> (Nominatim)
$address = Geo::reverse($p);                                     // ?GeoResult
$route = Geo::route($p, $target, 'cycling');                     // ['distanceKm' => …, 'durationMin' => …] (OSRM)
```

Nominatim and OSRM responses are cached for 30 days; Nominatim is queried at most once per second and with a
user agent containing the name of the website (OSM terms of use).

## Without REDAXO / static pages

The component also runs without PHP. Files from `assets/` (installed under `assets/addons/maps/`):

```html
<link rel="stylesheet" href="/assets/addons/maps/maplibre/maplibre-gl.css">
<link rel="stylesheet" href="/assets/addons/maps/build/vectormaps.min.css">
<script defer src="/assets/addons/maps/build/vectormaps.min.js"></script>

<vectormap lat="51.43" lng="6.77" zoom="13"></vectormap>
```

`vectormaps.min.js` loads `vectormaps.module.min.js`, MapLibre and the worker itself (paths relative to its own
address). Without a proxy endpoint, MapLibre loads styles and tiles **directly** from the providers (please adapt
your privacy notice). Configuration via a script before the loader:

```html
<script>
window.VectorMapsConfig = {
    proxy: false,                      // or 'https://example.org/index.php?rex-api-call=proxy&source=maps'
    lang: 'de',
    style: 'positron',
    i18n: { map_label: 'Map' }
};
</script>
```

Without a server, the following are unavailable: custom themes from the backend (`theme-colors` works), regions, profiles, address search via
your own server (the picker then queries Nominatim directly or via the given proxy).

## Proxy, privacy, CSP

The browser only talks to your own server. Requests to providers go through the base add-on
[klxm/proxy](https://github.com/KLXM/proxy) (source `maps`, managed under *System › Proxy*). Endpoints (ApiFunctions):

| Endpoint | Purpose |
|---|---|
| `proxy` (klxm/proxy, `source=maps`) | Styles, tiles, fonts, search, routes – only addresses on the allow list, cache in `var/data/addons/proxy/maps/` |
| `maps_theme` | Theme as JSON (ETag; cached immutably with `?v=`) |
| `maps_theme_action` | Save/delete/import themes (backend, permission `maps[]`, CSRF) |
| `maps_regions` | Regions as GeoJSON |
| `maps_geocode` | Address search of the picker (logged-in users only) |
| `maps_profile` | Profile as JSON (for maps created via JS) |
| `maps_source` | Places of a data source as GeoJSON |

Call: `index.php?rex-api-call=proxy&source=maps&url=…` (the old endpoint `maps_proxy&target_url=…` still forwards,
but is deprecated). The addresses come from `Maps::assets()` (base of the
website, not `origin + '/'`), so they also work in subfolders.

**Cache:** Tiles, fonts and sprites are valid for as long as "Cache duration" (default 30 days) on the server and in the
browser (`immutable`, no revalidation). Styles and TileJSON for one day at most, with ETag/304. Vector tiles and JSON
are sent gzip-compressed (about a quarter smaller). The TileJSON is embedded in the style – one round trip
less before the first tile. If a provider fails, the proxy serves the old version and does not query again for
30 seconds.

**Managing the cache** (page *Cache*, admins only): size and number of files, "Clean up now", "Clear cache". The
clean-up deletes files not renewed for more than `cache_max_age` days (default 60) and – with `cache_max_size` in MB –
the oldest ones until the cache is below it.

**Pre-filling:** for areas (bounds west, south, east, north or a region group) and zoom levels the server loads style
and tiles in advance through the proxy – the map is fast there at once, even if the provider fails. At most 20,000
tiles per area; never tiles of OpenStreetMap or the satellite image (terms of use). Fresh tiles are skipped, an
interrupted run continues with the next one.

| Cronjob (`console cronjob:run`) | Schedule | Task |
|---|---|---|
| `proxy_cleanup` (klxm/proxy) | daily 3:30 | clean up the cache of all sources (age, maximum size, stale temp files) |
| `maps_cache_warm` | Sundays 4:00 | pre-fill all areas of `cache_warm_areas` |

Which cronjobs run is controlled by the core via `REX_CRONJOBS` (e.g. `all,-maps_cache_warm`).

```bash
php bin/console proxy:stats
php bin/console proxy:clean maps [--all]
php bin/console maps:cache:warm [--bbox=6.62,51.33,6.93,51.56 --min-zoom=10 --max-zoom=14 --style=positron] [--dry-run]
```

**Extending the allow list:** Setting "Additional proxy addresses" or extension point `PROXY_SOURCE` of klxm/proxy
(`MAPS_PROXY_DOMAINS` still works):

```php
use Klxm\Proxy\ExtensionPoint\ProxySourceConfig;
use Redaxo\Core\ExtensionPoint\AsExtension;

#[AsExtension]
public static function proxySource(ProxySourceConfig $ep): void
{
    if ('maps' === $ep->source) {
        $ep->subject->allow('https://tiles.example.org/');
    }
}
```

**CSP:** no inline scripts, no `style` attributes; the configuration is in `data-maps-*` on the loader.
Required are `script-src 'self'`, `worker-src 'self' blob:`, `img-src 'self' data: blob:`, `connect-src 'self'`
(with proxy). Without a proxy, also the hosts of the providers.

## Settings

Backend *Maps → Settings* or in code (wins, then locked in the backend):

```php
use Klxm\Maps\AsMapsSettings;
use Klxm\Maps\MapsSettings;

#[AsMapsSettings]
final class Maps extends MapsSettings
{
    public function settings(): array
    {
        return ['default_style' => 'positron', 'default_theme' => 'redaxo', 'cache_ttl' => 60,
            'cache_warm_areas' => [['name' => 'Duisburg', 'bbox' => [6.62, 51.33, 6.93, 51.56], 'minzoom' => 10, 'maxzoom' => 14]]];
    }
}
```

Keys: `load_frontend` (bool), `default_style`, `default_theme`, `language`, `proxy_extra_domains` (list),
`cache_ttl` (days, 1–365), `cache_max_age` (days), `cache_max_size` (MB, 0 = no limit), `cache_warm_areas` (list:
`name`, `bbox` [west, south, east, north], `minzoom`, `maxzoom`, `style`).

## Backend pages

![Playground: compose a map, copy the code](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/backend-playground.png)

![Theme editor with live preview in the dark backend](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/backend-theme-editor-dark.png)

![Regions: search areas and add them as shapes](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/backend-regions-dark.png)

![Profiles: built-in, saved and profiles from code](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/backend-profiles.png)


- **Playground:** Assemble a map, copy HTML and PHP code, examples.
- **Themes:** Theme editor with live preview.
- **Regions:** Search areas (OSM boundaries), group them, colour them.
- **Profiles** (admins): Profile builder with preview and PHP export.
- **Data sources** (admins): places from YForm tables, view sources from code.
- **Cache** (admins): size, clean up, clear, pre-fill areas.
- **Offline maps** (admins): create, upload, preview and delete local PMTiles maps.
- **Settings:** Defaults, proxy addresses, cache lifetime.

Permission: `maps[]`.

## Migrating from vector_maps

| vector_maps (REDAXO 5) | Maps (REDAXO 6) |
|---|---|
| `<vectormap …>` attributes | unchanged |
| `index.php?rex-api-call=vector_maps_proxy` | `index.php?rex-api-call=proxy&source=maps&url=…` (likewise `maps_theme`, `maps_regions`, `maps_geocode`) |
| `PickerWidget::factory()` | `Maps::pickerAttributes()` / form field `#[Location]` |
| YForm `vector_map_location` | `Klxm\Maps\YForm\Location` (values remain `lat,lng`) |
| Builder element "Vector Map" | "Map" module or element of fluid plus |
| Theme export (JSON) | import in the theme editor |
| Extension point `VECTOR_MAPS_PROXY_DOMAINS` | `MAPS_PROXY_DOMAINS` |
| global `vm…` functions | still available, prefer `window.VectorMaps` |

New: Clustering is the default from 50 markers (`cluster="off"` switches it off); markers are drawn as a map layer
(HTML pins with `html` continue to work).

## Development

```bash
cd build
npm ci
npm run build      # assets/build/*.min.js and *.min.css
npm run vendor     # MapLibre and PMTiles to assets/maplibre, Protomaps style as ES module (protomaps.js),
                   # Protomaps icons and fonts to assets/protomaps; writes VERSION.txt
npm run check      # fails if minification or VERSION.txt do not match the current state
npm test           # JS tests (build/test)
```

PHP tests without REDAXO: `phpunit -c phpunit.dist.xml` (checks, among other things, the allow list, escaping, builder, geo,
settings, profiles and that every language key is present in both language files). The GitHub Action
`checks.yml` runs lint, PHPUnit, `build.mjs --check`, the VERSION.txt comparison and the JS tests; Dependabot
reports new MapLibre versions monthly.

New MapLibre version: raise the version in `build/package.json`, then `npm install && npm run vendor && npm run build`.

## Licence

MIT. Maps © OpenStreetMap contributors, OpenFreeMap, VersaTiles, basemap.de (BKG), Esri, Protomaps.

Bundled: MapLibre GL JS (BSD-3-Clause), PMTiles and Protomaps basemaps (BSD-3-Clause), Noto Sans (SIL Open Font
License, `assets/protomaps/fonts/OFL.txt`), Protomaps icons (MIT, after tangrams/icons).
