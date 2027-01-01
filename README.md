# Maps – Vektorkarten für REDAXO 6

Interaktive Karten mit [MapLibre GL](https://maplibre.org/): ohne API-Key, ohne Cookies, alle Anfragen über den
eigenen Server (Proxy). Kostenlose Kartenstile, Themes in den Farben der Website, Marker mit eigenen Symbolen,
Gruppierung vieler Orte, GeoJSON, Regionen, Routen, Umgebungssuche und ein Koordinaten-Picker.
Nachfolger von [vector_maps](https://github.com/FriendsOfREDAXO/vector_maps) für REDAXO 5.

**Kompatibel mit fluid:** Das Element „Karte“ von fluid plus nutzt Maps. Maps läuft aber auch ohne fluid: als Modul,
als HTML-Tag, aus PHP oder auf statischen Seiten.

| Hell | Dunkel |
|---|---|
| ![Karte in den Farben der Website, hell](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/fluid-map-light.png) | ![Dieselbe Karte im dunklen Modus](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/fluid-map-dark.png) |

*Das Element „Karte“ von fluid plus mit dem Theme „Passend zur Website“ – hell und dunkel.*

```bash
composer require klxm/maps
```

PHP 8.5, REDAXO 6. YForm 6 ist optional (Feld „Ort“).

[English version](README.en.md)

## In 1 Minute

**Modul:** Im Backend unter *Module* ist „Karte“ dabei – Ort im Picker wählen, Titel, Popup, Zoom, Stil, Theme, Route.

**HTML** (Artikel, Template, Modul, Editor):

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

**YForm** (Tabelle mit Koordinaten):

```php
use Klxm\Maps\YForm\Location;

yield Location::new('position')->label('Ort');        // speichert "51.430000,6.770000"
```

Die Skripte werden nur auf Seiten geladen, die eine Karte oder einen Picker enthalten (Einstellung
„Frontend automatisch laden“).

## Inhalt

- [Funktionen](#funktionen)
- [Einbinden](#einbinden)
- [Attribute](#attribute)
- [Marker, Symbole, viele Orte](#marker-symbole-viele-orte)
- [Externes GeoJSON](#externes-geojson)
- [Orte aus Datensätzen (Datenquellen)](#orte-aus-datensätzen-datenquellen)
- [Theme aus Website-Farben](#theme-aus-website-farben)
- [Dunkler Modus und Barrierefreiheit](#dunkler-modus-und-barrierefreiheit)
- [Profile](#profile)
- [PHP-API](#php-api)
- [Formularfeld, Modul, YForm](#formularfeld-modul-yform)
- [Formen zeichnen (Flächen, Linien, Kreise)](#formen-zeichnen-flächen-linien-kreise)
- [Offline-Karten (eigene Kacheln mit PMTiles)](#offline-karten-eigene-kacheln-mit-pmtiles)
- [JavaScript-API](#javascript-api)
- [Karten als SVG (ohne JavaScript)](#karten-als-svg-ohne-javascript)
- [Geo-Funktionen ohne Karte](#geo-funktionen-ohne-karte)
- [Ohne REDAXO / statische Seiten](#ohne-redaxo--statische-seiten)
- [Proxy, Datenschutz, CSP](#proxy-datenschutz-csp)
- [Einstellungen](#einstellungen)
- [Backend-Seiten](#backend-seiten)
- [Umstieg von vector_maps](#umstieg-von-vector_maps)
- [Entwicklung](#entwicklung)

## Funktionen

- Kartenstile von OpenFreeMap, VersaTiles, basemap.de und Satellitenbild – kein Schlüssel, keine Anmeldung.
- Themes: mitgelieferte (`dark`, `warm`, `mono`, `redaxo` …), eigene im Theme-Editor, oder direkt aus zwei, drei
  Farben der Website (`theme-colors`).
- Marker mit Popup, eigenen Formen, Farben und Symbolen; Kategorien mit Legende und Filter.
- Viele Orte: Gruppierung ab 50 Markern, Orte an derselben Adresse werden aufgefächert, zugängliche Liste der Orte.
- GeoJSON von Datei, Medienpool oder fremder Quelle – mit Zuordnung der Eigenschaften, Filter und Aktualisierung.
- Regionen (Gruppen von Gebieten mit Farben) aus dem Backend.
- Karten als SVG vom Server: Straßenkarte und Regionen ohne JavaScript – für PDFs, E-Mails und Vorschaubilder.
- Routen (Auto, Rad, zu Fuß) mit Panel und Abbiegehinweisen, „In Karten-App öffnen“.
- Umgebungssuche (Overpass), Standort, Vollbild, 3D-Gebäude, Satellit, Infokasten.
- Koordinaten-Picker als Dialog für jedes Eingabefeld, im Backend und auf der Website.
- Profile: Kartenvorgaben als PHP-Klasse oder im Backend zusammengeklickt.
- Dunkler Modus, Tastaturbedienung und Screenreader-Texte, geprüft mit axe-core (WCAG 2.2 AA).
- CSP-tauglich: kein Inline-Skript, Konfiguration über `data-*`-Attribute.

## Einbinden

Automatisch (Standard): Der Ausgabefilter erkennt `<vectormap>`, `<vector-map>` und `data-vector-picker` und hängt
CSS und JS an die Seite. Manuell (Einstellung aus):

```php
<?= \Klxm\Maps\Maps::assets() ?>   <!-- im <head> -->
```

`Maps::tag()` und der Builder melden den Bedarf selbst an; der Ausgabefilter ergänzt die Dateien dann auch bei
abgeschaltetem Automatik-Laden nicht doppelt.

## Attribute

Alle Attribute gelten für `<vectormap>` und `<vector-map>`. Werte mit JSON in einfachen Anführungszeichen.

### Karte

| Attribut | Standard | Beschreibung |
|---|---|---|
| `lat`, `lng` | – | Kartenmitte |
| `center` | – | Kartenmitte als `lat,lng` |
| `zoom` | `6` | Zoomstufe (0–22) |
| `min-zoom`, `max-zoom` | `0`, `22` | Zoomgrenzen |
| `height` | `400` | Höhe (Zahl = px, oder CSS-Wert wie `60vh`) |
| `pitch`, `bearing` | `0` | Neigung und Drehung in Grad |
| `map-style` | Einstellung | `liberty`, `bright`, `positron`, `dark`, `fiord`, `versatiles-colorful`, `versatiles-gray`, `versatiles-colorful-dark`, `versatiles-gray-dark`, `basemap-de`, `basemap-de-gray`, `basemap-de-relief`, `satellite` |
| `theme` | Einstellung | Theme-Name (mitgeliefert oder aus dem Theme-Editor) |
| `theme-colors`, `theme-colors-dark` | – | Theme direkt aus Farben, siehe [unten](#theme-aus-website-farben) |
| `theme-transition` | `350` | Einblenden nach dem Theme-Wechsel in ms |
| `dark-mode` | `auto` | `auto` (folgt der Seite), `on`, `off` |
| `language` | Seite | Sprache der Kartenbeschriftung |
| `aria-label` | „Karte“ | Zugänglicher Name der Karte |
| `profile` | – | Profil, siehe [Profile](#profile) |
| `fit-bounds` | automatisch | Ausschnitt an die Marker anpassen; `fit-bounds="false"` schaltet ab |
| `fly-to` | – | Nach dem Laden animiert zu `lat,lng` |
| `interactive` | `true` | `interactive="false"` = feste Karte |
| `3d` | – | 3D-Gebäude |

### Bedienelemente

| Attribut | Beschreibung |
|---|---|
| `locate` | Knopf „Mein Standort“ |
| `fullscreen` | Vollbild (ganzes Element, mit Panel und Infokasten) |
| `scroll-protection` | Scrollschutz, Standard an (Einstellung *Scrollschutz*): Die Seite scrollt über die Karte hinweg, Strg bzw. ⌘ + Mausrad zoomt, auf Touch-Geräten bewegen zwei Finger die Karte; ein Hinweis zeigt es. Im Vollbild aus. `off` schaltet ihn je Karte ab, `on` gegen die Einstellung ein |
| `show-satellite` | Umschalter Satellitenbild |
| `no-navigation`, `no-attribution` | Zoomknöpfe bzw. Quellenzeile ausblenden |
| `controls-position` | Ecke der Navigation: `top-left`, `top-right`, `bottom-left`, `bottom-right` |
| `controls-cluster` | `left`/`right`: Navigation, Standort und Satellit gemeinsam in einer Ecke |
| `controls-style` | `soft`, `rail`, `minimal`, `bold` |
| `fullscreen-position`, `buttons-position`, `locate-position`, `satellite-position` | Ecken einzelner Knöpfe |
| `buttons-offset`, `buttons-gap` | Abstand zum Rand bzw. zwischen den Knöpfen (px) |
| `popup-focus-mode` | Fokus nach dem Schließen eines Popups: `restore`, `canvas`, `none` |
| `info-html`, `info-position`, `info-offset`, `info-class`, `info-visible`, `info-closable` | Infokasten in der Karte |

### Marker

| Attribut | Beschreibung |
|---|---|
| `markers` | JSON-Liste, Felder siehe [Marker](#marker-symbole-viele-orte) |
| `categories` | Regeln je Kategorie (Farbe, Symbol, Form, Beschriftung) |
| `legend` | Legende mit Ein-/Ausblenden je Kategorie; `legend="static"` ohne Schalter |
| `legend-position` | `below` (Standard) oder eine Ecke der Karte |
| `cluster` | fehlt = Gruppierung ab 50 Markern; leer = immer; `off` = nie; Zahl = ab so vielen Markern |
| `marker-list` | Zugängliche Liste aller Orte unter der Karte |
| `marker-filter` | Schalter je Kategorie (Symbol, Name, Anzahl) über der Liste; gleicher Zustand wie die Schalter der Legende |
| `marker-search` | Suchfeld: filtert Marker, Gruppen und Liste nach Titel, Adresse, Kategorie und Popup-Text (alle Wörter, ohne Rücksicht auf Groß-/Kleinschreibung und Akzente); `marker-search-placeholder` für einen eigenen Platzhalter |
| `marker-near` | Knopf „In meiner Nähe“: Standort aus dem Browser (keine Anfrage an einen Server), sortiert die Liste nach Entfernung, zeigt die Entfernungen und die nächsten Orte |
| `text-alternative` | Textfassung der Orte nach der Karte (Titel, Kategorie, Adresse oder Koordinaten, Link): `sr` (Standard, nur für Screenreader), `visible`, `off`; mit `marker-list` ohne Angabe aus |
| `export` | Knopf „Karte als Bild speichern“: PNG mit Quellenangabe; `export-position` (Ecke), `export-filename` (Dateiname ohne Endung) |

### Route

| Attribut | Beschreibung |
|---|---|
| `route-from`, `route-to` | Start und Ziel: `lat,lng` oder Adresse |
| `route-mode` | `driving` (Standard), `walking`, `cycling` |
| `route-panel` | Panel „Von/Nach“ auf der Karte |
| `route-to-locked` | Ziel im Panel fest |
| `route-to-popup` | Popup-HTML am Ziel |
| `route-no-steps` | ohne Abbiegehinweise |
| `route-panel-position`, `route-panel-offset`, `route-panel-style` (`glass`, `contrast`, `brand`), `route-panel-layout` (`overlay`, `side-right`, `side-left`), `route-panel-width` | Gestaltung des Panels |
| `map-apps` | Knopf „In Karten-App öffnen“ (`google,apple,osm,waze`, leer = alle) |
| `map-apps-target`, `map-apps-label`, `map-apps-position` | Ziel, Beschriftung, Ecke |

### Daten

| Attribut | Beschreibung |
|---|---|
| `geojson` | URL oder JSON, siehe [Externes GeoJSON](#externes-geojson) |
| `geojson-color`, `geojson-opacity`, `geojson-popup` | Farbe, Deckkraft, Eigenschaft fürs Popup |
| `geojson-map`, `geojson-filter`, `geojson-refresh`, `geojson-sources` | Zuordnung, Filter, Aktualisierung, mehrere Quellen |
| `source` | Datenquelle(n), kommagetrennt – siehe [Orte aus Datensätzen](#orte-aus-datensätzen-datenquellen) |
| `nearby` | Overpass-Filter `key=value`, mehrere mit `\|` |
| `nearby-radius`, `nearby-label`, `nearby-locate` | Radius in m, Ersatzname, Standort als Mitte |

Regionen aus dem Backend: `Maps::map()->regions('meine-gruppe')` bzw. `geojson` mit der URL, die die Seite
*Regionen* anzeigt.

## Marker, Symbole, viele Orte

![Eigene Pin-Symbole, Farben und Legende](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/pins-legend.png)

![Drei Orte an derselben Adresse in einem Popup](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/stacked-popup.png)


```html
<vectormap cluster legend marker-list
    categories='{"shop":{"label":"Geschäfte","color":"#c0392b","icon":"shop"},
                 "food":{"label":"Essen","color":"#2b7095","icon":"food","shape":"circle"}}'
    markers='[{"lat":51.43,"lng":6.77,"title":"Laden","category":"shop","url":"/laden"},
              {"lat":51.44,"lng":6.78,"title":"Café","category":"food","popup":"<b>Café</b><br>bis 18 Uhr"}]'>
</vectormap>
```

Felder eines Markers:

| Feld | Beschreibung |
|---|---|
| `lat`, `lng` | Position (Pflicht) |
| `title` | Klartext: zugänglicher Name, Eintrag der Liste, Überschrift im Popup |
| `popup` | HTML des Popups (sonst Titel, Adresse, Link) |
| `url`, `address`, `id` | Link, Adresszeile, eigene Kennung |
| `category` | Schlüssel aus `categories` |
| `shape` | `pin` (Standard), `drop`, `circle`, `square`, `diamond`, `none` (nur Symbol) |
| `icon` | Name eines mitgelieferten Symbols, eine Bild-URL (SVG/PNG, z. B. `/media/logo.svg`; `currentColor` wird eingefärbt) oder 1–2 Zeichen |
| `color`, `stroke`, `icon_color` | Füllung, Rand, Symbolfarbe; leer = Akzentfarbe des Themes, hell/dunkel passend |
| `size` | Höhe in px (12–96) |
| `anchor` | Ankerpunkt bei `shape="none"` und HTML-Pins |
| `html` | eigener Pin aus HTML (wird nicht gruppiert) |

Mitgelieferte Symbole liegen unter `assets/icons/pins/` (Liste: `VectorMaps.pinIcons`).

**Viele Orte:** Ab 50 Markern werden nahe Orte zu einer Zahl gruppiert; ein Klick zoomt hinein. Orte an derselben
Adresse lassen sich nicht auseinanderzoomen – sie erscheinen als Stapel und fächern sich beim Klick auf (Esc schließt),
das Popup zeigt alle. Mit `marker-list` steht unter der Karte eine Liste aller Orte, die per Tastatur und Screenreader
bedienbar ist und die Karte steuert. Dazu passen `marker-search` (Suchfeld), `marker-filter` (Schalter je Kategorie)
und `marker-near` (nach Entfernung sortieren) – sie wirken auf Karte, Gruppen und Liste zugleich:

```html
<vectormap cluster marker-list marker-search marker-filter marker-near export="png" categories='{…}' markers='[…]'>
</vectormap>
```

Getestet mit über 1000 Punkten (Marker werden als Kartenebene gezeichnet, nicht
als einzelne HTML-Elemente).

## Externes GeoJSON

```html
<vectormap geojson="/media/filialen.geojson" cluster legend marker-list
    geojson-map='{"title":"name","popup":"<strong>{name}</strong><br>{street}, {city}","url":"website","category":"type"}'
    geojson-filter='{"type":["shop","cafe"],"!closed":true}'
    geojson-refresh="300"
    categories='{"shop":{"label":"Läden","icon":"shop"},"cafe":{"label":"Cafés","icon":"cafe","color":"#8e5b2b"}}'>
</vectormap>
```

- Gleicher Server (`/media/…`, relative Pfade) wird direkt geladen, fremde Server über den Proxy (Positivliste).
- `geojson-map`: Eigenschaft je Feld (`"name"`, auch `"address.city"`) oder Vorlage mit `{name}`. Platzhalter werden
  maskiert; `{{name}}` setzt HTML ungefiltert ein (nur im Popup). **Achtung:** `{{…}}` und `geojson-popup` übernehmen
  HTML aus der Quelle ungeprüft – nur für eigene, vertrauenswürdige Daten verwenden, nie für fremde Quellen.
- `geojson-filter`: alle Schlüssel müssen passen; Liste = einer davon; `"!prop"` = nicht.
- `geojson-refresh`: Sekunden (mind. 5), pausiert bei verdecktem Tab und solange ein Popup offen ist.
- Punkte werden Marker (Gruppierung, Legende, Liste); Flächen und Linien bleiben Kartenebenen.
- Mehrere Quellen: `geojson-sources='[{"url":"…","map":{…},"filter":{…},"marker":{"category":"shop"}},{"data":{…}}]'`.

## Orte aus Datensätzen (Datenquellen)

Marker direkt aus einer Tabelle, z. B. Filialen, Termine oder Mitglieder aus YForm. Eine **Datenquelle** legt fest,
welche Tabelle gelesen wird und welche Felder Titel, Text, Bild, Link und Kategorie sind. Die Karte lädt die Orte
als GeoJSON vom eigenen Server (`index.php?rex-api-call=maps_source&name=…`, ETag/304).

```html
<vectormap source="stores" cluster legend marker-list
    categories='{"shop":{"label":"Läden","icon":"shop"},"cafe":{"label":"Cafés","icon":"cafe"}}'></vectormap>
```

```php
echo Maps::map()->source('stores')->cluster()->markerList()->render();
echo Maps::tag(['source' => 'stores,events', 'cluster' => true]);   // mehrere Quellen
// im Profil: $p->source('stores')->cluster()->legend();
```

Im Modul „Karte“ unter *Orte aus Datenquelle* wählbar; ohne eigenen Ort passt sich die Karte den Orten an.

**Datenquelle im Code** (gewinnt über das Backend, jede Tabelle außer Benutzer/Konfiguration des Cores):

```php
use Klxm\Maps\AsMapsSource;
use Klxm\Maps\MapsSource;
use Klxm\Maps\MapsSourceBuilder;

#[AsMapsSource('stores', label: 'Filialen')]
final class StoreSource implements MapsSource
{
    public function configure(MapsSourceBuilder $s): void
    {
        $s->table('rex_store')
            ->location('position')                // Feld „Breite,Länge“ (YForm-Feld von Maps) – oder ->latLng('lat', 'lng')
            ->title('name')
            ->description('teaser')               // Klartext, höchstens 300 Zeichen
            ->image('image', 'rex_media_small')   // Medienfeld (erste Datei) + Media-Manager-Typ
            ->linkPattern('/filialen/{id}/')      // oder ->link('website') / ->linkArticle('article_id')
            ->category('type')                    // Schlüssel für categories (Farben, Symbole, Legende)
            ->online('status')                    // nur status = 1; allgemein ->where('stock', '>', 0)
            ->orderBy('name')->limit(2000);       // höchstens 5000
    }
}
```

**Datenquelle im Backend:** Seite *Datenquellen* (nur Admins) – YForm-Tabelle wählen, „Felder laden“, Felder zuordnen,
optional „Nur online“ (Feld + Wert). Ohne YForm gibt es dort keine Tabellen; Datenquellen aus dem Code gehen immer.

**Sicherheit:** Die Anfrage nennt nur den Namen der Quelle – nie Tabelle oder Felder. Ausgegeben werden nur die
zugeordneten Felder, alles als Text maskiert (das Popup baut der Server aus maskierten Teilen). Links nur `http(s)` oder
Pfade der eigenen Website. Tabellen mit Zugangsdaten des Cores (`rex_user*`, `rex_config` …) sind gesperrt.

## Theme aus Website-Farben

![Theme „Dark“ und Kartenstil „Positron“ nebeneinander](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/fluid-themes.png)


Zwei, drei Farben genügen, der Rest wird abgeleitet (auch eine dunkle Fassung):

```html
<vectormap lat="51.43" lng="6.77" theme-colors='{"land":"#f4f1ea","water":"#a9cbe0","accent":"#c0392b"}'></vectormap>
```

```php
echo Maps::map()->center(51.43, 6.77)->themeColors(['land' => '#f4f1ea', 'accent' => '#c0392b']);
$colors = \Klxm\Maps\Theme::derive(['land' => '#f4f1ea', 'accent' => '#c0392b']);   // alle Schlüssel
$dark   = \Klxm\Maps\Theme::darkVariant($colors);
```

Schlüssel: `land`, `water`, `green`, `farmland`, `road_major`, `road_minor`, `road_casing`, `rail`, `building`,
`outline`, `label`, `label_halo`, `road_label`, `route_line`, `boundary`, `accent`. Dazu in gespeicherten Themes
`halo_width` und `customize_outlines`.

Eigene Themes entstehen im Backend unter *Karten → Themes*: Farben in Gruppen, Vorlagen, Kontrastprüfung,
dunkles Gegenstück, Rückgängig, Export/Import (auch Dateien aus vector_maps für REDAXO 5).

## Dunkler Modus und Barrierefreiheit

- `dark-mode="auto"` (Standard) folgt der Seite: `body.rex-theme-dark` im Backend, `data-theme`/`data-bs-theme`,
  Klasse `dark` am `<html>`, `color-scheme`, sonst `prefers-color-scheme`. Die Karte nimmt dann `theme-colors-dark`,
  das dunkle Gegenstück des Themes oder eine abgeleitete dunkle Fassung. Mitgelieferte helle Themes behalten im
  dunklen Modus ihre Akzentfarbe. In dunklen Fassungen sind Straßen deutlich heller als Land und Gebäude
  (Hauptstraßen heller als Nebenstraßen), Straßennummern-Schilder behalten ihre dunkle Schrift.
- Jede Karte ist eine benannte Region (`aria-label`), Zoom per Tastatur, Popups als Dialog mit Namen und Rückkehr des
  Fokus, Status der Routen- und Umgebungssuche als Live-Region, Liste der Orte als Alternative zur Karte.
- Orte per Tastatur: Tab erreicht die Orte, Pfeiltasten (sowie Pos1/Ende) wechseln zwischen ihnen, Enter öffnet das
  Popup (Fokus darin), Esc schließt es und bringt den Fokus zum Ort zurück. Per Maus geöffnete Popups werden über
  eine Live-Region angesagt, ebenso Such- und Filterergebnisse.
- Textalternative: Karten mit Markern bekommen automatisch eine für Screenreader lesbare Liste der Orte mit Titel und
  Adresse bzw. Koordinaten (`text-alternative="visible"` zeigt sie an, `off` schaltet sie ab).
- Drucken: Die Karte wird als Bild gedruckt, Knöpfe und Suchfelder entfallen, Quellenangabe und Liste bleiben.
- Geprüft mit axe-core (WCAG 2.0–2.2 A/AA) im hellen und dunklen Modus: Website-Karten, Picker und alle
  Backend-Seiten ohne Verstöße.

## Profile

Ein Profil bündelt Vorgaben (Stil, Theme, Bedienelemente, Kategorien, GeoJSON, Picker …) unter einem Namen:

```php
namespace App\Maps;

use Klxm\Maps\AsMapsProfile;
use Klxm\Maps\MapsProfile;
use Klxm\Maps\MapsProfileBuilder;

#[AsMapsProfile('stores', label: 'Filialen')]
final class StoresMap implements MapsProfile
{
    public function configure(MapsProfileBuilder $p): void
    {
        $p->style('positron')->height('60vh')->cluster()->markerList()->locate()
          ->attr('categories', ['shop' => ['label' => 'Läden', 'icon' => 'shop']])
          ->picker(style: 'positron', zoom: 15);
    }
}
```

Nutzen:

```html
<vectormap profile="stores" markers='[…]'></vectormap>
```

```php
Maps::map()->profile('stores')->markers($orte);
#[Location('Ort', profile: 'stores')]   // Formularfeld
Location::new('position')->profile('stores');   // YForm
```

Im Modul „Karte“ gibt es eine Profilauswahl.

- Der `MapsProfileBuilder` kennt alle Methoden des Builders (`Maps::map()`), dazu `picker()` und `attrs()`.
- Vorrang: **Klasse im Code > Profil aus dem Backend > mitgeliefertes Profil** (`maps.contact`, `maps.stores`,
  `maps.quiet`). Attribute am Element bzw. Aufrufe am Builder gewinnen immer gegen das Profil.
- Backend *Karten → Profile* (nur Admins): Profile zusammenklicken mit Live-Vorschau, speichern, und **als PHP-Klasse
  exportieren** (kopieren oder herunterladen). Profile aus dem Code sind dort nur lesbar.
- Auf der Website löst der Ausgabefilter `profile="…"` auf dem Server auf; per JavaScript erzeugte Karten holen das
  Profil einmal über den Endpunkt `maps_profile`.

## PHP-API

```php
use Klxm\Maps\Maps;

Maps::tag(array $attributes, string $inner = ''): string          // <vectormap …> mit maskierten Attributen
Maps::map(): MapBuilder                                            // Builder, siehe unten
Maps::styles(): array<string,string>                               // Kartenstile: Schlüssel → Name
Maps::themes(): array<string,string>                               // Themes: Schlüssel → Name
Maps::geocode(string $query, string $language = 'de'): list<array{label: string, lat: float, lng: float}>
Maps::pickerAttributes(array $options = []): array<string,string>  // Attribute für ein Eingabefeld mit Picker
Maps::assets(): string                                             // <link>/<script> für den <head>
```

`pickerAttributes()` versteht `style`, `theme`, `themes` (bool oder Liste), `zoom`, `language`, `button` (false =
ohne Knopf, Picker per JS) und `profile`:

```php
<input name="ort" <?= \Redaxo\Core\View\attributes(Maps::pickerAttributes(['style' => 'positron', 'zoom' => 15])) ?>>
```

Builder (`Maps::map()`, jede Methode gibt den Builder zurück, `render()` oder `echo` gibt HTML):

```php
->center(float $lat, float $lng)   ->at(mixed $ort)   ->zoom(float)   ->height(int|string)
->style(string)   ->theme(string)   ->themeColors(array $hell, ?array $dunkel = null)   ->language(string)
->pitch(float)   ->bearing(float)   ->label(string)   ->profile(string|Profile)
->marker(float $lat, float $lng, ?string $popup = null, ?string $color = null, ?string $icon = null, ?string $html = null)
->markers(iterable)   ->cluster(bool = true)   ->markerList(bool = true)   ->fitBounds(bool = true)
->route(?string $from = null, ?string $to = null, string $mode = 'driving', bool $panel = false,
        bool $toLocked = false, bool $steps = true, ?string $toPopup = null)
->mapApps(array $apps = [], ?string $target = null, ?string $label = null)
->locate()   ->fullscreen()   ->scrollProtection(bool)   ->buildings3d()   ->satellite()   ->interactive(bool)
->geojson(string|array $data, ?string $color = null, ?float $opacity = null, ?string $popup = null)
->regions(string $gruppe)   ->nearby(string $filter, int $radius = 1000, ?string $label = null, bool $locate = false)
->info(string $html, string $position = 'top-left', bool $closable = false)
->attr(string $name, mixed $value)   ->inner(string $html)   ->attributes(): array   ->render(): string
```

`->inner()` ist der Inhalt ohne JavaScript (z. B. ein Link zu OpenStreetMap).

## Formularfeld, Modul, YForm

![Ortsauswahl mit Adresssuche und Kartenstilen](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/picker.png)


**Core-Formulare** (Module, eigene Formularklassen):

```php
use Klxm\Maps\Form\Location;
use Klxm\Maps\Point;

#[Location('Ort', style: 'positron', zoom: 14)]
public ?Point $ort = null;          // oder string: "51.430000,6.770000"
```

**Modul „Karte“** (`maps_map`): Ort, Titel, Popup, Zoom, Stil, Theme, Höhe, Route, Standort, Vollbild,
Karten-App, Profil.

**YForm 6** (`Klxm\Maps\YForm\Location`, Nachfolger von `vector_map_location`): Textfeld mit Picker, speichert
`lat,lng`, prüft die Eingabe, zeigt in Listen einen Link zu OpenStreetMap.

```php
yield Location::new('position')->label('Ort')->pickerStyle('positron')->pickerTheme('redaxo')->pickerZoom(14)->required();
$punkt = Location::point($record->getValue('position'));   // ?Point
```

**Beliebiges Feld:** `data-vector-picker="1"` an einem `<input>` genügt (Optionen `data-vector-picker-style`,
`-theme`, `-themes`, `-zoom`, `-language`, `-button="0"`).

Wertformat des Pickers: `"51.430000,6.770000"` (Breite, Länge, sechs Nachkommastellen, Punkt als Dezimaltrenner).

## Formen zeichnen (Flächen, Linien, Kreise)

Für Liefergebiete, Einzugsgebiete oder Strecken zeichnet der Picker auch Formen. Eingeschaltet wird das mit
`data-vector-picker-shapes` (bzw. der Option `shapes`); ohne diese Option bleibt alles wie bisher (Punkt, `lat,lng`).

- **Fläche** (`polygon`): Eckpunkte per Klick setzen, mindestens drei.
- **Linie** (`line`): Punkte per Klick, mindestens zwei.
- **Kreis** (`circle`): Mittelpunkt anklicken, dann einen Punkt auf dem Rand – oder den Radius in Metern eingeben.
- **Punkt** (`point`): wie der normale Picker, aber als GeoJSON.

Punkte lassen sich auf der Karte ziehen. Ohne Maus: „Punkt in der Kartenmitte setzen“ (Karte mit den Pfeiltasten
verschieben), „Letzten Schritt zurücknehmen“, „Form löschen“ und die Liste „Punkte bearbeiten“ mit Feldern für
Breite und Länge und einem Knopf zum Entfernen je Punkt.

Gespeichert wird **ein GeoJSON-Feature**: `Polygon`, `LineString`, `Point` – ein Kreis als `Point` mit
`properties.radius` in Metern:

```json
{"type":"Feature","properties":{"radius":1500},"geometry":{"type":"Point","coordinates":[6.77,51.43]}}
```

```php
use Klxm\Maps\Form\Shape;

#[Shape('Liefergebiet', shapes: ['polygon', 'circle'])]
public string $gebiet = '';           // GeoJSON-Text; ?array liefert das Feature als Array

// YForm 6 (Spalte mediumtext)
yield \Klxm\Maps\YForm\Shape::new('gebiet')->label('Liefergebiet')->shapes('polygon', 'circle');

// beliebiges Feld
echo Maps::picker('gebiet', $wert, [], ['shapes' => 'polygon,line,circle']);
```

Anzeigen und auswerten:

```php
use Klxm\Maps\Shape;

echo Maps::map()->shape($gebiet, '#c0392b')->render();         // mehrere Aufrufe = mehrere Formen
$feature = Shape::parse($gebiet);                               // geprüft und normalisiert, sonst null
if (Shape::contains($feature, new Point(51.43, 6.77))) { … }    // liegt die Adresse im Liefergebiet?
```

Auch im HTML genügt `geojson='…'` mit dem gespeicherten Wert: Kreise (Punkt mit `radius`) zeichnet die Karte als
Fläche.

## Offline-Karten (eigene Kacheln mit PMTiles)

Eine Karte kann komplett vom eigenen Server kommen – Kacheln, Schriften und Symbole, ohne OpenFreeMap & Co. Grundlage
ist eine [PMTiles](https://docs.protomaps.com/pmtiles/)-Datei (ein Archiv mit Vektorkacheln) im Datenordner des
AddOns und der Kartenstil von [Protomaps](https://protomaps.com/).

```html
<vectormap map-style="local:duisburg" center="51.43,6.77" zoom="13"></vectormap>
<vectormap map-style="local:duisburg:grayscale"></vectormap>   <!-- Varianten: light, dark, white, grayscale, black -->
```

- `local:<name>` nutzt die lokale Karte `<name>` (Variante hell); im dunklen Modus wechselt sie selbst auf `:dark`.
  Themes (`theme="…"`, `theme-colors`) färben auch lokale Karten.
- Die lokalen Karten erscheinen in den Stil-Auswahlen von Einstellungen, Profilen, Modul und Spielwiese.
- Die Datei liefert der Endpunkt `maps_pmtiles` aus (HTTP-Range-Anfragen, starkes ETag, mit Version in der Adresse
  ein Jahr im Browser-Cache, nie komprimiert). Liegt eine Datei öffentlich auf dem eigenen Server (z. B. im
  Medienpool), geht auch `map-style="local:/media/karte.pmtiles"` – dann liefert der Webserver selbst (schneller), nur
  gleiche Herkunft ist erlaubt.
- Schriften (Noto Sans: Latein, Griechisch, Kyrillisch) und Symbole liegen im AddOn (`assets/protomaps`); seltene
  Schriftzeichen holt der Proxy bei Bedarf von `protomaps.github.io`.

**Backend-Seite „Offline-Karten“** (nur Admins):

- **Ausschnitt erstellen:** Name, Quelle (die tagesaktuelle Protomaps-Weltkarte, eine andere lokale Karte oder eine
  eigene https-Adresse), Bereich (Ort suchen, Kartenausschnitt übernehmen oder Grad eingeben) und Zoomstufen. „Größe
  prüfen“ liest nur die Verzeichnisse und meldet Kacheln und Größe; „Herunterladen“ holt dann nur die nötigen Bytes
  (HTTP-Range, nahe Bereiche zusammengefasst) und schreibt eine eigene .pmtiles-Datei. Die Arbeit läuft in kleinen
  Schritten (je wenige Sekunden pro Anfrage), mit Fortschrittsbalken, abbrechbar; Obergrenze: Einstellung
  `offline_max_mb` (Standard 2048 MB, per `#[AsMapsSettings]`).
- **Hochladen** einer fertigen .pmtiles-Datei (z. B. aus `pmtiles extract`), oder per SFTP nach
  `var/data/addons/maps/pmtiles/<name>.pmtiles` legen.
- Liste mit Größe, Zoomstufen, Bereich, Vorschau und Löschen.

Richtwerte: eine Stadt bis Zoom 15 ein paar MB bis einige 10 MB, ein Bundesland bis Zoom 14 einige 100 MB,
Deutschland bis Zoom 14 mehrere GB.

**Konsole** (ohne Zeitlimit des Webservers):

```bash
bin/console maps:offline:extract duisburg --bbox=6.6,51.33,6.94,51.56 --max-zoom=15
bin/console maps:offline:extract nrw --bbox=5.86,50.32,9.46,52.53 --max-zoom=13 --yes
# --source=https://…/datei.pmtiles oder --source=local:<name>, --min-zoom, --max-mb
```

Der Extraktor ist reines PHP (PMTiles v3: Kopf, Verzeichnisse mit Varints und gzip, Hilbert-Kachelnummern; ein
`pmtiles`-Programm wird nicht gebraucht). Lizenzen: Kartendaten © OpenStreetMap-Mitwirkende (ODbL), Protomaps-Stil und
-Kacheln BSD-3-Clause, Schriften Noto Sans (SIL Open Font License), Symbole MIT (tangrams/icons) – die Quellenangabe
auf der Karte bitte sichtbar lassen.

## JavaScript-API

```js
await VectorMaps.ready;                          // Promise, sobald die Komponente geladen ist
const pos = await VectorMaps.openPicker(input, { style: 'positron', zoom: 15 });
// → {lat, lng} oder null (abgebrochen); setzt input.value = "51.430000,6.770000"
//   und löst input/change aus (bubbles, composed)
```

Der Picker ist ein natives `<dialog>` (`showModal()`: oberste Ebene, Esc schließt, Fokus kehrt zurück).

Am Element (`document.querySelector('vectormap')`):

| Methode / Eigenschaft | Beschreibung |
|---|---|
| `map` | die `maplibregl.Map` |
| `setMarkers(liste)`, `getMarkers()` | Marker ersetzen bzw. lesen |
| `openMarker(index)` | zum Marker, auffächern, Popup öffnen (Promise) |
| `setThemeColors(hell, dunkel?)`, `setDarkMode('auto'\|'on'\|'off')`, `isDark()` | Aussehen |
| `setLanguage(lang)` | Sprache der Beschriftung |
| `reloadGeoJson()`, `rebuild()` | Daten neu laden, Karte neu aufbauen |
| `setInfoHtml()`, `showInfoWindow()`, `hideInfoWindow()`, `setInfoPosition()` | Infokasten |

Ereignisse (am Element, steigen auf): `vectormap:ready` `{map}`, `vectormap:appearance` `{dark}`,
`vectormap:markeropen` `{marker, markers}`.

Global: `VectorMaps.geocode(query)`, `parseLatLng()`, `proxyUrl(url)`, `deriveThemeColors()`,
`darkThemeColors()`, `isDarkPage()`, `pinIcons`, `pinShapes`, `maplibregl`.

Attribute können jederzeit geändert werden (`el.setAttribute('map-style', 'dark')`); die Karte übernimmt sie ohne
Neuaufbau, wo MapLibre das erlaubt.

## Karten als SVG (ohne JavaScript)

Straßenkarten und Regionen lassen sich auf dem Server als **SVG** zeichnen – ohne JavaScript, ohne Kartenbibliothek im
Browser. Gedacht für PDFs (dompdf), E-Mails, Vorschaubilder, die erst auf Klick die interaktive Karte laden, und
Seiten ohne Skripte. Der Browser spricht dabei nie mit Dritten: Die Vektorkacheln (OpenFreeMap, Schema OpenMapTiles)
holt der Server über den Proxy – mit Positivliste, Cache und Pause bei Störungen –, das fertige SVG liegt eine Woche im
AddOn-Cache.

```php
use Klxm\Maps\Maps;
use Klxm\Maps\Point;

$dom = new Point(50.941278, 6.958281);

// SVG direkt in die Seite (oder in ein PDF)
echo Maps::static($dom, 15, 800, 450, 'auto', [
    ['lat' => 50.941278, 'lng' => 6.958281, 'title' => 'Kölner Dom', 'label' => 'Kölner Dom'],
]);

// als Bild: <img> bzw. <picture> mit dunkler Fassung (prefers-color-scheme)
echo Maps::staticImage($dom, 15, 800, 450, 'auto', [$dom], ['dark' => 'auto', 'alt' => 'Lage des Doms']);

// nur die Adresse (Endpunkt maps_svg, vom Server signiert)
$url = Maps::staticUrl($dom, 15, 800, 450, 'redaxo');
```

`Maps::static(Point $center, int|float $zoom, int $width, int $height, string|array $theme = 'auto', array $markers = [], array $options = [])`

| Parameter / Option | Bedeutung |
|---|---|
| `$theme` | `auto` (Standard-Theme der Einstellungen), ein mitgeliefertes (`dark`, `redaxo`, `warm` …) oder eigenes Theme, oder Farben als Array wie bei `theme-colors` – dieselben Farben wie in der interaktiven Karte |
| `$markers` | `Point` oder `['lat', 'lng', 'title', 'label', 'color', 'url']` – `label` steht sichtbar neben dem Pin, `url` macht den Pin zum Link |
| `dark` | `true` = dunkle Fassung des Themes; `'auto'` = hell mit dunklen Farben per `prefers-color-scheme` (nur für eigenständige Dateien/Bilder – ein `<style>` im SVG) |
| `labels` | `false` = ohne Orts-, Straßen- und Gewässernamen |
| `print` | für dompdf: allgemeine Schrift (`sans-serif`), gerade Linienenden |
| `language` | Sprache der Namen (`de`, `en` …), sonst die Einstellung, sonst die Ortsnamen |
| `title` | zugänglicher Name des SVG (`<title>`) |

Gezeichnet wird ein reduzierter Druckstil: Land, Wasser, Grünflächen, Gebäude (ab Zoom 14), Straßen nach Klasse mit
Randlinie, Bahn, Grenzen, Orts-, Straßen- und Gewässernamen mit Kontrastrand, Marker und der Quellenvermerk
„OpenFreeMap © OpenMapTiles © OpenStreetMap-Mitwirkende“ (Pflicht, steht im Bild und in `<desc>`). Eine Karte mit
800 × 450 Pixeln ist rund 90–170 KB groß und in etwa 0,1 s gezeichnet (Kacheln im Cache).

**Regionen** einer Gruppe aus dem Backend (Seite Regionen) als zugängliches SVG:

```php
echo Maps::regionsSvg('deutschland');                                   // SVG
echo Maps::regionsSvg('deutschland', ['figure' => true, 'width' => 600]); // <figure> mit Liste und Quellenvermerk
echo '<img src="' . htmlspecialchars(Maps::regionsUrl('deutschland', ['print' => true])) . '" alt="Regionen">';
```

Jede Region ist ein Link mit ihrem Namen (Flächen mit eigenem Link werden eigene Links), die Namen stehen als Etikett
an der Stelle mit dem meisten Platz (Pol der Unzugänglichkeit), Flächennamen nur, wo sie hineinpassen. Ohne
`background` ist das SVG durchsichtig und passt auf helle und dunkle Seiten. Optionen: `width`, `height`, `title`,
`labels`, `place_labels`, `links`, `background` (Landfarbe des Themes), `theme`, `dark`, `print`, `figure`.

CSP: keine `style`-Attribute, kein Skript; Farben als SVG-Attribute plus Klassen (`vm-svg-region`, `vm-svg-area`,
`vm-svg-label`, `vm-f-water`, `vm-s-casing` …), die eigenes CSS überschreiben kann. Der Endpunkt `maps_svg` rendert
nur Adressen, die der Server selbst signiert hat (Schlüssel im Datenordner des AddOns), antwortet mit ETag/304 und
schickt für das SVG-Dokument eine eigene, strenge CSP.

**dompdf:** `<img src="data:image/svg+xml;base64,…">` mit `print => true` (bzw. die Bild-Adresse). php-svg-lib zeichnet
keine Kontrastränder an Texten (die Namen stehen ohne Rand, bleiben aber lesbar), kennt nur allgemeine Schriftnamen,
kein `clip-path` und kein `letter-spacing`; der Druckmodus berücksichtigt das. Drei Karten auf einer Seite brauchen
rund 0,1 s.

## Geo-Funktionen ohne Karte

`Klxm\Maps\Geo` und `Klxm\Maps\Point` – für Listen, Suche, Filter:

```php
use Klxm\Maps\Geo;

$p = Geo::parse('51.43, 6.77');                    // ?Point (auch Arrays, "lat;lng", "lat lng")
$km = Geo::distance($p, Geo::parse('51.22,6.79')); // Luftlinie (Haversine)
$box = Geo::bounds($p, 25);                        // ['south','west','north','east']
Geo::within($q, $p, 25);                           // bool

$near = Geo::nearbySql('lat', 'lng', $p, 25);      // Umkreissuche in SQL
$sql->getArray('SELECT *, ' . $near['distance'] . ' AS km FROM shops WHERE ' . $near['where'] . ' ORDER BY km', $near['params']);

$treffer = Geo::geocode('Friedrich-Wilhelm-Str. 1, Duisburg');   // list<GeoResult> (Nominatim)
$adresse = Geo::reverse($p);                                     // ?GeoResult
$route = Geo::route($p, $ziel, 'cycling');                       // ['distanceKm' => …, 'durationMin' => …] (OSRM)
```

Nominatim und OSRM werden 30 Tage zwischengespeichert; Nominatim höchstens einmal pro Sekunde und mit einem
User-Agent mit dem Namen der Website abgefragt (Nutzungsbedingungen von OSM).

## Ohne REDAXO / statische Seiten

Die Komponente läuft auch ohne PHP. Dateien aus `assets/` (installiert unter `assets/addons/maps/`):

```html
<link rel="stylesheet" href="/assets/addons/maps/maplibre/maplibre-gl.css">
<link rel="stylesheet" href="/assets/addons/maps/build/vectormaps.min.css">
<script defer src="/assets/addons/maps/build/vectormaps.min.js"></script>

<vectormap lat="51.43" lng="6.77" zoom="13"></vectormap>
```

`vectormaps.min.js` lädt `vectormaps.module.min.js`, MapLibre und den Worker selbst nach (Pfade relativ zur
eigenen Adresse). Ohne Proxy-Endpunkt lädt MapLibre Stile und Kacheln **direkt** bei den Anbietern (bitte
Datenschutzhinweis anpassen). Konfiguration per Skript vor dem Loader:

```html
<script>
window.VectorMapsConfig = {
    proxy: false,                      // oder 'https://example.org/index.php?rex-api-call=proxy&source=maps'
    lang: 'de',
    style: 'positron',
    i18n: { map_label: 'Karte' }
};
</script>
```

Ohne Server entfallen: eigene Themes aus dem Backend (`theme-colors` geht), Regionen, Profile, Adresssuche über den
eigenen Server (der Picker fragt dann Nominatim direkt bzw. über den angegebenen Proxy).

## Proxy, Datenschutz, CSP

Der Browser spricht nur mit dem eigenen Server. Abrufe bei Anbietern laufen über das Basis-AddOn
[klxm/proxy](https://github.com/KLXM/proxy) (Quelle `maps`, Verwaltung unter *System › Proxy*). Endpunkte (ApiFunctions):

| Endpunkt | Zweck |
|---|---|
| `proxy` (klxm/proxy, `source=maps`) | Stile, Kacheln, Schriften, Suche, Routen – nur Adressen der Positivliste, Cache in `var/data/addons/proxy/maps/` |
| `maps_theme` | Theme als JSON (ETag; mit `?v=` unveränderlich gecacht) |
| `maps_theme_action` | Themes speichern/löschen/importieren (Backend, Recht `maps[]`, CSRF) |
| `maps_regions` | Regionen als GeoJSON |
| `maps_geocode` | Adresssuche des Pickers (nur angemeldet) |
| `maps_profile` | Profil als JSON (für per JS erzeugte Karten) |
| `maps_source` | Orte einer Datenquelle als GeoJSON |

Aufruf: `index.php?rex-api-call=proxy&source=maps&url=…` (der alte Endpunkt `maps_proxy&target_url=…` leitet noch
weiter, ist aber veraltet). Die Adressen kommen aus `Maps::assets()` (Basis der
Website, nicht `origin + '/'`), funktionieren also auch in Unterordnern.

**Cache:** Kacheln, Schriften und Sprites gelten so lange wie „Cache-Dauer“ (Standard 30 Tage) auf dem Server und im
Browser (`immutable`, keine Rückfrage). Stile und TileJSON höchstens einen Tag, mit ETag/304. Vektorkacheln und JSON
gehen gzip-komprimiert hinaus (etwa ein Viertel kleiner). Die TileJSON wird in den Stil eingebettet – eine Runde
weniger bis zur ersten Kachel. Fällt ein Anbieter aus, gibt der Proxy die alte Fassung aus und fragt 30 Sekunden
nicht nach.

**Cache verwalten** (Seite *Cache*, nur Admins): Größe und Anzahl der Dateien, „Jetzt aufräumen“, „Cache leeren“.
Aufräumen löscht Dateien, die länger als `cache_max_age` Tage (Standard 60) nicht erneuert wurden, und – bei
`cache_max_size` in MB – die ältesten, bis der Cache darunter liegt.

**Vorfüllen:** Für Gebiete (Begrenzung West, Süd, Ost, Nord oder eine Regionengruppe) und Zoomstufen lädt der Server
Stil und Kacheln vorab über den Proxy – die Karte ist dort sofort schnell, auch wenn der Anbieter ausfällt. Höchstens
20.000 Kacheln je Gebiet; Kacheln von OpenStreetMap und das Satellitenbild nie (Nutzungsbedingungen). Schon frische
Kacheln werden übersprungen, ein abgebrochener Lauf setzt beim nächsten fort.

| Cronjob (`console cronjob:run`) | Zeitplan | Aufgabe |
|---|---|---|
| `proxy_cleanup` (klxm/proxy) | täglich 3:30 | Cache aller Quellen aufräumen (Alter, Höchstgröße, alte Temp-Dateien) |
| `maps_cache_warm` | sonntags 4:00 | alle Gebiete aus `cache_warm_areas` vorfüllen |

Welche Cronjobs laufen, steuert der Core über `REX_CRONJOBS` (z. B. `all,-maps_cache_warm`).

```bash
php bin/console proxy:stats
php bin/console proxy:clean maps [--all]
php bin/console maps:cache:warm [--bbox=6.62,51.33,6.93,51.56 --min-zoom=10 --max-zoom=14 --style=positron] [--dry-run]
```

**Positivliste erweitern:** Einstellung „Weitere Proxy-Adressen“ oder Extension Point `PROXY_SOURCE` von klxm/proxy
(`MAPS_PROXY_DOMAINS` gilt weiter):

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

**CSP:** keine Inline-Skripte, keine `style`-Attribute; die Konfiguration steht in `data-maps-*` am Loader.
Nötig sind `script-src 'self'`, `worker-src 'self' blob:`, `img-src 'self' data: blob:`, `connect-src 'self'`
(mit Proxy). Ohne Proxy zusätzlich die Hosts der Anbieter.

## Einstellungen

Backend *Karten → Einstellungen* oder im Code (gewinnt, im Backend dann gesperrt):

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

Schlüssel: `load_frontend` (bool), `default_style`, `default_theme`, `language`, `proxy_extra_domains` (Liste),
`cache_ttl` (Tage, 1–365), `cache_max_age` (Tage), `cache_max_size` (MB, 0 = keine Grenze), `cache_warm_areas` (Liste:
`name`, `bbox` [West, Süd, Ost, Nord], `minzoom`, `maxzoom`, `style`).

## Backend-Seiten

![Spielwiese: Karte zusammenstellen, Code kopieren](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/backend-playground.png)

![Theme-Editor mit Live-Vorschau im dunklen Backend](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/backend-theme-editor-dark.png)

![Regionen: Gebiete suchen und als Fläche übernehmen](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/backend-regions-dark.png)

![Profile: mitgelieferte, gespeicherte und Profile aus Code](https://raw.githubusercontent.com/KLXM/maps/assets/screenshots/backend-profiles.png)


- **Spielwiese:** Karte zusammenstellen, HTML- und PHP-Code kopieren, Beispiele.
- **Themes:** Theme-Editor mit Live-Vorschau.
- **Regionen:** Gebiete suchen (OSM-Grenzen), zu Gruppen zusammenfassen, einfärben.
- **Profile** (Admins): Profil-Baukasten mit Vorschau und PHP-Export.
- **Datenquellen** (Admins): Orte aus YForm-Tabellen, Quellen aus dem Code ansehen.
- **Cache** (Admins): Größe, aufräumen, leeren, Gebiete vorfüllen.
- **Offline-Karten** (Admins): lokale PMTiles-Karten erstellen, hochladen, ansehen, löschen.
- **Einstellungen:** Standards, Proxy-Adressen, Cache-Dauer.

Recht: `maps[]`.

## Umstieg von vector_maps

| vector_maps (REDAXO 5) | Maps (REDAXO 6) |
|---|---|
| `<vectormap …>`-Attribute | unverändert |
| `index.php?rex-api-call=vector_maps_proxy` | `index.php?rex-api-call=proxy&source=maps&url=…` (ebenso `maps_theme`, `maps_regions`, `maps_geocode`) |
| `PickerWidget::factory()` | `Maps::pickerAttributes()` / Formularfeld `#[Location]` |
| YForm `vector_map_location` | `Klxm\Maps\YForm\Location` (Werte bleiben `lat,lng`) |
| Builder-Element „Vector Map“ | Modul „Karte“ bzw. Element von fluid plus |
| Theme-Export (JSON) | im Theme-Editor importieren |
| Extension Point `VECTOR_MAPS_PROXY_DOMAINS` | `MAPS_PROXY_DOMAINS` |
| globale `vm…`-Funktionen | weiter vorhanden, besser `window.VectorMaps` |

Neu: Gruppierung ist ab 50 Markern Standard (`cluster="off"` schaltet ab); Marker werden als Kartenebene gezeichnet
(HTML-Pins mit `html` gehen weiter).

## Entwicklung

```bash
cd build
npm ci
npm run build      # assets/build/*.min.js und *.min.css
npm run vendor     # MapLibre und PMTiles nach assets/maplibre, Protomaps-Stil als ES-Modul (protomaps.js),
                   # Protomaps-Symbole und -Schriften nach assets/protomaps; schreibt VERSION.txt
npm run check      # Fehler, wenn Minifizierung oder VERSION.txt nicht zum Stand passen
npm test           # JS-Tests (build/test)
```

PHP-Tests ohne REDAXO: `phpunit -c phpunit.dist.xml` (prüft u. a. Positivliste, Maskierung, Builder, Geo,
Einstellungen, Profile und dass jeder Sprachschlüssel in beiden Sprachdateien steht). Die GitHub-Action
`checks.yml` führt Lint, PHPUnit, `build.mjs --check`, den Abgleich von VERSION.txt und die JS-Tests aus; Dependabot
meldet neue MapLibre-Versionen monatlich.

Neue MapLibre-Version: Version in `build/package.json` anheben, `npm install && npm run vendor && npm run build`.

## Lizenz

MIT. Karten © OpenStreetMap-Mitwirkende, OpenFreeMap, VersaTiles, basemap.de (BKG), Esri, Protomaps.

Mitgeliefert: MapLibre GL JS (BSD-3-Clause), PMTiles und Protomaps basemaps (BSD-3-Clause), Noto Sans
(SIL Open Font License, `assets/protomaps/fonts/OFL.txt`), Protomaps-Symbole (MIT, nach tangrams/icons).
