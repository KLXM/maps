# Changelog

## 1.0.0-beta.11 – unveröffentlicht

- Dunkle Karten deutlich besser erkennbar: Fast schwarzes Land (etwa der Seitenhintergrund eines dunklen Designs) wird
  leicht aufgehellt (mindestens ≈ `#22252b`), damit sich die Karte von der Seite abhebt. Straßen sind klar heller als
  Land und Gebäude, Hauptstraßen heller als Nebenstraßen (Kontrast zum Land etwa 4,6:1 bzw. 2,2:1 statt 2,1:1 bzw.
  1,4:1), Gewässer und Grünflächen heben sich ab, Beschriftungen bleiben über 4,5:1. Gilt für abgeleitete dunkle
  Fassungen (`theme-colors-dark`, „Passend zur Website“, dunkles Gegenstück eigener Themes) und für die SVG-Karten.
- Mitgeliefertes Theme `dark` überarbeitet (Straßen, Wasser und Grün waren kaum vom Land zu unterscheiden).
- Mitgelieferte helle Themes (`redaxo`, `bright`, `warm`, `mono`) behalten im dunklen Modus ihre Akzentfarbe (Route,
  Marker) statt alle zum Theme `dark` zu werden.
- Straßennummern-Schilder (B 55, L 100 …) behalten ihre dunkle Schrift – im dunklen Modus war helle Schrift auf dem
  hellen Schild unlesbar.
- Schraffierte Flächen (Fußgängerzonen, Feuchtgebiete) blenden im dunklen Modus nicht mehr.
- Gruppen (Cluster) verdrängen die Ortsnamen darunter, statt dass die Zahl über dem Namen steht.
- Scrollschutz für alle Karten, standardmäßig an: Die Seite scrollt über Karten hinweg, zum Zoomen Strg bzw. ⌘ +
  Mausrad, auf Touch-Geräten bewegen zwei Finger die Karte; ein Hinweis in der Sprache der Seite zeigt es (hell und
  dunkel passend). Im Vollbild gilt er nicht. Abschalten je Karte mit `scroll-protection="off"`
  (`MapBuilder::scrollProtection(false)`, Profil: „Ohne Scrollschutz“) oder für die ganze Website in den
  Einstellungen (*Scrollschutz*, auch per `#[AsMapsSettings]` mit `scroll_protection`).

## 1.0.0-beta.10 – 2026-12-23

