# AGENTS.md – Regeln für Beiträge (Menschen und KI)

**klxm/maps** – Vektorkarten für REDAXO 6 (MapLibre GL), Nachfolger von vector_maps (REDAXO 5).

## Aufbau

- `src/MapsAddon.php` – Boot: Recht `maps[]`, Ausgabefilter (Frontend), Assets im Backend, Seiten, Einstellungen.
- `src/Maps.php` – öffentliche API (`tag`, `map`, `assets`, `pickerAttributes` …), Ausgabefilter, Endpunkt-URLs.
- `src/MapBuilder.php` – Builder; `src/Profile/`, `src/AsMapsProfile.php`, `src/MapsProfile*.php` – Profile.
- `src/MapsProxySource.php` (Quelle `maps` für klxm/proxy), `src/ProxyRules.php` (Positivliste, Lebensdauer,
  Stil-Bereinigung), `src/Http.php` (User-Agent, Schreiben); `src/Api/` – ApiFunctions `maps_*`.
- `src/Geo.php`, `src/Point.php`, `src/GeoResult.php` – Geo-Funktionen ohne Karte.
- `src/Theme.php`, `src/ThemeManager.php`, `src/RegionGroupManager.php` – Themes und Regionen (Daten im AddOn-Datenordner).
- `src/Source/`, `src/AsMapsSource.php`, `src/MapsSource*.php` – Datenquellen (Orte aus Tabellen), Endpunkt `maps_source`.
- `src/Svg/` – Karten als SVG vom Server (MVT-Decoder, Geometrie, Straßenkarte, Regionen), Endpunkt `maps_svg`.
- `src/Cache/` – Vorfüllen (Kachelmathe), Cronjob; `src/Command/` – Konsole `maps:cache:warm`. Cache, Aufräumen und
  Statistik macht klxm/proxy (`proxy:stats`, `proxy:clean maps`).
- `src/Form/`, `src/Module/`, `src/YForm/` – Formularfeld, Modul „Karte“, YForm-Feld (YForm optional, `class_exists`-Wache).
- `assets/build/vectormaps.js` (Loader) + `vectormaps.module.js` (Komponente), Backend-Skripte je Seite;
  `assets/maplibre/` – MapLibre und PMTiles (nur über `npm run vendor`).
- `build/` – esbuild, Node-Tests (`build/test`); `tests/` – PHPUnit ohne REDAXO.

## Regeln

- Texte nur über `lang/de_de.lang` und `lang/en_gb.lang` (beide pflegen; `LangTest` prüft das). JS-Texte: Schlüssel
  `maps_js_*`, werden automatisch an die Komponente gegeben.
- Code-Kommentare und Commits englisch, CHANGELOG/README deutsch (README.en.md englisch).
- Keine Inline-Skripte, keine `style`-Attribute im Markup (Backend-CSP); Backend nur mit Komponenten des Cores.
- Jede neue Option der Komponente ist ein Attribut am Element (JSON bei Struktur) und im Kopf von
  `vectormaps.module.js` dokumentiert – dann funktioniert sie auch in Profilen und im Builder (`attr()`).
- Proxy: neue Hosts nur mit Begründung in die Positivliste; nie Weiterleitungen auf fremde Hosts folgen.
- Nach Änderungen an `assets/build/*.js|css`: `cd build && npm run build`; MapLibre nur über `package.json` + `npm run vendor`.
- Tags nie verschieben, Version hochzählen (`1.0.0-beta.N`), Release nur mit Freigabe, Text aus CHANGELOG.
- README: Hinweis „Kompatibel mit fluid“; GitHub-Beschreibung beginnt mit „REDAXO 6 AddOn :: “.

## Prüfen vor dem Commit

- `php -l` (PHP 8.5) auf geänderte Dateien, `phpunit -c phpunit.dist.xml`.
- `cd build && npm run check && npm test`.
- Frontend: Karte, Themewechsel, Picker, Konsole ohne Fehler, nur eigener Host im Netzwerk; Backend-Seiten einmal
  aufrufen, hell und dunkel.