- An den REDAXO-Core angepasst (#6906, typisierte Extension Points für Start, Ausgabe und Sitzung): Karten auf der Website hängen an `ResponseOutputFilter`. **Verlangt** REDAXO-Core 6.x ab #6906.

## 1.0.0-beta.9 – 2026-12-23

- An den REDAXO-Core angepasst (#6892, typisierte Extension Points des Backend-Layouts): Picker und Karten im Backend hängen an `BackendPageChecked`. **Verlangt** REDAXO-Core 6.x ab #6892.
- Proxy über das neue Basis-AddOn **klxm/proxy** (Quelle `maps`): Positivliste, Cache, ETag/304, gzip, Pause bei Störungen und Aufräumen liegen jetzt dort; die Verwaltung aller Quellen steht unter *System › Proxy*. Endpunkt `index.php?rex-api-call=proxy&source=maps&url=…`; `maps_proxy&target_url=…` funktioniert noch, ist aber veraltet.
- Konsole: `proxy:stats` und `proxy:clean maps` ersetzen `maps:cache:stats` und `maps:cache:clean`; der Cronjob `proxy_cleanup` ersetzt `maps_cache_cleanup`. `maps:cache:warm` bleibt.
- Positivliste erweitern jetzt auch über den Extension Point `PROXY_SOURCE` (`MAPS_PROXY_DOMAINS` gilt weiter).
- Adresssuche (Nominatim) wird 30 Tage gecacht, höchstens eine Anfrage pro Sekunde.
- Der Cache liegt jetzt in `var/data/addons/proxy/maps/`; der alte Ordner `var/data/addons/maps/proxy/` kann gelöscht werden.
- **Verlangt** klxm/proxy.

## 1.0.0-beta.8 – 2026-12-16

- ETag der Endpunkte für Themes, Profile, Datenquellen, Regionen und SVG-Karten über den Core (`Response::sendEtag()`): Seit REDAXO-Core #6868 vergleicht er schwach und nimmt Listen – auch mit `W/"…"`, wenn der Webserver komprimiert. Die Antwort 304 behält dabei Cache-Control und die übrigen Kopfzeilen. Nur Proxy-Cache und PMTiles (Datei-ETag, Bereiche, `If-Range`) vergleichen weiter selbst, weil der Vergleich des Cores nicht öffentlich ist.
- Fehlerantworten (z. B. „nicht gefunden“) senden kein ETag mehr.
- **Verlangt** REDAXO-Core 6.x ab #6868 (Merge vom 15.12.2026).

## 1.0.0-beta.7 – 2026-12-12

- Backend: Beschriftungen stehen im Core jetzt immer über den Feldern (REDAXO-Core #6871) – die eigene Umstellung auf `data-layout="vertical"` in Demo und Themes entfällt.

## 1.0.0-beta.6 – 2026-12-12

- Behoben: Suche oder Filter über viele Orte warfen „Cannot read properties of undefined (reading 'map')“ – die Bedienelemente für die Tastatur wurden aus noch nicht aktualisierten Kartendaten gebaut. Sie warten jetzt auf die neuen Daten.
- Kachel-Cache des Proxys liegt jetzt im Datenordner des AddOns statt im Cache-Ordner: „Cache löschen“ und Deploys leeren ihn nicht mehr, vorgefüllte Gebiete bleiben. Aufgeräumt wird über die Seite „Cache“, den Cronjob und `maps:cache:clean`.
- Karten als SVG ohne JavaScript: `Maps::static()` zeichnet eine Straßenkarte auf dem Server (Vektorkacheln von
  OpenFreeMap über den Proxy-Cache, Farben aus den Themes, hell und dunkel, Marker mit Beschriftung, Orts-, Straßen-
  und Gewässernamen, Quellenvermerk); `Maps::staticImage()` / `staticUrl()` liefern sie als Bild über den neuen
  Endpunkt `maps_svg` (nur vom Server signierte Adressen, ETag, Cache). `Maps::regionsSvg()` / `regionsUrl()` zeigen
  eine Regionen-Gruppe als zugängliches SVG (Regionen als Links, Namen, Liste als Alternative). Für PDFs mit dompdf
  gibt es einen Druckmodus (`print`).
- Filter und Suche über die Orte: `marker-search` (Suchfeld über Titel, Adresse, Kategorie und Popup-Text),
  `marker-filter` (Schalter je Kategorie, gleicher Zustand wie die Legende) und `marker-near` („In meiner Nähe“:
  Standort aus dem Browser ohne Serveranfrage, Liste nach Entfernung sortiert mit Entfernungsangaben). Wirkt auf
  Marker, Gruppen (Cluster), Legende und Liste zugleich; Ergebnisse werden für Screenreader angesagt.
- Barrierefreiheit: automatische Textalternative der Orte für Screenreader (Titel, Adresse oder Koordinaten, Link;
  `text-alternative="visible|off"`), Pfeiltasten sowie Pos1/Ende zwischen den Orten auf der Karte und zwischen
  aufgefächerten Orten, Live-Region für per Maus geöffnete Popups.
- Export: `export="png"` speichert die Karte als Bild mit Quellenangabe (`export-position`, `export-filename`).
  Druckansicht: Die Karte wird als Bild gedruckt, Knöpfe und Suchfelder entfallen, Liste und Quellenangabe bleiben.
- PHP-Builder: `markerFilter()`, `markerSearch()`, `markerNear()`, `textAlternative()`, `export()`.
- **Orte aus Datensätzen (Datenquellen):** Marker direkt aus einer Tabelle, z. B. einer YForm-Tabelle – mit Zuordnung von Ort (`Breite,Länge` oder zwei Zahlenfelder), Titel, Beschreibung, Bild (Media-Manager-Typ), Link (URL, Artikel oder Muster wie `/filialen/{id}/`), Kategorie und „nur online“. Quellen kommen aus dem Code (`#[AsMapsSource]` + `MapsSource`/`MapsSourceBuilder`) oder von der neuen Backend-Seite *Datenquellen* (nur Admins, YForm-Tabellen). Verwenden als `<vectormap source="stores">`, `Maps::map()->source('stores')`, in Profilen (`$p->source('stores')`) und im Modul „Karte“ (*Orte aus Datenquelle*; der Ort des Moduls ist jetzt optional). Der neue Endpunkt `maps_source` liefert GeoJSON mit ETag; öffentlich werden nur die zugeordneten Felder, alles maskiert, Tabellen mit Zugangsdaten des Cores sind gesperrt.
- **Seite „Cache“** (nur Admins) statt des Cache-Bereichs der Einstellungen: Größe, Anzahl und älteste Datei, „Jetzt aufräumen“ und „Cache leeren“. Neue Einstellungen `cache_max_age` (Tage, Standard 60 – gilt auch für das Aufräumen nebenbei im Proxy) und `cache_max_size` (MB).
- **Vorfüllen:** Kacheln eines Gebiets (Begrenzung oder Regionengruppe, Zoomstufen, Kartenstil) vorab in den Proxy-Cache laden – über Positivliste und Ausfallpause des Proxys, höchstens 20.000 Kacheln je Gebiet, nie von OpenStreetMap oder dem Satellitenbild. Gebiete speichert die Seite „Cache“ (Einstellung `cache_warm_areas`, auch per `#[AsMapsSettings]`).
- **Cronjobs** (Core-Cronjobs, `console cronjob:run`): `maps_cache_cleanup` (täglich) räumt den Cache auf, `maps_cache_warm` (wöchentlich) füllt die gespeicherten Gebiete vor.
- **Konsole:** `maps:cache:stats`, `maps:cache:clean` (`--max-age`, `--max-size`, `--all`), `maps:cache:warm` (`--bbox`, `--min-zoom`, `--max-zoom`, `--style`, `--dry-run`).
- Offline-Karten: `map-style="local:<name>"` zeigt eine PMTiles-Datei vom eigenen Server mit dem Kartenstil von Protomaps (Varianten `:dark`, `:white`, `:grayscale`, `:black`; im dunklen Modus automatisch `:dark`; Themes färben auch lokale Karten). Kacheln, Schriften und Symbole kommen vom eigenen Server: Endpunkt `maps_pmtiles` mit HTTP-Range, starkem ETag und langem Browser-Cache, Schriften (Noto Sans, Latein/Griechisch/Kyrillisch) und Symbole als Assets; seltene Schriftzeichen über den Proxy (neu in der Positivliste: `protomaps.github.io/basemaps-assets/`). Auch `local:/media/karte.pmtiles` (Datei des eigenen Hosts).
- Neue Backend-Seite „Offline-Karten“ (nur Admins): Ausschnitt aus der tagesaktuellen Protomaps-Weltkarte erstellen – Bereich per Ortssuche, Kartenausschnitt oder Gradangaben, Zoomstufen, Größe prüfen, dann in kleinen Schritten herunterladen (nur die nötigen Bytes per HTTP-Range, Fortschritt, Abbrechen, Obergrenze `offline_max_mb`). Dazu Hochladen fertiger .pmtiles-Dateien, Vorschau und Löschen. Konsole: `bin/console maps:offline:extract`.
- PMTiles v3 in PHP (`Klxm\Maps\PmTiles\…`): Kopf, Verzeichnisse, Hilbert-Kachelnummern, Lesen, Schreiben und Ausschneiden – ohne externes Programm.
- Picker zeichnet Formen: mit `data-vector-picker-shapes="polygon,line,circle,point"` (Option `shapes`) Flächen, Linien, Kreise (Mittelpunkt + Radius) und Punkte, gespeichert als GeoJSON-Feature (Kreis = Punkt mit `properties.radius` in Metern). Punkte ziehen, Liste mit Feldern für Breite/Länge, „Punkt in der Kartenmitte setzen“, Zurücknehmen, Löschen – auch ohne Maus bedienbar. Ohne die Option bleibt der Picker unverändert (`lat,lng`).
- Neue Formularfelder `#[Shape]` (Core-Formulare) und `Klxm\Maps\YForm\Shape`, Hilfsklasse `Klxm\Maps\Shape` (`parse`, `contains` für Liefergebiete), Builder `->shape()`. Karten zeichnen Kreise aus GeoJSON (Punkt mit `radius`) als Fläche.
- Adresssuche liefert zusätzlich den Bereich des Orts (`bounds`).
- PHPUnit nutzt die Quellen des Checkouts auch dann, wenn das AddOn im Projekt installiert ist.

## 1.0.0-beta.5 – 2026-12-11

- Browser-Cache: Proxy und die Endpunkte für Themes, Regionen und Profile antworten auch dann mit „304 Not Modified“, wenn der Webserver beim Komprimieren schwache ETags (`W/"…"`) setzt oder der Browser mehrere ETags schickt. Vergleich nach RFC 9110 wie im REDAXO-Core (redaxo/core#6868).

## 1.0.0-beta.4 – 2026-12-11

- Vollbild-Knopf sitzt in derselben Gruppe wie Zoom und Kompass (ein Rahmen, gleiche Trennlinien) statt als eigene Box darunter; das Symbol ist mittig und so groß wie Plus und Minus. Steht er in einer anderen Ecke (`fullscreen-position`), bleibt er eine eigene Gruppe.

## 1.0.0-beta.3 – 2026-12-11

- Vollbild-Knopf: gleich groß wie die Zoom-Knöpfe darüber und im dunklen Modus nicht mehr hell (der Filter für die Symbole von MapLibre traf auch ihn).
- Popups bleiben ganz in der Karte: Öffnet sich ein Popup am Rand (z. B. „3 Orte an dieser Adresse“), verschiebt sich die Karte, bis es vollständig zu sehen ist. Lange Listen mehrerer Orte scrollen im Popup und passen sich der Höhe der Karte an.

## 1.0.0-beta.2 – 2026-12-11

- Knopf „In Karten-App öffnen“ bzw. „Route planen“ auf der Karte: Die Beschriftung war auf 29 px Breite gequetscht (Vorgabe von MapLibre für Knöpfe in Steuergruppen). Er ist jetzt so breit wie sein Text.

## 1.0.0-beta.1 – 2026-12-11

Erste Fassung für REDAXO 6, Nachfolger von vector_maps (REDAXO 5).

- Komponente `<vectormap>`/`<vector-map>` mit MapLibre GL 6 (ES-Modul, klassischer Loader), CSP-tauglich ohne
  Inline-Skript; Konfiguration über `data-maps-*` am Loader oder `window.VectorMapsConfig`.
- Ohne Server-Endpunkte (statische Seiten) lädt die Karte direkt bei den Anbietern.
- Proxy als ApiFunction `maps_proxy` mit Positivliste (Einstellung und Extension Point `MAPS_PROXY_DOMAINS`),
  Kacheln `immutable`, Stile mit ETag/304, gzip, eingebettete TileJSON; weitere Endpunkte `maps_theme`,
  `maps_theme_action`, `maps_regions`, `maps_geocode`, `maps_profile`.
- PHP-API `Klxm\Maps\Maps` (`tag`, `map`, `styles`, `themes`, `geocode`, `pickerAttributes`, `assets`) und
  Builder `Maps::map()->center()->zoom()->marker()->route()->render()`.
- Geo-Funktionen ohne Karte: `Klxm\Maps\Geo` (parse, distance, bounds, within, nearbySql, geocode, reverse, route)
  und `Klxm\Maps\Point`.
- Koordinaten-Picker als natives `<dialog>`, `VectorMaps.openPicker()` und `VectorMaps.ready`; Wert
  `"51.430000,6.770000"`.
- Core-Formularfeld `#[Location]`, Modul „Karte“, YForm-Feld `Klxm\Maps\YForm\Location` (YForm optional).
- Themes aus Website-Farben (`theme-colors`, `theme-colors-dark`, `Theme::derive()`), dunkler Modus, geprüft mit
  axe-core (WCAG 2.2 AA).
- Viele Marker: Gruppierung ab 50, Auffächern bei gleicher Adresse, Liste der Orte, Marker als Kartenebene.
- Eigene Pin-Symbole (Formen, Farben, mitgelieferte Symbole, SVG aus dem Medienpool), Kategorien mit Legende.
- Externes GeoJSON mit Zuordnung der Eigenschaften, Filtern und Aktualisierung.
- Profile als Klassen (`#[AsMapsProfile]`), im Backend zusammenklickbar und als PHP-Klasse exportierbar.
- Einstellungen im Code (`#[AsMapsSettings]`) oder im Backend.
- Backend: Spielwiese, Theme-Editor, Regionen, Profile, Einstellungen – nur mit Komponenten des Cores.
- Build mit esbuild (`build/`), PHPUnit- und Node-Tests, GitHub-Action `checks.yml`, Dependabot.
- Entfallen gegenüber vector_maps: Builder-Element (ersetzt durch Modul bzw. fluid plus), BackendHero.
