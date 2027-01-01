/*
 * maps – the map component (ES module; MapLibre GL JS 6 only ships as ES module).
 * Loaded by the classic loader vectormaps.js (dynamic import()), so every way of including it works; a direct
 * <script type="module"> works as well. The MapLibre worker (maplibre-gl-worker.js) sits next to MapLibre and is set
 * via setWorkerUrl(). MapLibre is shipped as .js instead of .mjs because many servers send .mjs with a wrong MIME type.
 *
 * =====================================================================================================================
 * Element API (<vector-map> / <vectormap>)
 * =====================================================================================================================
 * Attributes (selection – the full list is in the README):
 *   theme-colors='{"land":"#f4f1ea","accent":"#c0392b"}'   inline theme, missing keys are derived (vmDeriveThemeColors)
 *   theme-colors-dark='{…}'    inline theme for dark pages; without it a dark variant is derived from theme-colors
 *   dark-mode="auto|on|off"    follow the page (default), always dark, never dark
 *   aria-label="…"             accessible name of the map region (default: i18n map_label)
 *   markers='[{…}]'            markers (JSON array), fields of a marker:
 *       lat, lng               position (required)
 *       title                  plain text: accessible name, list entry, popup heading
 *       popup                  HTML of the popup (otherwise title + address + url)
 *       url, address, id       link, address line, own id
 *       category               key of a rule in categories (colours/icon/shape come from there unless set here)
 *       shape                  pin (default) | drop | circle | square | diamond | none (= the icon alone)
 *       icon                   bundled icon name (list: VM_PIN_ICONS / assets/icons/pins/*.svg), an image URL
 *                              (SVG/PNG; same origin directly, e.g. /media/x.svg or an addon asset, other hosts
 *                              through the proxy; SVG currentColor is replaced by icon_color), or 1–2 characters
 *                              (letter, emoji). Legacy: an icon URL without shape/category = the image alone
 *       color, stroke, icon_color   fill, outline, icon colour (#hex or CSS colour name); empty = theme accent,
 *                              ring (white/dark) and a readable colour on the fill – light/dark aware
 *       size                   height in px (12–96, keeps the shape's proportions) or legacy [width, height]
 *       anchor                 anchor of shape "none" and of html pins: bottom (default) | center | top | left | right
 *       html                   custom pin from HTML (DOM element, not clustered while visible)
 *   categories='{"shop":{"label":"Geschäfte","color":"#c0392b","icon":"shop","shape":"pin","stroke":"","icon_color":"",
 *                "size":36},"*":{…default rule…}}'   rules per marker category; marker fields win over the rule
 *   legend                     legend of the categories below the map: symbol, label, count and a checkbox each that
 *                              shows/hides the category (markers, list); legend="static" = without checkboxes;
 *                              entries: the rules in their order (only categories that occur), then markers
 *                              without a rule (i18n category_other, symbol of the "*" rule)
 *   legend-position="below"    below (default, follows the page colours) | top-left | top-right | bottom-left |
 *                              bottom-right (overlay on the map, follows the map scheme)
 *   cluster                    cluster always; cluster="off" never; cluster="100" from 100 markers on
 *                              (default: from 50 markers on)
 *   marker-list                accessible list of all markers below the map, kept in sync (click → map + popup)
 *   marker-filter              category toggles (buttons with symbol and count) above the list; shares the state with
 *                              the legend toggles
 *   marker-search              text search over title, address, category and popup text (all words, case and accents
 *                              ignored); filters markers, clusters, legend counts stay; marker-search-placeholder="…"
 *   marker-near                button "near me": browser geolocation (no request to a server), sorts the marker list by
 *                              distance and shows the distances, fits the view to the position and the nearest places
 *   text-alternative="sr|visible|off"   list of the places (title, category, address or coordinates, link) after the
 *                              map: sr (default; visually hidden, for screen readers), visible, off. Without the
 *                              attribute it is off when marker-list is set (the list already is the alternative)
 *   export="png"               button "save map as image": PNG with the attribution bar (export-position, export-filename)
 *                              Keyboard on the map: Tab reaches the places, arrow keys/Home/End move between them, Enter
 *                              opens the popup (focus inside), Esc closes it and returns the focus; popups opened by
 *                              mouse are announced in a live region. Printing replaces the WebGL canvas with a copy.
 *
 *   geojson="URL or inline JSON"   GeoJSON source. Same-origin URLs (relative, /media/…) are fetched directly, other
 *                              hosts through the proxy (PHP whitelist). Points (Point/MultiPoint) become markers
 *                              (clustering, spiderfy, legend, marker list); polygons and lines are layers.
 *     Circles: a Point with a numeric properties.radius (metres) is drawn as a circular area (shapes of the picker).
 *     geojson-color, geojson-opacity   colour/opacity of polygons and lines (geojson-color also colours the points)
 *     geojson-popup="prop"     property with the popup HTML (otherwise a table of all properties)
 *     geojson-map='{"title":"name","popup":"<strong>{name}</strong><br>{street}","url":"website",
 *                   "category":"type","color":"…","icon":"…","shape":"…","stroke":"…","icon_color":"…",
 *                   "size":"…","address":"{street}, {city}","id":"osm_id"}'
 *                              property mapping of points: each value is a property name (dotted paths allowed,
 *                              "address.city") or a template with {prop} placeholders. Placeholders are escaped;
 *                              {{prop}} inserts raw HTML (only in popup). popup applies to polygons/lines as well.
 *     geojson-filter='{"type":["shop","cafe"],"open":true,"!hidden":true}'   features to keep: equals, array = one
 *                              of, "!prop" = not; all keys must match (values compare as strings)
 *     geojson-refresh="60"     reload every n seconds (min. 5), paused while the tab is hidden; open popups,
 *                              fanned-out or focused markers delay the update until they close
 *   geojson-sources='[{"url":"/media/shops.geojson","map":{…},"filter":{…},"refresh":60,"popup":"prop",
 *                     "color":"#2b7095","opacity":0.3,"marker":{"category":"shop","color":"…","icon":"…",
 *                     "shape":"…","stroke":"…","icon_color":"…","size":28}},{"data":{…inline GeoJSON…}}]'
 *                              more sources (each like geojson; "marker" = defaults of its points, below the
 *                              category rules and the mapped fields)
 *
 * Element methods (available once the element is initialized):
 *   el.setMarkers(markers)              replace the markers (array as in the markers attribute)
 *   el.getMarkers()                     normalized markers [{index,lat,lng,title,popup,color,…}]
 *   el.openMarker(index)                show a marker (zoom in, fan out close neighbours, open its popup);
 *                                       returns a Promise<boolean> (false: unknown or hidden by legend/filter/search)
 *   el.rebuild()                        build the map again from the current attributes (also VectorMaps.rebuild(el))
 *   el.reloadGeoJson()                  load the GeoJSON sources again
 *   el.setThemeColors(light, dark?)     set inline theme colours (objects or null)
 *   el.setDarkMode('auto'|'on'|'off')
 *   el.isDark()                         whether the map currently uses its dark appearance
 *   el.setLanguage(lang)                language of the map labels
 *   el.setInfoHtml(html) / showInfoWindow() / hideInfoWindow() / setInfoPosition(pos)
 *   el.map                              the maplibregl.Map (after the map was built)
 *
 * Events (bubbling, on the element):
 *   vectormap:ready         detail {map}           map built and style loaded
 *   vectormap:appearance    detail {dark}          the map switched between light and dark
 *   vectormap:markeropen    detail {marker, markers}  popup of a marker (or a stack of markers) opened
 *
 * Picker (input[data-vector-picker="1"], Maps::pickerAttributes()): data-vector-picker-style, -theme, -themes, -zoom,
 *   -language, -button="0", -profile; data-vector-picker-shapes="polygon,line,circle,point" switches to drawing: the
 *   value is one GeoJSON Feature (Polygon, LineString, Point; circle = Point + properties.radius in metres), edited with
 *   clicks, draggable handles and an accessible point list (latitude/longitude fields, undo, clear, "set a point at
 *   the map centre"). Without it the value stays "lat,lng".
 *
 * Global API (window.VectorMaps, resolved with VectorMaps.ready / event "vectormaps:ready"):
 *   openPicker(input, options) → Promise<{lat,lng}|Feature|null> (options.shapes: see above), geocode(query, limit)
 *   → [{label, lat, lng, bounds?}], parseLatLng(value), proxyUrl(url),
 *   rebuild(el), pinIcons (names of the bundled icons), pinShapes,
 *   config (loader), deriveThemeColors(partial), darkThemeColors(light), isDarkPage(), maplibregl,
 *   plus the former globals (vmProxyUrl, vmApplyTheme, vmLoadAndApplyTheme, VM_BUILT_IN_THEMES …).
 * =====================================================================================================================
 */
import * as maplibregl from '../maplibre/maplibre-gl.js';

// MapLibre would look for "maplibre-gl-worker.mjs" next to itself. Same ?v= version as this module.
if (!maplibregl.getWorkerUrl()) {
    const vmWorkerUrl = new URL('../maplibre/maplibre-gl-worker.js', import.meta.url);
    vmWorkerUrl.search = new URL(import.meta.url).search;
    maplibregl.setWorkerUrl(vmWorkerUrl.href);
}

if (!window.maplibregl) window.maplibregl = maplibregl;

/* ---------- Configuration (data attributes of the loader script, see vectormaps.js) ---------- */

const VM_DEFAULT_I18N = {
    picker_button: 'Karte',
    picker_title: 'Ort wählen',
    search_placeholder: 'Adresse suchen …',
    search: 'Suchen',
    locate: 'Mein Standort',
    locate_unsupported: 'Der Browser kann den Standort nicht ermitteln.',
    locate_failed: 'Der Standort konnte nicht ermittelt werden.',
    close: 'Schließen',
    confirm: 'Übernehmen',
    theme: 'Theme',
    no_theme: 'Kein Theme',
    theme_vector_only: 'Themes wirken nur auf Vektorstile',
    style: 'Kartenstil',
    style_satellite: 'Satellit',
    buildings_3d: '3D',
    suggestions: 'Vorschläge',
    suggestions_count: '{count} Vorschläge, mit den Pfeiltasten auswählen',
    no_results: 'Keine Treffer',

    // map
    map_label: 'Karte',
    map_label_n: 'Karte {n}',
    map_canvas: 'Kartenansicht – mit den Pfeiltasten verschieben, mit Plus und Minus zoomen',
    map_error: 'Die Karte konnte nicht geladen werden.',
    map_error_webgl: 'Die Karte kann in diesem Browser nicht angezeigt werden (WebGL2 wird benötigt).',
    zoom_in: 'Vergrößern',
    zoom_out: 'Verkleinern',
    reset_bearing: 'Nach Norden ausrichten',
    attribution: 'Quellenangaben ein- oder ausblenden',
    fullscreen: 'Vollbild',
    fullscreen_exit: 'Vollbild beenden',
    scroll_zoom_hint: 'Zum Zoomen Strg + Mausrad verwenden',
    scroll_zoom_hint_mac: 'Zum Zoomen ⌘ + Mausrad verwenden',
    touch_pan_hint: 'Mit zwei Fingern die Karte bewegen',
    popup_close: 'Popup schließen',
    marker: 'Ort',
    info_close: 'Infobox schließen',
    locate_me: 'Meinen Standort anzeigen',
    your_location: 'Ihr Standort',
    satellite: 'Satellitenbild',

    // markers
    marker_fallback: 'Ort {n}',
    cluster_label: '{count} Orte – vergrößern',
    stack_label: '{count} Orte an dieser Adresse',
    spider_label: '{count} Orte, aufgefächert – Esc schließt',
    marker_list: 'Orte auf der Karte',
    marker_list_count: '{count} Orte',
    website: 'Website',
    legend: 'Legende',
    legend_item: '{label} ({count})',
    legend_status: '{count} von {total} Orten sichtbar',
    category_other: 'Sonstige',
    popup_label: 'Details',

    // filter, search, near me, text alternative, export
    marker_tools: 'Orte filtern',
    marker_filter: 'Nach Kategorie filtern',
    marker_search: 'Orte durchsuchen',
    marker_search_placeholder: 'Name oder Adresse …',
    marker_search_none: 'Keine passenden Orte',
    marker_near: 'In meiner Nähe',
    marker_near_active: 'Nach Entfernung sortiert, nächster Ort: {title} ({distance})',
    marker_near_off: 'Ursprüngliche Reihenfolge',
    marker_distance: '{distance} entfernt',
    text_alternative: 'Orte auf der Karte als Liste',
    coordinates: 'Koordinaten: {coords}',
    text_alternative_more: '… und {count} weitere Orte',
    popup_opened: 'Geöffnet: {title}',
    export_png: 'Karte als Bild speichern (PNG)',
    export_done: 'Bild gespeichert',
    export_failed: 'Die Karte konnte nicht gespeichert werden.',
    export_filename: 'karte',

    // route planner
    route_plan: 'Route planen',
    route_collapse: 'Einklappen',
    route_change: 'Route ändern',
    route_from: 'Von',
    route_to: 'Nach',
    route_from_placeholder: 'Startadresse oder Koordinaten …',
    route_to_placeholder: 'Zieladresse oder Koordinaten …',
    route_use_location: 'Meinen Standort verwenden',
    route_mode: 'Verkehrsmittel',
    mode_driving: 'Auto',
    mode_walking: 'Zu Fuß',
    mode_cycling: 'Fahrrad',
    route_calc: 'Route berechnen',
    route_clear: 'Route löschen',
    route_calculating: 'Route wird berechnet …',
    route_result: '{mode}: {distance}, etwa {duration}',
    route_failed: 'Die Route konnte nicht berechnet werden.',
    route_not_found: 'Adresse nicht gefunden: {query}',
    route_steps: 'Abbiegehinweise',
    route_start: 'Start',
    route_destination: 'Ziel',
    step_depart: 'Start: {name}',
    step_depart_plain: 'Startpunkt',
    step_arrive: 'Ziel: {name}',
    step_arrive_plain: 'Ziel erreicht',
    step_roundabout: 'Kreisverkehr',
    step_exit: 'Ausfahrt',
    step_on_ramp: 'Auffahrt',
    step_continue: 'Weiterfahren',
    dir_left: 'Links',
    dir_right: 'Rechts',
    dir_slight_left: 'Leicht links',
    dir_slight_right: 'Leicht rechts',
    dir_sharp_left: 'Scharf links',
    dir_sharp_right: 'Scharf rechts',
    dir_straight: 'Geradeaus',
    dir_uturn: 'Wenden',

    // nearby search
    nearby_searching: 'Suche …',
    nearby_locating: 'Standort wird ermittelt …',
    nearby_none: 'Keine Ergebnisse gefunden',
    nearby_failed: 'Suche fehlgeschlagen',
    nearby_found: '{count} gefunden',
    nearby_radius: '{radius} km Radius',
    nearby_center: 'Suchzentrum',

    // open in a map app
    map_apps: 'In Karten-App öffnen',
    map_apps_empty: 'Bitte zuerst ein Ziel eingeben.',
    apple_maps: 'Apple Karten',

    // picker: shapes
    shape_title: 'Form zeichnen',
    shape_label: 'Art der Form',
    shape_point: 'Punkt',
    shape_polygon: 'Fläche',
    shape_line: 'Linie',
    shape_circle: 'Kreis',
    shape_add_center: 'Punkt in der Kartenmitte setzen',
    shape_undo: 'Letzten Schritt zurücknehmen',
    shape_clear: 'Form löschen',
    shape_radius: 'Radius in Metern',
    shape_vertices: 'Punkte bearbeiten ({count})',
    shape_vertex: 'Punkt {n}',
    shape_center: 'Mittelpunkt',
    shape_lat: 'Breite',
    shape_lng: 'Länge',
    shape_remove: 'Punkt {n} entfernen',
    shape_hint_point: 'Auf die Karte klicken oder einen Ort suchen.',
    shape_hint_polygon: 'Auf die Karte klicken, um Eckpunkte zu setzen (mindestens drei). Punkte lassen sich ziehen oder in der Liste ändern.',
    shape_hint_line: 'Auf die Karte klicken, um Punkte der Linie zu setzen (mindestens zwei).',
    shape_hint_circle: 'Erst den Mittelpunkt anklicken, dann einen Punkt auf dem Rand – oder den Radius eingeben.',
    shape_invalid: 'Die Form ist noch nicht vollständig.',
    shape_incomplete: 'Noch keine vollständige Form',
    shape_summary_polygon: 'Fläche mit {count} Eckpunkten',
    shape_summary_line: 'Linie mit {count} Punkten',
    shape_summary_circle: 'Kreis, {radius} m um {center}',
};

/**
 * Configuration of the page: endpoints (absolute), theme base styles, texts, language. From the data attributes of
 * the loader script (Maps::assets()), merged with window.VectorMapsConfig (static sites, own code).
 * Without a proxy endpoint – or with proxy: false – MapLibre loads styles and tiles directly from the providers.
 */
function vmConfig() {
    const api = window.VectorMaps || {};
    return Object.assign({}, api.config || {}, window.VectorMapsConfig || {});
}

/** Absolute URL of an endpoint (proxy, theme, geocode) or '' when it is not configured / switched off */
function vmEndpoint(kind) {
    const value = vmConfig()[kind];
    if (!value) return '';
    return new URL(value, location.href).href;
}

function vmWithParam(base, name, value) {
    const url = new URL(base, location.href);
    url.searchParams.set(name, value);
    return url.href;
}

/** Texts of the picker: defaults, overridden by the ones from PHP (lang files) */
function vmI18n() {
    return Object.assign({}, VM_DEFAULT_I18N, vmConfig().i18n || {});
}

/** One text with {placeholders} replaced: vmT('cluster_label', {count: 3}) */
function vmT(key, vars = null) {
    let text = String(vmI18n()[key] ?? VM_DEFAULT_I18N[key] ?? key);
    if (vars) text = text.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
    return text;
}

/** Language of map labels and picker */
function vmLang() {
    return String(vmConfig().lang || document.documentElement.lang || navigator.language || 'de').slice(0, 2).toLowerCase();
}

/** Backend of REDAXO 6: core components (rex-overlay, rex-button …) instead of the own frontend styles */
function vmIsBackend() {
    return !!(window.rex && typeof window.rex === 'object' && 'page' in window.rex);
}

/** Address search: own endpoint (logged-in users), otherwise Nominatim through the proxy → [{label, lat, lng, bounds?}] */
async function vmGeocode(query, limit = 5) {
    const q = String(query || '').trim();
    if (q === '') return [];
    const cfg = vmConfig();
    try {
        if (vmEndpoint('geocode')) {
            let url = vmWithParam(vmEndpoint('geocode'), 'q', q);
            url = vmWithParam(url, 'lang', vmLang());
            const resp = await fetch(url, { credentials: 'same-origin' });
            if (resp.ok) {
                const data = await resp.json();
                if (Array.isArray(data)) return data.slice(0, limit);
            }
        }
        const target = 'https://nominatim.openstreetmap.org/search?format=json&limit=' + limit
            + '&accept-language=' + encodeURIComponent(vmLang()) + '&q=' + encodeURIComponent(q);
        const resp = await fetch(vmProxyUrl(target));
        const data = await resp.json();
        return (Array.isArray(data) ? data : []).map((r) => {
            const bb = Array.isArray(r.boundingbox) ? r.boundingbox.map(parseFloat) : [];
            const out = { label: String(r.display_name || ''), lat: parseFloat(r.lat), lng: parseFloat(r.lon) };
            if (bb.length === 4 && bb.every(Number.isFinite)) out.bounds = { south: bb[0], north: bb[1], west: bb[2], east: bb[3] };
            return out;
        })
            .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
    } catch (e) {
        console.warn('[maps] address search failed', e);
        return [];
    }
}

/** "lat,lng" → {lat, lng} or null */
function vmParseLatLng(value) {
    const parts = String(value || '').split(',');
    if (parts.length !== 2) return null;
    const lat = parseFloat(parts[0]);
    const lng = parseFloat(parts[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
}

/** Value format of the picker: "51.430000,6.770000" (6 decimals, comma, no space) */
function vmFormatLatLng(lat, lng) {
    return lat.toFixed(6) + ',' + lng.toFixed(6);
}

/* #region pure helpers ------------------------------------------------------------------------------------------------
 * No DOM, no MapLibre, no globals: build/test/*.test.mjs evaluates this region with `node --test`.
 * vmDeriveThemeColors / vmDarkThemeColors are mirrored exactly by Klxm\Maps\Theme::derive() / ::darkVariant() (PHP).
 */

/** Colour keys of a theme (same order as Klxm\Maps\Theme::KEYS) */
const VM_THEME_COLOR_KEYS = [
    'land', 'water', 'green', 'farmland',
    'road_major', 'road_minor', 'road_casing', 'rail',
    'building', 'outline',
    'label', 'label_halo', 'road_label',
    'route_line', 'boundary', 'accent',
];

const VM_LAND_LIGHT = '#f2efe9';
const VM_LAND_DARK = '#24272d';
const VM_ACCENT_LIGHT = '#2b7095';
const VM_ACCENT_DARK = '#6cb4e4';

/** "#abc" / "#aabbcc" (with or without #) → [r, g, b], otherwise null */
function vmParseHex(value) {
    if (typeof value !== 'string') return null;
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
    if (!m) return null;
    let h = m[1].toLowerCase();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** [r, g, b] → "#rrggbb" (rounded half up, clamped) */
function vmToHex(rgb) {
    return '#' + rgb.map((c) => Math.min(255, Math.max(0, Math.floor(c + 0.5))).toString(16).padStart(2, '0')).join('');
}

/** Mix two hex colours: t = 0 → a, t = 1 → b. Non-hex input returns a unchanged. */
function vmMixColor(a, b, t) {
    const x = vmParseHex(a);
    const y = vmParseHex(b);
    if (!x || !y) return a;
    return vmToHex(x.map((c, i) => c + (y[i] - c) * t));
}

/** Relative luminance (WCAG 2.x), 0 … 1; non-hex → 1 */
function vmLuminance(hex) {
    const rgb = vmParseHex(hex);
    if (!rgb) return 1;
    const [r, g, b] = rgb.map((c) => {
        const v = c / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio of two hex colours (1 … 21) */
function vmContrastRatio(a, b) {
    const la = vmLuminance(a);
    const lb = vmLuminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Text colour for a background: near-white or near-black, whichever has more contrast */
function vmReadableOn(bg) {
    return vmContrastRatio(bg, '#ffffff') >= vmContrastRatio(bg, '#111111') ? '#ffffff' : '#111111';
}

/** Lowest luminance of the land on dark maps (≈ #22252b): the map stands out from a dark page, roads get room */
const VM_DARK_LAND_MIN = 0.018;

/**
 * Dark land below VM_DARK_LAND_MIN (near-black page backgrounds) is lifted towards white in steps of 1 %, keeping its
 * hue; every other colour is returned as it is.
 */
function vmLiftDarkLand(land) {
    if (!vmParseHex(land) || vmLuminance(land) >= VM_DARK_LAND_MIN) return land;
    let out = land;
    for (let i = 1; i <= 30 && vmLuminance(out) < VM_DARK_LAND_MIN; i++) out = vmMixColor(land, '#ffffff', i / 100);
    return out;
}

/**
 * Complete a partial theme. Every key of VM_THEME_COLOR_KEYS is returned; given values are kept as they are
 * (trimmed), missing ones are derived from land (background) and accent (falls back to route_line):
 *   land: near-black land is lifted to VM_DARK_LAND_MIN (vmLiftDarkLand), dark = luminance(land) < 0.2
 *   water/green from fixed hues mixed into land, farmland = land→green 45 %, roads lighter than land,
 *   casing/building/outline darker (lighter on dark land), label = land→ink, rail/boundary = land→label,
 *   on dark land the roads are clearly lighter than the (only slightly lighter) buildings, major roads lighter than
 *   minor ones, so streets, blocks and the road hierarchy stay readable (major ≈ 4:1, minor ≈ 2:1 against land),
 *   road_label = label→land 15 %, label_halo = land, route_line = accent.
 * halo_width and customize_outlines are passed through when present.
 * @param {Object<string, string>} partial
 * @returns {Object<string, string>}
 */
function vmDeriveThemeColors(partial) {
    const p = partial && typeof partial === 'object' ? partial : {};
    const given = (key) => (typeof p[key] === 'string' && p[key].trim() !== '' ? p[key].trim() : null);
    const hex = (key) => {
        const rgb = vmParseHex(given(key));
        return rgb ? vmToHex(rgb) : null;
    };
    const land = vmLiftDarkLand(hex('land') || VM_LAND_LIGHT);
    const dark = vmLuminance(land) < 0.2;
    const ink = dark ? '#ffffff' : '#000000';
    const accent = hex('accent') || hex('route_line') || (dark ? VM_ACCENT_DARK : VM_ACCENT_LIGHT);
    const label = hex('label') || vmMixColor(land, ink, dark ? 0.82 : 0.78);
    const green = hex('green') || vmMixColor(land, dark ? '#3a7048' : '#b5d29a', dark ? 0.55 : 0.6);
    const derived = {
        land,
        water: vmMixColor(land, dark ? '#2f6fa8' : '#8fc1e8', dark ? 0.6 : 0.7),
        green,
        farmland: vmMixColor(land, green, 0.45),
        road_major: vmMixColor(land, '#ffffff', dark ? 0.48 : 0.85),
        road_minor: vmMixColor(land, '#ffffff', dark ? 0.24 : 0.55),
        road_casing: vmMixColor(land, '#000000', dark ? 0.35 : 0.16),
        rail: vmMixColor(land, label, 0.4),
        building: vmMixColor(land, ink, dark ? 0.06 : 0.09),
        outline: vmMixColor(land, ink, dark ? 0.12 : 0.18),
        label,
        label_halo: land,
        road_label: vmMixColor(label, land, 0.15),
        route_line: accent,
        boundary: vmMixColor(land, label, 0.45),
        accent,
    };
    const out = {};
    for (const key of VM_THEME_COLOR_KEYS) out[key] = key === 'land' && hex('land') ? land : (given(key) ?? derived[key]);
    if (p.halo_width !== undefined && p.halo_width !== null && p.halo_width !== '') out.halo_width = p.halo_width;
    if (typeof p.customize_outlines === 'boolean') out.customize_outlines = p.customize_outlines;
    return out;
}

/**
 * Dark counterpart of a (light) theme: dark land, the accent of the light theme (lightened when it is too dark for
 * a dark background). A theme that is dark already is only completed.
 */
function vmDarkThemeColors(light) {
    const l = vmDeriveThemeColors(light);
    if (vmParseHex(l.land) && vmLuminance(l.land) < 0.2) return l;
    const accentHex = vmParseHex(l.accent) ? l.accent : VM_ACCENT_LIGHT;
    const accent = vmLuminance(accentHex) < 0.25 ? vmMixColor(accentHex, '#ffffff', 0.35) : vmToHex(vmParseHex(accentHex));
    const partial = { land: VM_LAND_DARK, accent };
    if (typeof l.customize_outlines === 'boolean') partial.customize_outlines = l.customize_outlines;
    return vmDeriveThemeColors(partial);
}

/** Dark counterpart of a map style, or the style itself when there is none */
function vmDarkStyleFor(style) {
    const local = vmParseLocalStyle(style);
    if (local) return local.flavor === 'black' || local.flavor === 'dark' ? style : 'local:' + local.archive + ':dark';
    const map = {
        liberty: 'dark',
        bright: 'dark',
        positron: 'dark',
        'versatiles-colorful': 'versatiles-colorful-dark',
        'versatiles-gray': 'versatiles-gray-dark',
    };
    return map[style] || style;
}

/** Flavours of the Protomaps basemap (local maps) */
const VM_LOCAL_FLAVORS = ['light', 'dark', 'white', 'grayscale', 'black'];

/**
 * Local map style → {archive, flavor} or null. "local:<name>[:<flavor>]" = archive of the addon (data folder),
 * "local:/media/x.pmtiles[:<flavor>]" = same-origin path of a PMTiles file (served by the web server directly).
 */
function vmParseLocalStyle(style) {
    const m = /^local:([a-z0-9][a-z0-9_-]{0,59}|\/(?!\/)[^\s:?#]*\.pmtiles)(?::([a-z]+))?$/.exec(String(style || ''));
    if (!m) return null;
    const flavor = VM_LOCAL_FLAVORS.includes(m[2]) ? m[2] : 'light';
    return { archive: m[1], flavor };
}

/** Flavour keys of the Protomaps basemap per theme colour (vmProtomapsFlavor) */
const VM_PROTOMAPS_THEME_KEYS = {
    land: ['background', 'earth'],
    water: ['water'],
    green: ['park_a', 'park_b', 'wood_a', 'wood_b', 'scrub_a', 'scrub_b', 'landcover.forest', 'landcover.scrub', 'landcover.grassland'],
    farmland: ['landcover.farmland'],
    building: ['buildings'],
    road_major: ['highway', 'major', 'bridges_highway', 'bridges_major', 'tunnel_highway', 'tunnel_major'],
    road_minor: ['minor_a', 'minor_b', 'minor_service', 'other', 'link', 'bridges_minor', 'bridges_link', 'bridges_other',
        'tunnel_minor', 'tunnel_link', 'tunnel_other', 'pedestrian', 'runway', 'aerodrome'],
    road_casing: ['minor_service_casing', 'minor_casing', 'link_casing', 'major_casing_late', 'highway_casing_late',
        'major_casing_early', 'highway_casing_early', 'bridges_other_casing', 'bridges_minor_casing', 'bridges_link_casing',
        'bridges_major_casing', 'bridges_highway_casing', 'tunnel_other_casing', 'tunnel_minor_casing', 'tunnel_link_casing',
        'tunnel_major_casing', 'tunnel_highway_casing'],
    rail: ['railway'],
    boundary: ['boundaries'],
    label: ['city_label', 'subplace_label', 'state_label', 'country_label', 'address_label', 'ocean_label'],
    label_halo: ['city_label_halo', 'subplace_label_halo', 'state_label_halo', 'address_label_halo', 'roads_label_minor_halo',
        'roads_label_major_halo'],
    road_label: ['roads_label_minor', 'roads_label_major'],
};

/** Protomaps flavour with the colours of a theme (keys of VM_THEME_COLOR_KEYS); missing colours keep the base */
function vmProtomapsFlavor(base, colors) {
    const flavor = Object.assign({}, base || {});
    if (flavor.landcover) flavor.landcover = Object.assign({}, flavor.landcover);
    if (!colors) return flavor;
    Object.entries(VM_PROTOMAPS_THEME_KEYS).forEach(([key, targets]) => {
        const value = colors[key];
        if (typeof value !== 'string' || value === '') return;
        if (key === 'road_casing' && colors.customize_outlines === false) return;
        targets.forEach((t) => {
            if (t.startsWith('landcover.')) {
                if (flavor.landcover) flavor.landcover[t.slice(10)] = value;
            } else {
                flavor[t] = value;
            }
        });
    });
    return flavor;
}

/**
 * Dark colours of a built-in light theme: vmDarkThemeColors() of its colours, so the accent (route line, markers)
 * stays the one of the theme. null for the built-in "dark" and for names that are no built-in theme.
 */
function vmDarkBuiltInColors(name, builtIns) {
    if (!builtIns || !builtIns[name] || name === 'dark') return null;
    return vmDarkThemeColors(builtIns[name].colors);
}

/**
 * Scroll protection on? Attribute scroll-protection ("off"/"false"/"0" → off, any other value → on) wins over the
 * default of the site (config scroll_protection "off"), default on.
 */
function vmScrollProtectionFor(attr, siteDefault) {
    const off = (v) => ['off', 'false', '0', 'no'].includes(String(v).trim().toLowerCase());
    if (attr !== null && attr !== undefined) return !off(attr);
    return !(siteDefault !== undefined && siteDefault !== null && off(siteDefault));
}

/** Road number shields: text on a sprite icon (ids like highway-shield, road_shield, road_number or icon-text-fit) */
function vmIsShieldLayer(layer) {
    const layout = layer.layout || {};
    if (!layout['icon-image'] || !layout['text-field']) return false;
    const fit = layout['icon-text-fit'];
    return /shield|road_?number|ref_?sign/i.test(layer.id || '') || (fit !== undefined && fit !== 'none');
}

/** Strip tags (for accessible names from popup HTML) and collapse white space */
function vmPlainText(html) {
    return String(html ?? '')
        .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

function vmEscapeHtml(text) {
    return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/**
 * Normalize one marker of the markers attribute. Fields: lat, lng, title (plain text; legacy: label), popup (HTML),
 * color, icon (image URL), html (custom pin), url, address (plain text), anchor, size [w, h].
 * Returns null without valid coordinates.
 */
function vmNormalizeMarker(m, index) {
    if (!m || typeof m !== 'object') return null;
    const lat = parseFloat(m.lat);
    const lng = parseFloat(m.lng ?? m.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    const str = (v) => (v === undefined || v === null ? '' : String(v).trim());
    const color = str(m.color);
    return {
        index,
        id: str(m.id) || String(index),
        lat,
        lng,
        title: str(m.title) || (m.popup ? '' : vmPlainText(m.label)),
        popup: str(m.popup) || (m.title ? '' : str(m.label)),
        color: /^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i.test(color) ? color : '',
        icon: str(m.icon),
        html: str(m.html),
        // links from data sources: no script/data URLs
        url: /^[\s\u0000-\u001f]*(javascript|data|vbscript):/i.test(str(m.url)) ? '' : str(m.url),
        address: str(m.address),
        anchor: ['bottom', 'center', 'top', 'left', 'right'].includes(m.anchor) ? m.anchor : 'bottom',
        size: Array.isArray(m.size) && m.size.length >= 2 ? [parseFloat(m.size[0]) || 32, parseFloat(m.size[1]) || 32]
            : (m.size !== undefined && m.size !== null && m.size !== '' && Number.isFinite(parseFloat(m.size)) ? parseFloat(m.size) : null),
        shape: str(m.shape).toLowerCase(),
        stroke: VM_COLOR_RE.test(str(m.stroke)) ? str(m.stroke) : '',
        icon_color: VM_COLOR_RE.test(str(m.icon_color)) ? str(m.icon_color) : '',
        category: str(m.category),
        source: str(m.source),
    };
}

/** Accessible name of a marker: title, plain text of the popup, address, else "Place n" */
function vmMarkerName(m, fallback) {
    const text = m.title || vmPlainText(m.popup) || m.address;
    return text ? (text.length > 120 ? text.slice(0, 117) + '…' : text) : fallback;
}

/** Popup HTML of one marker: the popup field, otherwise title + address + link */
function vmMarkerPopupHtml(m, linkText) {
    if (m.popup) {
        return m.url && !/<a\s/i.test(m.popup)
            ? m.popup + '<p class="vm-popup-link"><a href="' + vmEscapeHtml(m.url) + '">' + vmEscapeHtml(linkText) + '</a></p>'
            : m.popup;
    }
    let html = '';
    if (m.title) html += '<strong class="vm-popup-title">' + vmEscapeHtml(m.title) + '</strong>';
    if (m.address) html += '<p class="vm-popup-address">' + vmEscapeHtml(m.address) + '</p>';
    if (m.url) html += '<p class="vm-popup-link"><a href="' + vmEscapeHtml(m.url) + '">' + vmEscapeHtml(linkText) + '</a></p>';
    return html;
}

/** Great-circle distance in metres */
function vmDistanceMeters(a, b) {
    const rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad;
    const dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Group points that lie within `meters` of each other (single linkage, chains join). Grid hashing keeps it near
 * O(n) for thousands of points. meters <= 0 groups exactly identical coordinates only.
 * @param {Array<{lat:number, lng:number}>} points
 * @param {number} meters
 * @returns {number[][]} groups of indices, each sorted, groups ordered by their first index
 */
function vmGroupMarkers(points, meters) {
    const n = points.length;
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (i) => {
        while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
        return i;
    };
    const union = (a, b) => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
    };
    const valid = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng);
    const grid = new Map();
    if (meters <= 0) {
        points.forEach((p, i) => {
            if (!valid(p)) return;
            const key = p.lat + ',' + p.lng;
            if (grid.has(key)) union(grid.get(key), i); else grid.set(key, i);
        });
    } else {
        const cell = meters / 111320; // degrees of latitude per cell
        points.forEach((p, i) => {
            if (!valid(p)) return;
            const cy = Math.floor(p.lat / cell);
            const cx = Math.floor((p.lng * Math.cos(p.lat * Math.PI / 180)) / cell);
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const bucket = grid.get((cy + dy) + ':' + (cx + dx));
                    if (!bucket) continue;
                    for (const j of bucket) if (vmDistanceMeters(points[j], p) <= meters) union(i, j);
                }
            }
            const key = cy + ':' + cx;
            if (grid.has(key)) grid.get(key).push(i); else grid.set(key, [i]);
        });
    }
    const groups = new Map();
    for (let i = 0; i < n; i++) {
        const r = find(i);
        if (groups.has(r)) groups.get(r).push(i); else groups.set(r, [i]);
    }
    return [...groups.values()].sort((a, b) => a[0] - b[0]);
}

/**
 * Screen offsets (px, relative to the centre) for spiderfied markers: a circle up to `circleMax` markers, an
 * Archimedean spiral beyond. Neighbours are at least `spacing` px apart (target size 24 px + gap).
 * @returns {Array<{x:number, y:number}>}
 */
function vmSpiralPositions(count, { spacing = 34, minRadius = 40, circleMax = 8 } = {}) {
    const out = [];
    if (count <= 0) return out;
    const round = (v) => Math.round(v * 100) / 100;
    if (count <= circleMax) {
        const radius = count < 2 ? minRadius : Math.max(minRadius, spacing / (2 * Math.sin(Math.PI / count)));
        for (let i = 0; i < count; i++) {
            const angle = -Math.PI / 2 + (2 * Math.PI * i) / count;
            out.push({ x: round(radius * Math.cos(angle)), y: round(radius * Math.sin(angle)) });
        }
        return out;
    }
    // r = minRadius + b·θ with ring distance 1.2 × spacing; step along the arc ≈ spacing
    const b = (spacing * 1.2) / (2 * Math.PI);
    let theta = 0;
    for (let i = 0; i < count; i++) {
        const r = minRadius + b * theta;
        out.push({ x: round(r * Math.cos(theta - Math.PI / 2)), y: round(r * Math.sin(theta - Math.PI / 2)) });
        theta += spacing / r;
    }
    return out;
}

/** Cluster or not: attribute absent → from `threshold` markers on; "off"/"false"/"0" → never; a number → own threshold */
function vmShouldCluster(count, attr, threshold = 50) {
    if (attr === null || attr === undefined) return count >= threshold;
    const v = String(attr).trim().toLowerCase();
    if (v === 'off' || v === 'false' || v === '0' || v === 'no') return false;
    if (/^\d+$/.test(v)) return count >= parseInt(v, 10);
    return true;
}

/* --- pin symbols: shapes and the bundled icon set (assets/icons/pins/*.svg hold the same paths) --- */

/**
 * Shapes of a pin: viewBox w×h, outline path, icon box [cx, cy, size], anchor. "none" = the icon alone.
 */
const VM_PIN_SHAPES = {
    pin: { w: 26, h: 36, d: 'M13 35C10 27 2 22 2 13a11 11 0 0 1 22 0c0 9-8 14-11 22z', icon: [13, 13, 13], anchor: 'bottom' },
    drop: { w: 28, h: 36, d: 'M14 35L4.8 22.6A11.5 11.5 0 1 1 23.2 22.6z', icon: [14, 14, 13], anchor: 'bottom' },
    circle: { w: 28, h: 28, d: 'M14 1.5a12.5 12.5 0 1 1 0 25a12.5 12.5 0 1 1 0-25z', icon: [14, 14, 15], anchor: 'center' },
    square: { w: 28, h: 28, d: 'M7 1.5h14a5.5 5.5 0 0 1 5.5 5.5v14a5.5 5.5 0 0 1-5.5 5.5H7A5.5 5.5 0 0 1 1.5 21V7A5.5 5.5 0 0 1 7 1.5z', icon: [14, 14, 15], anchor: 'center' },
    diamond: { w: 32, h: 32, d: 'M16 1.5L30.5 16 16 30.5 1.5 16z', icon: [16, 16, 13], anchor: 'center' },
    none: { w: 32, h: 32, d: '', icon: [16, 16, 32], anchor: 'bottom' },
};

/**
 * Bundled icons (24×24, stroked with round caps and joins, stroke width 2) – own drawings, MIT like the addon.
 * Name → list of path data.
 */
const VM_PIN_ICONS = {
    shop: ['M5 8h14l-1.2 12H6.2L5 8z', 'M9 8V6.5a3 3 0 0 1 6 0V8'],
    food: ['M5 3v5a2 2 0 0 0 4 0V3', 'M7 3v18', 'M17 21V3c-2 1.5-3 4.5-3 8h3'],
    cafe: ['M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z', 'M16 10h1.5a2.5 2.5 0 0 1 0 5H16', 'M8 3.5v2.5', 'M12 3.5v2.5'],
    hotel: ['M3 19V6', 'M3 15h18v4', 'M21 15v-3a3 3 0 0 0-3-3h-6v6', 'M5.5 11.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0'],
    parking: ['M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z', 'M10 17V7h3.5a3 3 0 0 1 0 6H10'],
    train: ['M7 3h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z', 'M4 10h16', 'M8 21l2-4', 'M16 21l-2-4', 'M8 13.5h.01', 'M16 13.5h.01'],
    bus: ['M6 3h12a2 2 0 0 1 2 2v12H4V5a2 2 0 0 1 2-2z', 'M4 11h16', 'M7 17v3', 'M17 17v3', 'M8 14h.01', 'M16 14h.01'],
    bike: ['M2.5 16a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0', 'M14.5 16a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0', 'M6 16l3.5-7h6L18 16', 'M9.5 9L12 16h2.5', 'M8 6h3'],
    charging: ['M13 2L6 13h5l-1 9 7-11h-5l1-9z'],
    fuel: ['M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16', 'M3 21h12', 'M4 10h10', 'M14 8l4 3v6.5a1.5 1.5 0 0 0 3 0V9l-3-3'],
    info: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M12 11v6', 'M12 7.5h.01'],
    star: ['M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3z'],
    heart: ['M12 20s-7.5-4.6-8.7-9.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.7 3.8C19.5 15.4 12 20 12 20z'],
    home: ['M3 11l9-7 9 7', 'M5 9.5V20h14V9.5', 'M10 20v-6h4v6'],
    office: ['M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16', 'M16 9h3a1 1 0 0 1 1 1v11', 'M3 21h18', 'M8 7h4', 'M8 11h4', 'M8 15h4'],
    school: ['M2 9l10-5 10 5-10 5L2 9z', 'M6 11v5c2.5 2 9.5 2 12 0v-5', 'M22 9v6'],
    hospital: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M12 7v10', 'M7 12h10'],
    pharmacy: ['M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z'],
    toilet: ['M2.5 8l2 9 2-6 2 6 2-9', 'M20.5 9.2a4 4 0 1 0 0 6.6'],
    playground: ['M4 21L8 3h8l4 18', 'M10 3v10', 'M14 3v10', 'M9 13h6'],
    museum: ['M3 9l9-5 9 5', 'M4 9h16', 'M6 9v9', 'M10 9v9', 'M14 9v9', 'M18 9v9', 'M3 21h18', 'M4 18h16'],
    church: ['M12 2v5', 'M10 4h4', 'M7 21V11l5-4 5 4v10', 'M4 21h16', 'M10 21v-4a2 2 0 0 1 4 0v4'],
    sport: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M3.5 9h17', 'M3.5 15h17', 'M12 3c-3 3-3 15 0 18', 'M12 3c3 3 3 15 0 18'],
    camera: ['M4 7h4l2-3h4l2 3h4v12H4V7z', 'M12 10a3 3 0 1 0 0 6a3 3 0 1 0 0-6z'],
    flag: ['M5 21V4', 'M5 4h12l-2.5 4 2.5 4H5'],
};

/** Name of a bundled icon, a URL (path or http), a short text/emoji, or '' */
function vmIconKind(icon) {
    const v = String(icon || '').trim();
    if (!v) return '';
    if (VM_PIN_ICONS[v]) return 'name';
    if (/^(https?:)?\/\//i.test(v) || v.startsWith('/') || v.startsWith('./') || /\.(svg|png|jpe?g|webp|gif)(\?.*)?$/i.test(v)) return 'url';
    if ([...v].length <= 2) return 'text';
    return '';
}

const VM_COLOR_RE = /^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i;

/**
 * Symbol of a marker: own fields win over the category, defaults stay '' (theme accent / ring / readable icon colour
 * are filled in at drawing time, so light/dark switches only change the image id).
 * Legacy: icon URL without shape → the image alone (shape "none") at size [w, h] (default 32×32).
 * @returns {{shape, fill, stroke, icon, iconColor, size, anchor, w, h}}
 */
function vmSymbolSpec(m, cat = null) {
    const c = cat || {};
    const pick = (k, alt) => (m[k] !== undefined && m[k] !== null && m[k] !== '' ? m[k] : (alt !== undefined && c[alt] !== undefined && c[alt] !== null && c[alt] !== '' ? c[alt] : (c[k] ?? '')));
    const color = (v) => (VM_COLOR_RE.test(String(v || '').trim()) ? String(v).trim() : '');
    const icon = String(pick('icon') || '').trim();
    const kind = vmIconKind(icon);
    let shape = String(pick('shape') || '').trim().toLowerCase();
    const legacyImage = !shape && kind === 'url' && !m.category && !c.shape;
    if (legacyImage) shape = 'none';
    if (!VM_PIN_SHAPES[shape]) shape = 'pin';
    const geo = VM_PIN_SHAPES[shape];
    let w = geo.w;
    let h = geo.h;
    const size = m.size ?? c.size;
    if (Array.isArray(size) && size.length >= 2) {
        w = Math.max(8, Math.min(128, parseFloat(size[0]) || w));
        h = Math.max(8, Math.min(128, parseFloat(size[1]) || h));
    } else if (size !== undefined && size !== null && size !== '' && Number.isFinite(parseFloat(size))) {
        const hh = Math.max(12, Math.min(96, parseFloat(size)));
        w = Math.round((geo.w * hh) / geo.h * 100) / 100;
        h = hh;
    }
    const anchor = shape === 'none'
        ? (['bottom', 'center', 'top', 'left', 'right'].includes(m.anchor) ? m.anchor : 'bottom')
        : geo.anchor;
    return {
        shape,
        fill: color(pick('color')),
        stroke: color(pick('stroke')),
        icon: kind ? icon : '',
        iconColor: color(pick('icon_color')),
        w,
        h,
        anchor,
    };
}

/** Effective colours of a symbol for a palette {accent, ring} */
function vmSymbolColors(spec, pal) {
    const fill = spec.fill || pal.accent;
    const stroke = spec.stroke || pal.ring;
    // the icon alone (shape none) takes the fill colour, inside a shape a colour readable on the fill
    const iconColor = spec.iconColor || (spec.shape === 'none' ? fill : (vmParseHex(fill) ? vmReadableOn(fill) : '#ffffff'));
    return { fill, stroke, iconColor };
}

/**
 * Inline SVG of a symbol (spider pins, legend, marker list). count > 1 shows the number instead of the icon.
 * Colours are validated, URLs escaped.
 */
function vmSymbolSvg(spec, pal, count = 1, resolveUrl = null) {
    const geo = VM_PIN_SHAPES[spec.shape] || VM_PIN_SHAPES.pin;
    const { fill, stroke, iconColor } = vmSymbolColors(spec, pal);
    const esc = vmEscapeHtml;
    let inner = '';
    if (geo.d) inner += '<path d="' + geo.d + '" fill="' + esc(fill) + '" stroke="' + esc(stroke) + '" stroke-width="2"/>';
    const [cx, cy, box] = geo.icon;
    if (count > 1) {
        inner += '<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" font-size="' + (String(count).length > 2 ? 9 : 11)
            + '" font-weight="700" font-family="system-ui, sans-serif" fill="' + esc(iconColor) + '">' + count + '</text>';
    } else {
        const kind = vmIconKind(spec.icon);
        if (kind === 'name') {
            const s = box / 24;
            inner += '<g transform="translate(' + (cx - box / 2) + ' ' + (cy - box / 2) + ') scale(' + s + ')" fill="none" stroke="'
                + esc(iconColor) + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'
                + VM_PIN_ICONS[spec.icon].map((d) => '<path d="' + d + '"/>').join('') + '</g>';
        } else if (kind === 'url') {
            inner += '<image href="' + esc(resolveUrl ? resolveUrl(spec.icon) : spec.icon) + '" x="' + (cx - box / 2) + '" y="' + (cy - box / 2) + '" width="' + box + '" height="' + box + '"/>';
        } else if (kind === 'text') {
            inner += '<text x="' + cx + '" y="' + (cy + box * 0.33) + '" text-anchor="middle" font-size="' + Math.round(box * 0.9)
                + '" font-family="system-ui, sans-serif" fill="' + esc(iconColor) + '">' + esc(spec.icon) + '</text>';
        } else if (geo.d && (spec.shape === 'pin' || spec.shape === 'drop')) {
            inner += '<circle cx="' + cx + '" cy="' + cy + '" r="4" fill="' + esc(stroke) + '"/>';
        }
    }
    return '<svg class="vm-symbol" viewBox="0 0 ' + geo.w + ' ' + geo.h + '" width="' + spec.w + '" height="' + spec.h
        + '" aria-hidden="true" focusable="false">' + inner + '</svg>';
}

/* --- GeoJSON mapping, templates, filters, categories --- */

/** Value of a property path ("name", "address.street") */
function vmPropPath(props, path) {
    let v = props;
    for (const part of String(path).split('.')) {
        if (v === null || v === undefined || typeof v !== 'object') return undefined;
        v = v[part];
    }
    return v;
}

/**
 * Template with placeholders: {prop} is escaped (HTML), {{prop}} inserts raw HTML (only with html = true; in plain
 * text both are the same). Missing values become ''. Without braces the template is a property name.
 */
function vmRenderTemplate(tpl, props, html = true) {
    const t = String(tpl ?? '');
    if (!t.includes('{')) {
        const v = vmPropPath(props || {}, t);
        if (v === undefined || v === null || typeof v === 'object') return '';
        return html ? vmEscapeHtml(String(v)) : String(v);
    }
    return t.replace(/\{\{\s*([\w:.\-]+)\s*\}\}|\{\s*([\w:.\-]+)\s*\}/g, (m, raw, esc) => {
        const v = vmPropPath(props || {}, raw || esc);
        if (v === undefined || v === null || typeof v === 'object') return '';
        return raw && html ? String(v) : (html ? vmEscapeHtml(String(v)) : String(v));
    });
}

/**
 * Filter of features/markers: {"prop": value} equals, {"prop": [a, b]} one of, "!prop" negates, all keys must match.
 * Values compare as strings (1 == "1"), true/false as booleans.
 */
function vmFeatureMatches(props, filter) {
    if (!filter || typeof filter !== 'object') return true;
    const p = props || {};
    const same = (a, b) => (typeof b === 'boolean' ? (a === b || String(a) === String(b)) : String(a ?? '') === String(b ?? ''));
    return Object.entries(filter).every(([key, want]) => {
        const neg = key.startsWith('!');
        const v = vmPropPath(p, neg ? key.slice(1) : key);
        const hit = Array.isArray(want) ? want.some((w) => same(v, w)) : same(v, want);
        return neg ? !hit : hit;
    });
}

/** Category rule of a marker: exact key, else "*" (default rule), else null */
function vmResolveCategory(category, categories) {
    if (!categories || typeof categories !== 'object') return null;
    const key = category === undefined || category === null ? '' : String(category);
    if (key !== '' && categories[key] && typeof categories[key] === 'object') return categories[key];
    return categories['*'] && typeof categories['*'] === 'object' ? categories['*'] : null;
}

/** Fallback popup of a feature: the property geojson-popup names (HTML of the editor) or all properties as table */
function vmGeoJsonPopupHtml(props, popupProp, skipMarkerProps) {
    if (popupProp && props[popupProp] !== undefined) return String(props[popupProp]);
    const rows = Object.entries(props || {})
        .filter(([k, v]) => v !== null && v !== '' && typeof v !== 'object' && !(skipMarkerProps && (k.startsWith('marker-') || k.startsWith('vm_'))))
        .map(([k, v]) => '<tr><th scope="row">' + vmEscapeHtml(k) + '</th><td>' + vmEscapeHtml(String(v)) + '</td></tr>');
    return rows.length ? '<table class="vm-popup-table">' + rows.join('') + '</table>' : '';
}

/**
 * Point features of a GeoJSON object → raw markers for the marker pipeline (vmNormalizeMarker).
 * mapping (geojson-map): {title, popup, url, address, category, color, icon, shape, stroke, icon_color, size, id} –
 * each a property name or a template; popup is HTML (placeholders escaped, {{raw}} opt-in), the others plain text.
 * Without mapping (legacy): title = title|name, popup = popupProp or a property table, color = marker-color,
 * icon = marker-symbol (simplestyle). Region labels (vm_label) are skipped. filter: see vmFeatureMatches.
 */
function vmGeoJsonToMarkers(data, { mapping = null, popupProp = '', filter = null, source = '' } = {}) {
    const out = [];
    let features = [];
    if (data && data.type === 'FeatureCollection' && Array.isArray(data.features)) features = data.features;
    else if (data && data.type === 'Feature') features = [data];
    else if (Array.isArray(data)) features = data;
    const map = mapping && typeof mapping === 'object' ? mapping : null;
    const txt = (key, props) => (map && map[key] !== undefined ? vmRenderTemplate(map[key], props, false).trim() : '');
    features.forEach((f, fi) => {
        const g = f && f.geometry;
        if (!g || (g.type !== 'Point' && g.type !== 'MultiPoint')) return;
        const props = (f.properties && typeof f.properties === 'object') ? f.properties : {};
        if (props.vm_label === true || props.vm_label === 1 || props.vm_label === '1') return;
        if (!vmFeatureMatches(props, filter)) return;
        const coords = g.type === 'Point' ? [g.coordinates] : g.coordinates;
        const base = map ? {
            title: txt('title', props),
            popup: map.popup !== undefined ? vmRenderTemplate(map.popup, props, true) : '',
            url: txt('url', props),
            address: txt('address', props),
            category: txt('category', props),
            color: txt('color', props),
            icon: txt('icon', props),
            shape: txt('shape', props),
            stroke: txt('stroke', props),
            icon_color: txt('icon_color', props),
            size: txt('size', props),
            id: txt('id', props),
        } : {
            title: String(props.title ?? props.name ?? ''),
            popup: vmGeoJsonPopupHtml(props, popupProp, true),
            color: props['marker-color'] || '',
            icon: props['marker-symbol'] || '',
            category: props.category !== undefined ? String(props.category) : '',
        };
        (coords || []).forEach((c, ci) => {
            if (!Array.isArray(c) || c.length < 2) return;
            const m = Object.assign({}, base, { lng: c[0], lat: c[1], source });
            if (!m.id) m.id = (source ? source + ':' : '') + (f.id ?? fi) + (coords.length > 1 ? '.' + ci : '');
            Object.keys(m).forEach((k) => { if (m[k] === '') delete m[k]; });
            out.push(m);
        });
    });
    return out;
}

/** Same-origin URL (relative, /media/…, own host) → direct; other origins → through the proxy (proxyUrl fn) */
function vmResolveDataUrl(url, origin, proxyUrl) {
    const u = String(url || '').trim();
    if (!u) return '';
    if (!/^(https?:)?\/\//i.test(u)) return u;
    try {
        const parsed = new URL(u, origin);
        if (parsed.origin === origin) return parsed.href;
        return proxyUrl ? proxyUrl(parsed.href) : parsed.href;
    } catch (_) {
        return '';
    }
}

/* --- marker search, distance sorting, export formats (attributes marker-search, marker-near, export) --- */

/** Text for comparisons: lower case, without diacritics (ä → a, é → e), whitespace collapsed */
function vmFoldText(text) {
    return String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Does a marker match a search query? Every word of the query must occur in the title, address, category (key or
 * label) or the plain text of the popup. Empty query → true.
 * @param {object} m normalized marker
 * @param {string} query
 * @param {string} [categoryLabel] label of the marker's category
 */
function vmMarkerMatches(m, query, categoryLabel = '') {
    const words = vmFoldText(query).split(' ').filter(Boolean);
    if (!words.length) return true;
    const hay = vmFoldText([m.title, m.address, m.category, categoryLabel, m.popup ? vmPlainText(m.popup) : ''].filter(Boolean).join(' '));
    return words.every((w) => hay.includes(w));
}

/**
 * Markers sorted by distance to an origin ({lat, lng}); stable for equal distances.
 * @returns {Array<{marker: object, meters: number}>}
 */
function vmSortByDistance(markers, origin) {
    return markers
        .map((marker, i) => ({ marker, meters: vmDistanceMeters(origin, marker), i }))
        .sort((a, b) => (a.meters - b.meters) || (a.i - b.i))
        .map(({ marker, meters }) => ({ marker, meters }));
}

/** Distance for people: "350 m", "1,2 km", "12 km" (number format of the language) */
function vmFormatDistance(meters, lang = 'de') {
    const m = Math.max(0, Number(meters) || 0);
    const fmt = (value, digits) => {
        try {
            return new Intl.NumberFormat(lang, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
        } catch (_) {
            return value.toFixed(digits);
        }
    };
    if (m < 1000) return fmt(Math.round(m / 10) * 10, 0) + ' m';
    if (m < 10000) return fmt(m / 1000, 1) + ' km';
    return fmt(Math.round(m / 1000), 0) + ' km';
}

/** Coordinates as text (text alternative): "51.43400, 6.76250" */
function vmFormatCoords(lat, lng) {
    return Number(lat).toFixed(5) + ', ' + Number(lng).toFixed(5);
}

/**
 * Export formats of the attribute export: "" (bare attribute) → png; unknown words are dropped, "false" → none.
 * @param {string|null} attr
 * @returns {string[]}
 */
function vmParseExportFormats(attr) {
    if (attr === null || attr === undefined || String(attr).trim().toLowerCase() === 'false') return [];
    let list = String(attr).toLowerCase().split(/[\s,]+/).filter(Boolean);
    if (!list.length) list = ['png'];
    return [...new Set(list)].filter((f) => f === 'png');
}

/** Mode of the text alternative (attribute text-alternative): sr (default) | visible | off */
function vmTextAlternativeMode(attr, hasMarkerList) {
    const v = String(attr ?? '').trim().toLowerCase();
    if (v === 'off' || v === 'false' || v === 'none') return 'off';
    if (v === 'visible') return 'visible';
    // the marker list already is an accessible list of the places
    if (hasMarkerList && attr === null) return 'off';
    return 'sr';
}

/* ---------- Shapes of the picker (polygon, line, circle, point) as GeoJSON ----------
 * Editor state {type, vertices: [[lng, lat] …], center: [lng, lat] | null, radius: metres}. Stored value: one GeoJSON
 * Feature – Polygon, LineString, Point, or a circle as Point with properties.radius (metres).
 */

const VM_SHAPE_TYPES = ['point', 'polygon', 'line', 'circle'];

/** Allowed shapes of a picker: "polygon,line" / ['circle'] → known types in the given order */
function vmParseShapeTypes(value) {
    const list = Array.isArray(value) ? value : String(value || '').split(/[\s,]+/);
    return [...new Set(list.map((t) => String(t).trim().toLowerCase()).filter((t) => VM_SHAPE_TYPES.includes(t)))];
}

function vmRoundCoord(v) {
    return Math.round(v * 1e6) / 1e6;
}

/** Editor state → GeoJSON Feature, or null while the shape is incomplete */
function vmShapeToFeature(state) {
    if (!state) return null;
    const v = (state.vertices || []).map(([lng, lat]) => [vmRoundCoord(lng), vmRoundCoord(lat)]);
    switch (state.type) {
        case 'polygon':
            if (v.length < 3) return null;
            return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...v, v[0]]] } };
        case 'line':
            if (v.length < 2) return null;
            return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: v } };
        case 'circle': {
            const r = Math.round(Number(state.radius));
            if (!state.center || !Number.isFinite(r) || r <= 0) return null;
            return { type: 'Feature', properties: { radius: r },
                geometry: { type: 'Point', coordinates: [vmRoundCoord(state.center[0]), vmRoundCoord(state.center[1])] } };
        }
        case 'point':
            if (!state.center) return null;
            return { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [vmRoundCoord(state.center[0]), vmRoundCoord(state.center[1])] } };
        default:
            return null;
    }
}

function vmValidLngLat(c) {
    return Array.isArray(c) && c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90;
}

/** Stored value (GeoJSON text or object, Feature or geometry, or "lat,lng") → editor state, or null */
function vmFeatureToShape(value) {
    let data = value;
    if (typeof data === 'string') {
        const text = data.trim();
        if (text === '') return null;
        if (!text.startsWith('{')) {
            const parts = text.split(',').map((x) => parseFloat(x));
            return parts.length === 2 && vmValidLngLat([parts[1], parts[0]]) ? { type: 'point', vertices: [], center: [parts[1], parts[0]], radius: 0 } : null;
        }
        try { data = JSON.parse(text); } catch (_) { return null; }
    }
    if (!data || typeof data !== 'object') return null;
    if (data.type === 'FeatureCollection') data = (data.features || [])[0];
    if (!data) return null;
    const props = data.type === 'Feature' ? (data.properties || {}) : {};
    const g = data.type === 'Feature' ? data.geometry : data;
    if (!g || !Array.isArray(g.coordinates)) return null;
    if (g.type === 'Point' && vmValidLngLat(g.coordinates)) {
        const r = Number(props.radius);
        return Number.isFinite(r) && r > 0
            ? { type: 'circle', vertices: [], center: g.coordinates.slice(0, 2), radius: r }
            : { type: 'point', vertices: [], center: g.coordinates.slice(0, 2), radius: 0 };
    }
    if (g.type === 'LineString' && g.coordinates.every(vmValidLngLat)) {
        return { type: 'line', vertices: g.coordinates.map((c) => c.slice(0, 2)), center: null, radius: 0 };
    }
    if (g.type === 'Polygon' && Array.isArray(g.coordinates[0]) && g.coordinates[0].every(vmValidLngLat)) {
        const ring = g.coordinates[0].map((c) => c.slice(0, 2));
        const last = ring[ring.length - 1];
        if (ring.length > 1 && last[0] === ring[0][0] && last[1] === ring[0][1]) ring.pop();
        return { type: 'polygon', vertices: ring, center: null, radius: 0 };
    }
    return null;
}

/** Polygon ring approximating a circle (radius in metres) */
function vmCirclePolygon(lng, lat, radius, steps = 64) {
    const R = 6371008.8;
    const dLat = (radius / R) * (180 / Math.PI);
    const dLng = dLat / Math.max(1e-6, Math.cos(lat * Math.PI / 180));
    const ring = [];
    for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * 2 * Math.PI;
        ring.push([vmRoundCoord(lng + dLng * Math.sin(a)), vmRoundCoord(lat + dLat * Math.cos(a))]);
    }
    ring[steps] = ring[0];
    return ring;
}

/** GeoJSON with circles (Point + properties.radius) replaced by polygons (properties kept) – for drawing */
function vmExpandCircles(data) {
    const expand = (f) => {
        const r = f && f.properties ? Number(f.properties.radius) : NaN;
        if (!f || !f.geometry || f.geometry.type !== 'Point' || !Number.isFinite(r) || r <= 0 || !vmValidLngLat(f.geometry.coordinates)) return f;
        const [lng, lat] = f.geometry.coordinates;
        return Object.assign({}, f, { geometry: { type: 'Polygon', coordinates: [vmCirclePolygon(lng, lat, r)] } });
    };
    if (!data || typeof data !== 'object') return data;
    if (data.type === 'FeatureCollection' && Array.isArray(data.features)) return Object.assign({}, data, { features: data.features.map(expand) });
    if (data.type === 'Feature') return expand(data);
    return data;
}

/* #endregion pure helpers -------------------------------------------------------------------------------------------- */

/* ---------- Picker (native <dialog>, top layer) ---------- */

const VM_PICKER_STYLES = [
    ['liberty', 'Liberty'],
    ['bright', 'Bright'],
    ['positron', 'Positron'],
    ['versatiles-colorful', 'VersaTiles'],
    ['basemap-de', 'basemap.de'],
    ['satellite', null],
];

class VectorMapPicker {
    constructor() {
        this.dialog = null;
        this.map = null;
        this.marker = null;
        this.currentInput = null;
        this.resolve = null;
        this.trigger = null;
        this.is3dPickerActive = false;
        this.currentPickerStyle = 'liberty';
        this.currentPickerTheme = '';
        this.lastVectorPickerTheme = '';
        this.inputObserver = null;

        this.initAll();
        this.observeDynamicInputs();

        // PJAX and the rex:ready event of the backend
        document.addEventListener('pjax:success', () => this.initAll());
        document.addEventListener('rex:ready', () => this.initAll());
        if (typeof jQuery !== 'undefined') {
            jQuery(document).on('rex:ready', () => this.initAll());
        }
    }

    get i18n() {
        return vmI18n();
    }

    /** Markup of the dialog: REDAXO core components in the backend (rex-overlay …), own classes in the frontend */
    initModal() {
        if (this.dialog) return;
        const be = vmIsBackend();
        const t = this.i18n;
        const dialog = document.createElement('dialog');
        dialog.className = 'vm-picker' + (be ? ' rex-overlay' : '');
        dialog.setAttribute('aria-labelledby', 'vm-picker-title');

        const btn = (cls, variant = '') => be
            ? 'rex-button ' + cls + '"' + (variant ? ' data-variant="' + variant + '"' : '') + ' data-size="sm'
            : 'vm-picker-btn ' + cls + (variant ? ' vm-picker-btn--' + variant : '');

        const styleButtons = VM_PICKER_STYLES.map(([key, label]) =>
            `<button type="button" class="${btn('vm-style-btn')}" data-style="${key}" aria-pressed="false">${vmEscape(label || t.style_satellite || 'Satellit')}</button>`
        ).join('');

        dialog.innerHTML = `
            <div class="vm-picker-header${be ? ' rex-overlay-header' : ''}">
                <h2 class="vm-picker-title${be ? ' rex-overlay-title' : ''}" id="vm-picker-title">${vmEscape(t.picker_title)}</h2>
                <button type="button" class="vm-picker-close${be ? ' rex-overlay-close' : ''}" aria-label="${vmEscape(t.close)}">&times;</button>
            </div>
            <div class="vm-picker-toolbar">
                <div class="vm-style-switcher${be ? ' rex-button-group' : ''}" role="group" aria-label="${vmEscape(t.style)}">${styleButtons}</div>
                <label class="vm-theme-select-wrap">
                    <span>${vmEscape(t.theme)}</span>
                    <select class="vm-picker-theme${be ? ' rex-input' : ''}"></select>
                </label>
                <span class="vm-theme-select-note" aria-live="polite"></span>
            </div>
            <div class="vm-picker-body">
                <form class="vm-search-box${be ? ' rex-input-group' : ''}" role="search">
                    <input type="search" class="vm-search-input${be ? ' rex-input' : ''}" placeholder="${vmEscape(t.search_placeholder)}" aria-label="${vmEscape(t.search_placeholder)}" autocomplete="off">
                    <span class="${be ? 'rex-input-group-actions' : 'vm-search-actions'}">
                        <button type="submit" class="${btn('vm-search-btn')}" aria-label="${vmEscape(t.search)}" title="${vmEscape(t.search)}">${VM_ICON_SEARCH}</button>
                        <button type="button" class="${btn('vm-locate-btn')}" aria-label="${vmEscape(t.locate)}" title="${vmEscape(t.locate)}">${VM_ICON_LOCATE}</button>
                    </span>
                </form>
                <ul class="vm-picker-suggestions" aria-label="${vmEscape(t.suggestions)}"></ul>
                <div class="vm-map-container vm-picker-map"></div>
            </div>
            <div class="vm-picker-shapes" hidden>
                <div class="vm-shape-types${be ? ' rex-button-group' : ''}" role="group" aria-label="${vmEscape(t.shape_label)}"></div>
                <div class="vm-shape-actions">
                    <button type="button" class="${btn('vm-shape-add')}">${vmEscape(t.shape_add_center)}</button>
                    <button type="button" class="${btn('vm-shape-undo')}">${vmEscape(t.shape_undo)}</button>
                    <button type="button" class="${btn('vm-shape-clear')}">${vmEscape(t.shape_clear)}</button>
                    <label class="vm-shape-radius" hidden><span>${vmEscape(t.shape_radius)}</span>
                        <input type="number" class="vm-shape-radius-input${be ? ' rex-input' : ''}" min="1" step="1" inputmode="numeric"></label>
                </div>
                <p class="vm-shape-hint" aria-live="polite"></p>
                <details class="vm-shape-vertices"><summary></summary><ol class="vm-shape-vertex-list"></ol></details>
            </div>
            <div class="vm-picker-footer">
                <button type="button" class="${btn('vm-picker-3d-btn')}" aria-pressed="false">${vmEscape(t.buildings_3d)}</button>
                <span class="vm-picker-coords" aria-live="polite"></span>
                <button type="button" class="${btn('vm-picker-cancel')}">${vmEscape(t.close)}</button>
                <button type="button" class="${btn('vm-picker-confirm', 'primary')}">${vmEscape(t.confirm)}</button>
            </div>`;
        document.body.appendChild(dialog);
        this.dialog = dialog;

        const $ = (sel) => dialog.querySelector(sel);
        $('.vm-picker-close').addEventListener('click', () => this.closeModal(null));
        $('.vm-picker-cancel').addEventListener('click', () => this.closeModal(null));
        $('.vm-picker-confirm').addEventListener('click', () => this.confirmSelection());
        // Esc: native cancel event of the dialog
        dialog.addEventListener('cancel', (e) => { e.preventDefault(); this.closeModal(null); });
        // click on the backdrop closes
        dialog.addEventListener('click', (e) => {
            if (e.target === dialog) this.closeModal(null);
            if (!e.target.closest('.vm-search-box') && !e.target.closest('.vm-picker-suggestions')) this.hidePickerSuggestions();
        });

        const searchInput = $('.vm-search-input');
        $('.vm-search-box').addEventListener('submit', (e) => {
            e.preventDefault();
            this.hidePickerSuggestions();
            this.searchAddress(searchInput.value);
        });
        let timer;
        searchInput.addEventListener('input', () => {
            clearTimeout(timer);
            const q = searchInput.value.trim();
            if (q.length < 3) { this.hidePickerSuggestions(); return; }
            timer = setTimeout(() => this.fetchPickerSuggestions(q), 300);
        });
        $('.vm-locate-btn').addEventListener('click', () => this.locateUser());
        $('.vm-picker-3d-btn').addEventListener('click', () => this.toggle3DPicker());

        const themeSelect = $('.vm-picker-theme');
        themeSelect.addEventListener('change', () => {
            this.currentPickerTheme = themeSelect.value || '';
            if (this.currentPickerTheme !== '') this.lastVectorPickerTheme = this.currentPickerTheme;
            this.applyCurrentPickerTheme();
        });

        dialog.querySelectorAll('.vm-style-btn').forEach((b) => {
            b.addEventListener('click', () => {
                this.markStyle(b.dataset.style || 'liberty');
                this.updateThemeSelectState();
                if (this.map) this.setPickerStyle(this.currentPickerStyle);
            });
        });

        // shapes: add a vertex / centre at the map centre (keyboard), undo, clear, radius
        $('.vm-shape-add').addEventListener('click', () => { if (this.map) this.shapeClick(this.map.getCenter()); });
        $('.vm-shape-undo').addEventListener('click', () => this.shapeUndo());
        $('.vm-shape-clear').addEventListener('click', () => this.shapeClear());
        $('.vm-shape-radius-input').addEventListener('input', (e) => {
            const r = parseFloat(e.target.value);
            this.shape.radius = Number.isFinite(r) && r > 0 ? r : 0;
            this.shapeChanged(false);
        });
        $('.vm-shape-vertex-list').addEventListener('change', (e) => {
            const li = e.target.closest('li');
            if (!li) return;
            const i = Number(li.dataset.index);
            const lat = parseFloat(li.querySelector('.vm-shape-lat').value);
            const lng = parseFloat(li.querySelector('.vm-shape-lng').value);
            if (!vmValidLngLat([lng, lat])) return;
            if (li.dataset.center) this.shape.center = [lng, lat]; else this.shape.vertices[i] = [lng, lat];
            this.shapeChanged();
        });
        $('.vm-shape-vertex-list').addEventListener('click', (e) => {
            const b = e.target.closest('.vm-shape-remove');
            if (!b) return;
            this.shape.vertices.splice(Number(b.closest('li').dataset.index), 1);
            this.shapeChanged();
            const next = this.dialog.querySelector('.vm-shape-remove') || this.dialog.querySelector('.vm-shape-add');
            if (next) next.focus();
        });
    }

    /* ---------- shape mode (data-vector-picker-shapes): polygon, line, circle, point as GeoJSON ---------- */

    /** Set up the shape panel for the allowed types and the value of the input */
    initShapes(input) {
        const be = vmIsBackend();
        const panel = this.dialog.querySelector('.vm-picker-shapes');
        panel.hidden = !this.shapeMode;
        this.dialog.querySelector('.vm-picker-title').textContent = this.shapeMode ? this.i18n.shape_title : this.i18n.picker_title;
        if (!this.shapeMode) return;
        const loaded = vmFeatureToShape(input.value);
        this.shape = loaded && this.shapeTypes.includes(loaded.type)
            ? loaded : { type: this.shapeTypes[0], vertices: [], center: null, radius: 0 };
        const group = panel.querySelector('.vm-shape-types');
        group.hidden = this.shapeTypes.length < 2;
        group.innerHTML = this.shapeTypes.map((type) => `<button type="button" class="${be ? 'rex-button' : 'vm-picker-btn'} vm-shape-type"${be ? ' data-size="sm"' : ''} data-shape="${type}" aria-pressed="false">${vmEscape(this.i18n['shape_' + type])}</button>`).join('');
        group.querySelectorAll('.vm-shape-type').forEach((b) => b.addEventListener('click', () => this.setShapeType(b.dataset.shape)));
        this.setShapeType(this.shape.type, true);
    }

    setShapeType(type, keep = false) {
        if (!keep && this.shape.type !== type) {
            // keep what fits: vertices between polygon and line, the centre between circle and point
            const s = this.shape;
            const vertexTypes = ['polygon', 'line'];
            this.shape = {
                type,
                vertices: vertexTypes.includes(type) && vertexTypes.includes(s.type) ? s.vertices : [],
                center: !vertexTypes.includes(type) && !vertexTypes.includes(s.type) ? s.center : null,
                radius: type === 'circle' ? s.radius : 0,
            };
        }
        const be = vmIsBackend();
        this.dialog.querySelectorAll('.vm-shape-type').forEach((b) => {
            const on = b.dataset.shape === this.shape.type;
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
            if (be) { if (on) b.setAttribute('data-variant', 'primary'); else b.removeAttribute('data-variant'); }
        });
        const radius = this.dialog.querySelector('.vm-shape-radius');
        radius.hidden = this.shape.type !== 'circle';
        radius.querySelector('input').value = this.shape.radius > 0 ? String(Math.round(this.shape.radius)) : '';
        this.dialog.querySelector('.vm-shape-hint').textContent = this.i18n['shape_hint_' + this.shape.type] || '';
        this.shapeChanged();
    }

    /** Click on the map (or "add at the map centre") */
    shapeClick(lngLat) {
        const p = [lngLat.lng, lngLat.lat];
        const s = this.shape;
        if (s.type === 'polygon' || s.type === 'line') {
            s.vertices.push(p);
        } else if (s.type === 'circle' && s.center && !(s.radius > 0)) {
            s.radius = Math.max(1, Math.round(vmDistanceMeters({ lat: s.center[1], lng: s.center[0] }, { lat: p[1], lng: p[0] })));
            this.dialog.querySelector('.vm-shape-radius-input').value = String(s.radius);
        } else {
            s.center = p;
        }
        this.shapeChanged();
    }

    shapeUndo() {
        const s = this.shape;
        if (s.vertices.length) s.vertices.pop();
        else if (s.type === 'circle' && s.radius > 0) { s.radius = 0; this.dialog.querySelector('.vm-shape-radius-input').value = ''; }
        else s.center = null;
        this.shapeChanged();
    }

    shapeClear() {
        this.shape = { type: this.shape.type, vertices: [], center: null, radius: 0 };
        this.dialog.querySelector('.vm-shape-radius-input').value = '';
        this.shapeChanged();
    }

    /** Redraw the shape; $rebuildList = false while typing in a field of the list */
    shapeChanged(rebuildList = true) {
        if (!this.shapeMode) return;
        this.drawShape();
        this.syncShapeMarkers();
        if (rebuildList) this.renderVertexList();
        this.updateCoords();
    }

    /** GeoJSON of the drawing: the shape (circle as polygon) and the open line while a polygon has < 3 vertices */
    shapeDrawing() {
        const s = this.shape;
        const features = [];
        const f = vmShapeToFeature(s);
        if (f) features.push(vmExpandCircles(f));
        else if (s.vertices.length >= 2) features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: s.vertices } });
        return { type: 'FeatureCollection', features };
    }

    drawShape() {
        const map = this.map;
        if (!map || !map.isStyleLoaded()) return;
        const data = this.shapeMode ? this.shapeDrawing() : { type: 'FeatureCollection', features: [] };
        if (map.getSource('vm-picker-shape')) { map.getSource('vm-picker-shape').setData(data); return; }
        map.addSource('vm-picker-shape', { type: 'geojson', data });
        map.addLayer({ id: 'vm-picker-shape-fill', type: 'fill', source: 'vm-picker-shape', filter: ['==', ['geometry-type'], 'Polygon'],
            paint: { 'fill-color': '#d9534f', 'fill-opacity': 0.18 } });
        map.addLayer({ id: 'vm-picker-shape-line', type: 'line', source: 'vm-picker-shape',
            paint: { 'line-color': '#d9534f', 'line-width': 2.5 } });
    }

    /** Draggable handles: vertices, the centre of a circle; the red pin for a point */
    syncShapeMarkers() {
        (this.vertexMarkers || []).forEach((m) => m.remove());
        this.vertexMarkers = [];
        if (!this.map || !this.marker) return;
        const s = this.shape;
        if (!this.shapeMode || s.type === 'point') {
            const c = this.shapeMode ? s.center : null;
            if (this.shapeMode && !c) { this.marker.remove(); return; }
            if (c) this.marker.setLngLat(c);
            this.marker.addTo(this.map);
            return;
        }
        this.marker.remove();
        const handles = s.type === 'circle' ? (s.center ? [s.center] : []) : s.vertices;
        handles.forEach((p, i) => {
            const node = document.createElement('div');
            node.className = 'vm-shape-handle' + (s.type === 'circle' ? ' vm-shape-handle--center' : '');
            const m = new maplibregl.Marker({ element: node, draggable: true }).setLngLat(p).addTo(this.map);
            // handles are mouse/touch helpers; the vertex list is the keyboard way
            node.setAttribute('aria-hidden', 'true');
            node.tabIndex = -1;
            m.on('drag', () => {
                const ll = m.getLngLat();
                if (s.type === 'circle') s.center = [ll.lng, ll.lat]; else s.vertices[i] = [ll.lng, ll.lat];
                this.drawShape();
            });
            m.on('dragend', () => { this.renderVertexList(); this.updateCoords(); });
            this.vertexMarkers.push(m);
        });
    }

    /** Editable list of the vertices (or the centre) with latitude/longitude fields and remove buttons */
    renderVertexList() {
        const s = this.shape;
        const t = this.i18n;
        const be = vmIsBackend();
        const list = this.dialog.querySelector('.vm-shape-vertex-list');
        const points = s.type === 'polygon' || s.type === 'line' ? s.vertices : (s.center ? [s.center] : []);
        const center = !(s.type === 'polygon' || s.type === 'line');
        this.dialog.querySelector('.vm-shape-vertices summary').textContent = vmT('shape_vertices', { count: points.length });
        const field = (cls, label, value) => `<label class="vm-shape-coord"><span>${vmEscape(label)}</span><input type="number" step="any" class="${cls}${be ? ' rex-input' : ''}" value="${vmRoundCoord(value)}"></label>`;
        list.innerHTML = points.map((p, i) => {
            const name = center ? t.shape_center : vmT('shape_vertex', { n: i + 1 });
            return `<li data-index="${i}"${center ? ' data-center="1"' : ''}><span class="vm-shape-vertex-name">${vmEscape(name)}</span>`
                + field('vm-shape-lat', t.shape_lat, p[1]) + field('vm-shape-lng', t.shape_lng, p[0])
                + (center ? '' : `<button type="button" class="${be ? 'rex-button' : 'vm-picker-btn'} vm-shape-remove"${be ? ' data-size="xs"' : ''} aria-label="${vmEscape(vmT('shape_remove', { n: i + 1 }))}">&times;</button>`)
                + '</li>';
        }).join('');
    }

    /** Short description of the shape for the footer */
    shapeSummary() {
        const s = this.shape;
        const f = vmShapeToFeature(s);
        if (!f) return this.i18n.shape_incomplete;
        if (s.type === 'polygon' || s.type === 'line') return vmT('shape_summary_' + s.type, { count: s.vertices.length });
        if (s.type === 'circle') return vmT('shape_summary_circle', { radius: Math.round(s.radius), center: vmFormatLatLng(s.center[1], s.center[0]) });
        return vmFormatLatLng(s.center[1], s.center[0]);
    }

    /** Show the whole shape */
    fitShape() {
        const f = vmShapeToFeature(this.shape);
        if (!f || !this.map) return false;
        const drawn = vmExpandCircles(f).geometry;
        const coords = drawn.type === 'Polygon' ? drawn.coordinates[0] : drawn.type === 'LineString' ? drawn.coordinates : [drawn.coordinates];
        if (coords.length === 1) { this.map.jumpTo({ center: coords[0], zoom: 14 }); return true; }
        const lngs = coords.map((c) => c[0]);
        const lats = coords.map((c) => c[1]);
        this.map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 40, duration: 0, maxZoom: 16 });
        return true;
    }

    markStyle(styleName) {
        this.currentPickerStyle = styleName;
        const be = vmIsBackend();
        this.dialog.querySelectorAll('.vm-style-btn').forEach((b) => {
            const on = b.dataset.style === styleName;
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
            if (be) {
                if (on) b.setAttribute('data-variant', 'primary'); else b.removeAttribute('data-variant');
            }
        });
    }

    initAll() {
        // maps whose element left the document (PJAX, <vectormap> without disconnectedCallback)
        vmSweepDetachedMaps();
        document.querySelectorAll('input[data-vector-picker="1"]:not(.vm-initialized)').forEach((input) => {
            input.classList.add('vm-initialized');
            this.setupInput(input);
        });

        // <vectormap> (without hyphen) is no custom element – initialize manually
        document.querySelectorAll('vectormap:not(.vm-initialized)').forEach((el) => initVectorMap(el));
        // <vector-map> without connectedCallback (e.g. PJAX)
        document.querySelectorAll('vector-map:not(.vm-initialized)').forEach((el) => initVectorMap(el));

    }

    observeDynamicInputs() {
        if (this.inputObserver || !document.body || typeof MutationObserver === 'undefined') return;
        const selector = 'input[data-vector-picker="1"]:not(.vm-initialized), vectormap:not(.vm-initialized), vector-map:not(.vm-initialized)';
        this.inputObserver = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                for (const node of mutation.addedNodes) {
                    if (!(node instanceof HTMLElement)) continue;
                    if ((node.matches && node.matches(selector)) || (node.querySelector && node.querySelector(selector))) {
                        this.initAll();
                        return;
                    }
                }
            }
        });
        this.inputObserver.observe(document.body, { childList: true, subtree: true });
    }

    /** Button next to the input (core input group in the backend) */
    setupInput(input) {
        if (input.dataset.vectorPickerButton === '0') return;
        const be = vmIsBackend();
        const wrapper = document.createElement('div');
        wrapper.className = be ? 'rex-input-group vm-picker-field' : 'vm-picker-field';
        input.parentNode.insertBefore(wrapper, input);
        wrapper.appendChild(input);

        const actions = document.createElement('span');
        actions.className = be ? 'rex-input-group-actions' : 'vm-picker-field-actions';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = be ? 'rex-button vm-picker-trigger' : 'vm-picker-btn vm-picker-trigger';
        btn.innerHTML = VM_ICON_PIN + '<span>' + vmEscape(this.i18n.picker_button) + '</span>';
        actions.appendChild(btn);
        wrapper.appendChild(actions);

        btn.addEventListener('click', () => this.open(input, {}, btn));
        // the field follows the light/dark scheme of the page like the maps
        vmApplySchemeClass(wrapper, vmIsDarkPage());
        vmWatchScheme();
    }

    /**
     * Opens the picker for an input (also inside a shadow root). Options mirror the data attributes:
     * style, theme, themes ({key: label}), zoom, language. Resolves to {lat, lng} or null (cancelled).
     */
    open(input, options = {}, trigger = null) {
        if (!input) return Promise.resolve(null);
        if (this.resolve) this.closeModal(null);
        this.initModal();
        this.currentInput = input;
        this.options = options || {};
        this.trigger = trigger || (input.getRootNode && input.getRootNode().activeElement) || document.activeElement;
        this.applyInputPickerOptions(input);
        this.shapeTypes = vmParseShapeTypes(this.option(input, 'shapes', 'data-vector-picker-shapes'));
        this.shapeMode = this.shapeTypes.length > 0;
        this.initShapes(input);
        vmApplySchemeClass(this.dialog, vmIsDarkPage());
        vmWatchScheme();
        this.dialog.showModal();
        const promise = new Promise((resolve) => { this.resolve = resolve; });
        // local maps need protomaps.js before the style can be built
        const ready = vmParseLocalStyle(this.currentPickerStyle) ? vmLoadProtomaps().catch((err) => console.error('[maps]', err)) : Promise.resolve();
        ready.then(() => requestAnimationFrame(() => { if (this.currentInput === input) this.initPickerMap(input); }));
        return promise;
    }

    option(input, name, attr) {
        if (this.options && this.options[name] !== undefined && this.options[name] !== null) return this.options[name];
        return input.getAttribute(attr);
    }

    applyInputPickerOptions(input) {
        const styleName = String(this.option(input, 'style', 'data-vector-picker-style') || 'liberty').toLowerCase();
        this.markStyle(styleName);

        let themes = this.option(input, 'themes', 'data-vector-picker-themes');
        if (typeof themes === 'string') {
            try { themes = JSON.parse(themes || '{}') || {}; } catch (_) { themes = {}; }
        }
        this.populateThemeChoices(themes || {});
        this.currentPickerTheme = String(this.option(input, 'theme', 'data-vector-picker-theme') || '');
        this.lastVectorPickerTheme = this.currentPickerTheme;
        const themeSelect = this.dialog.querySelector('.vm-picker-theme');
        themeSelect.value = this.currentPickerTheme;
        this.updateThemeSelectState();
        this.dialog.querySelector('.vm-search-input').value = '';
        this.hidePickerSuggestions();

        if (this.map) this.setPickerStyle(styleName);
    }

    pickerLang() {
        const input = this.currentInput;
        return String((input && this.option(input, 'language', 'data-vector-picker-language')) || vmLang()).slice(0, 2);
    }

    /** Change the style of the picker map – only when it changes; then set language and theme again */
    setPickerStyle(styleName) {
        if (!vmProtomaps && vmParseLocalStyle(styleName)) {
            vmLoadProtomaps().then(() => this.setPickerStyle(styleName), (err) => console.error('[maps]', err));
            return;
        }
        if (this._pickerStyleName === styleName) {
            this.applyCurrentPickerTheme();
            return;
        }
        this._pickerStyleName = styleName;
        vmNoteLocalStyle(this.map, styleName, this.pickerLang());
        this.map.setStyle(vmProxyStyleUrl(styleName, this.pickerLang()));
        this.map.once('idle', () => {
            if (styleName !== 'satellite') vmSetLanguage(this.map, this.pickerLang());
            this.applyCurrentPickerTheme();
        });
    }

    populateThemeChoices(choices) {
        const themeSelect = this.dialog.querySelector('.vm-picker-theme');
        themeSelect.innerHTML = '';
        const none = document.createElement('option');
        none.value = '';
        none.textContent = this.i18n.no_theme;
        themeSelect.appendChild(none);
        Object.entries(choices).forEach(([value, label]) => {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = String(label);
            themeSelect.appendChild(option);
        });
        themeSelect.closest('.vm-theme-select-wrap').hidden = Object.keys(choices).length === 0;
    }

    applyCurrentPickerTheme() {
        if (!this.map || !this.currentPickerTheme || this.currentPickerStyle === 'satellite') return;
        if (this.map.isStyleLoaded()) {
            vmLoadAndApplyTheme(this.map, this.currentPickerTheme);
            return;
        }
        this.map.once('idle', () => vmLoadAndApplyTheme(this.map, this.currentPickerTheme));
    }

    updateThemeSelectState() {
        const themeSelect = this.dialog.querySelector('.vm-picker-theme');
        const themeNote = this.dialog.querySelector('.vm-theme-select-note');
        const isSatellite = this.currentPickerStyle === 'satellite';
        themeSelect.disabled = isSatellite;
        if (isSatellite) {
            if (this.currentPickerTheme !== '') this.lastVectorPickerTheme = this.currentPickerTheme;
            this.currentPickerTheme = '';
            themeSelect.value = '';
            themeNote.textContent = this.i18n.theme_vector_only;
            return;
        }
        if (this.currentPickerTheme === '' && this.lastVectorPickerTheme !== '') {
            this.currentPickerTheme = this.lastVectorPickerTheme;
            themeSelect.value = this.currentPickerTheme;
        }
        themeNote.textContent = '';
    }

    closeModal(result) {
        if (this.dialog && this.dialog.open) this.dialog.close();
        const resolve = this.resolve;
        this.resolve = null;
        this.currentInput = null;
        // focus back to the trigger
        if (this.trigger && typeof this.trigger.focus === 'function' && this.trigger.isConnected) {
            try { this.trigger.focus(); } catch (_) { /* */ }
        }
        this.trigger = null;
        if (resolve) resolve(result);
    }

    confirmSelection() {
        const input = this.currentInput;
        if (this.shapeMode && input) {
            const feature = vmShapeToFeature(this.shape);
            if (!feature) {
                this.dialog.querySelector('.vm-shape-hint').textContent = this.i18n.shape_invalid;
                return;
            }
            input.value = JSON.stringify(feature);
            input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
            input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
            this.closeModal(feature);
            return;
        }
        if (!this.marker || !input) { this.closeModal(null); return; }
        const ll = this.marker.getLngLat();
        const result = { lat: Number(ll.lat.toFixed(6)), lng: Number(ll.lng.toFixed(6)) };
        input.value = vmFormatLatLng(ll.lat, ll.lng);
        input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        this.closeModal(result);
    }

    updateCoords() {
        const el = this.dialog && this.dialog.querySelector('.vm-picker-coords');
        if (el && this.shapeMode && this.shape) { el.textContent = this.shapeSummary(); return; }
        if (el && this.marker) {
            const ll = this.marker.getLngLat();
            el.textContent = vmFormatLatLng(ll.lat, ll.lng);
        }
    }

    initPickerMap(input) {
        // start: centre of Germany, or the value of the input
        let start = { lat: 51.1656, lng: 10.4515 };
        let zoom = 5.5;
        const current = this.shapeMode ? null : vmParseLatLng(input.value);
        if (current) {
            start = current;
            zoom = 14;
        }
        const optZoom = parseFloat(this.option(input, 'zoom', 'data-vector-picker-zoom'));
        if (Number.isFinite(optZoom)) zoom = optZoom;

        if (!this.map) {
            this._pickerStyleName = this.currentPickerStyle || 'liberty';
            this.map = new maplibregl.Map({
                container: this.dialog.querySelector('.vm-picker-map'),
                style: vmProxyStyleUrl(this._pickerStyleName, this.pickerLang()),
                validateStyle: false,
                center: [start.lng, start.lat],
                zoom,
                transformRequest: (url) => vmTransformRequest(url),
                locale: {
                    'Map.Title': vmT('map_canvas'),
                    'NavigationControl.ZoomIn': vmT('zoom_in'),
                    'NavigationControl.ZoomOut': vmT('zoom_out'),
                    'NavigationControl.ResetBearing': vmT('reset_bearing'),
                    'AttributionControl.ToggleAttribution': vmT('attribution'),
                    'Marker.Title': vmT('marker'),
                },
            });
            vmNoteLocalStyle(this.map, this._pickerStyleName, this.pickerLang());
            this.map.on('style.load', () => vmFixStyleFilters(this.map));
            vmIgnoreMissingImages(this.map);
            this.map.addControl(new maplibregl.NavigationControl());
            this.marker = new maplibregl.Marker({ draggable: true, color: '#d9534f' }).setLngLat([start.lng, start.lat]).addTo(this.map);
            this.marker.on('dragend', () => this.updateCoords());
            this.map.on('click', (e) => {
                if (this.shapeMode) { this.shapeClick(e.lngLat); return; }
                this.marker.setLngLat(e.lngLat);
                this.updateCoords();
            });
            // the drawing is no part of the style: add it again after style changes
            this.map.on('style.load', () => this.drawShape());
            this.map.on('load', () => {
                this.map.resize();
                if (this.shapeMode) { this.drawShape(); this.fitShape(); }
                vmSetLanguage(this.map, this.pickerLang());
                this.applyCurrentPickerTheme();
            });
            // restore 3D buildings after a style change
            this.map.on('styledata', () => {
                if (this.is3dPickerActive && this.map.isStyleLoaded()) this.add3dBuildingsPicker();
            });
        } else {
            this.map.resize();
            this.map.jumpTo({ center: [start.lng, start.lat], zoom });
            this.marker.setLngLat([start.lng, start.lat]);
            this.applyCurrentPickerTheme();
            if (this.shapeMode) this.fitShape();
        }
        this.syncShapeMarkers();
        this.drawShape();
        this.updateCoords();
    }

    moveTo(lat, lng) {
        if (this.map) this.map.flyTo({ center: [lng, lat], zoom: 15 });
        if (this.shapeMode) {
            // a found place becomes the point or the centre of a circle that has none yet
            if (this.shape.type === 'point' || (this.shape.type === 'circle' && !this.shape.center)) {
                this.shape.center = [lng, lat];
                this.shapeChanged();
            }
            return;
        }
        if (this.marker) this.marker.setLngLat([lng, lat]);
        this.updateCoords();
    }

    async searchAddress(query) {
        if (!query || !this.map) return;
        const results = await vmGeocode(query, 1);
        if (results.length) this.moveTo(results[0].lat, results[0].lng);
    }

    async fetchPickerSuggestions(query) {
        this.showPickerSuggestions(await vmGeocode(query, 5));
    }

    showPickerSuggestions(results) {
        const box = this.dialog.querySelector('.vm-picker-suggestions');
        box.innerHTML = '';
        if (!results || !results.length) { box.classList.remove('vm-picker-suggestions--open'); return; }
        results.forEach((r) => {
            const li = document.createElement('li');
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'vm-picker-suggestion-item';
            item.textContent = r.label;
            li.appendChild(item);
            item.addEventListener('click', () => {
                this.dialog.querySelector('.vm-search-input').value = r.label;
                this.moveTo(r.lat, r.lng);
                this.hidePickerSuggestions();
            });
            box.appendChild(li);
        });
        box.classList.add('vm-picker-suggestions--open');
    }

    hidePickerSuggestions() {
        const box = this.dialog && this.dialog.querySelector('.vm-picker-suggestions');
        if (box) {
            box.classList.remove('vm-picker-suggestions--open');
            box.innerHTML = '';
        }
    }

    locateUser() {
        const note = this.dialog.querySelector('.vm-theme-select-note');
        if (!navigator.geolocation) {
            note.textContent = this.i18n.locate_unsupported;
            return;
        }
        const btn = this.dialog.querySelector('.vm-locate-btn');
        btn.classList.add('locating');
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                btn.classList.remove('locating');
                this.moveTo(pos.coords.latitude, pos.coords.longitude);
            },
            () => {
                btn.classList.remove('locating');
                note.textContent = this.i18n.locate_failed;
            },
            { timeout: 8000, maximumAge: 60000 }
        );
    }

    toggle3DPicker() {
        this.is3dPickerActive = !this.is3dPickerActive;
        const btn = this.dialog.querySelector('.vm-picker-3d-btn');
        btn.setAttribute('aria-pressed', this.is3dPickerActive ? 'true' : 'false');
        if (vmIsBackend()) {
            if (this.is3dPickerActive) btn.setAttribute('data-variant', 'primary'); else btn.removeAttribute('data-variant');
        }
        if (!this.map) return;
        if (this.is3dPickerActive) {
            if (this.map.isStyleLoaded()) this.add3dBuildingsPicker();
            this.map.easeTo({ pitch: 50 });
        } else {
            if (this.map.getLayer('vm-picker-3d-buildings')) this.map.removeLayer('vm-picker-3d-buildings');
            this.map.easeTo({ pitch: 0 });
        }
    }

    add3dBuildingsPicker() {
        if (!this.map || this.map.getLayer('vm-picker-3d-buildings')) return;
        const sources = this.map.getStyle().sources;
        const srcName = Object.keys(sources).find((k) => sources[k].type === 'vector') || 'openmaptiles';
        try {
            this.map.addLayer({
                id: 'vm-picker-3d-buildings',
                source: srcName,
                'source-layer': 'building',
                filter: ['!=', ['get', 'hide_3d'], true],
                type: 'fill-extrusion',
                minzoom: 15,
                paint: {
                    'fill-extrusion-color': '#aaa',
                    'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.05, ['coalesce', ['get', 'render_height'], ['get', 'height'], 0]],
                    'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.05, ['coalesce', ['get', 'render_min_height'], ['get', 'min_height'], 0]],
                    'fill-extrusion-opacity': 0.6,
                },
            });
        } catch (_) { /* style without building layer */ }
    }
}

function vmEscape(text) {
    return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const VM_ICON_SEARCH = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/></svg>';
const VM_ICON_LOCATE = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg>';
const VM_ICON_PIN = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s7-5.2 7-12a7 7 0 1 0-14 0c0 6.8 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5"/></svg>';

let vmPickerInstance = null;

/** Public: open the picker for any input (also inside a shadow root) */
function vmOpenPicker(input, options = {}) {
    if (!vmPickerInstance) vmPickerInstance = new VectorMapPicker();
    return vmPickerInstance.open(input, options);
}

/* =============================================================================
   <vector-map> / <vectormap> attributes
     center="lat,lng"           centre (default: centre of Germany); or lat="…" lng="…"
     zoom="6" pitch="0" bearing="0" min-zoom max-zoom
     map-style="liberty"        liberty|bright|positron|fiord|dark (OpenFreeMap), versatiles-colorful|-gray|
                                -colorful-dark|-gray-dark (VersaTiles), basemap-de|-gray|-relief (BKG, Germany only),
                                satellite, a theme name or a full style URL;
                                local:<archive>[:light|dark|white|grayscale|black] = local map (PMTiles archive of the
                                addon, served same-origin by maps_pmtiles, Protomaps basemap style; the dark mode
                                switches to :dark), local:/media/x.pmtiles[:flavor] = PMTiles file of the own host
     theme="name"               built-in or custom theme
     theme-colors / theme-colors-dark / dark-mode   see the API block at the top
     height="400"               px or any CSS length ("60vh")
     aria-label="…"             name of the map region
     3d                         3D buildings
     locate                     button "show my location"
     no-navigation              hide zoom/compass
     no-attribution             hide the attribution
     interactive="false"        static map
     fullscreen                 fullscreen button
     scroll-protection="off"    scroll protection (default on, site default in the settings): the page scrolls over the
                                map, Ctrl/⌘ + mouse wheel zooms, on touch screens two fingers move the map; a hint
                                shows how. Off in fullscreen. scroll-protection="on" switches it on against the site default
     markers='[…]'              markers, fields see the API block at the top (symbols, categories)
     categories='{…}'           category rules (colour/icon/shape per category), see the API block
     legend / legend="static"   legend of the categories (toggles / without toggles), legend-position
     cluster | cluster="off" | cluster="100"   clustering (default: from 50 markers on)
     marker-list                list of all markers below the map
     marker-filter / marker-search / marker-near   category toggles, text search, "near me" sorting (marker list)
     text-alternative="sr|visible|off"   list of the places for screen readers (default sr)
     export="png"               button "save map as image" (export-position, export-filename)
     fit-bounds="false"         keep center/zoom instead of fitting markers/GeoJSON
     show-satellite             satellite toggle (ESRI World Imagery)
     route-from / route-to      route start/destination (coordinates or address)
     route-mode="driving"       driving | walking | cycling
     route-panel                route planner with address search
     route-to-locked            fixed destination in the route planner
     route-no-steps             no turn-by-turn list
     map-apps                   "open in a map app" (google,apple,osm,waze), map-apps-target, -label, -position
     nearby="amenity=charging_station"  Overpass search around the centre, nearby-radius, nearby-label, nearby-locate
     geojson="URL or JSON"      GeoJSON overlay, geojson-color, geojson-opacity, geojson-popup, geojson-map,
                                geojson-filter, geojson-refresh; more sources: geojson-sources (API block at the top)
     fly-to="lat,lng,zoom"      fly there after loading (fly-delay in ms; jumps with prefers-reduced-motion)
     popup-focus-mode="restore|canvas|none"   where the focus goes when a popup closes
   ============================================================================= */

/** Bekannte OpenFreeMap-Stil-Namen (werden direkt an OFM weitergeleitet) */
const VM_OFM_STYLES = ['liberty', 'bright', 'positron', 'fiord', 'dark'];
/**
 * Weitere kostenlose Vektorkarten ohne API-Schlüssel (Name → Style-URL, alles über den REDAXO-Proxy):
 *  - VersaTiles (versatiles.org, Betrieb in Deutschland, OpenStreetMap-Daten, Shortbread-Schema)
 *  - basemap.de (BKG, amtliche Karte – nur Deutschland, Beschriftung deutsch)
 * Sprache und Themes sind auf OpenMapTiles-Stile (OpenFreeMap) abgestimmt; VersaTiles übernimmt die Sprache
 * (name_xx), basemap.de bleibt deutsch.
 */
const VM_EXTRA_STYLES = {
    'versatiles-colorful':      'https://tiles.versatiles.org/assets/styles/colorful/style.json',
    'versatiles-gray':          'https://tiles.versatiles.org/assets/styles/gray/style.json',
    'versatiles-colorful-dark': 'https://tiles.versatiles.org/assets/styles/colorful-dark/style.json',
    'versatiles-gray-dark':     'https://tiles.versatiles.org/assets/styles/gray-dark/style.json',
    'basemap-de':               'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/styles/bm_web_col.json',
    'basemap-de-gray':          'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/styles/bm_web_gry.json',
    'basemap-de-relief':        'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/styles/bm_web_top.json',
};

/** Alle Vektorstile, die als Basis für ein Theme taugen (OpenFreeMap, VersaTiles, basemap.de) */
const VM_THEME_BASES = [...VM_OFM_STYLES, ...Object.keys(VM_EXTRA_STYLES)];

/** Raster-Stile (kein Vektor, kein Sprach-/Theme-Layer) */
const VM_RASTER_STYLES = ['satellite'];

/**
 * ESRI World Imagery — kostenloses Satellitenbild (kein API-Key erforderlich).
 * Nur die Basiskacheln; keine Beschriftungen, kein Proxy nötig.
 */
const VM_SATELLITE_STYLE = {
    version: 8,
    sources: {
        satellite: {
            type: 'raster',
            tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
            tileSize: 256,
            attribution: '© Esri — Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community',
            maxzoom: 19,
        },
    },
    layers: [{ id: 'satellite', type: 'raster', source: 'satellite' }],
};

/**
 * Eingebaute Farb-Themes — werden nach dem Style-Load per setPaintProperty angewendet.
 * Alle Farben sind CSS-Hex-Werte.
 */
const VM_BUILT_IN_THEMES = {
    dark: {
        label: 'Dark',
        colors: {
            land:              '#24252d',
            water:             '#2a5279',
            green:             '#2c4a33',
            farmland:          '#27342b',
            road_major:        '#7e90b0',
            road_minor:        '#4f5368',
            road_casing:       '#15151b',
            rail:              '#5f6078',
            building:          '#2d2d39',
            outline:           '#3a3a48',
            label:             '#d0dae6',
            label_halo:        '#24252d',
            road_label:        '#d8e2ee',
            route_line:        '#6cbcea',
            customize_outlines: true,
        },
    },
    redaxo: {
        label: 'REDAXO',
        colors: {
            land:              '#f2f5f8',
            water:             '#8fc6eb',
            green:             '#9cc388',
            farmland:          '#cfe0b3',
            road_major:        '#4b9ad9',
            road_minor:        '#eef3f8',
            road_casing:       '#8fb6d8',
            rail:              '#7a8a99',
            building:          '#d8e1ea',
            outline:           '#b8c5d2',
            label:             '#2f3a45',
            label_halo:        '#f8fbff',
            road_label:        '#2b4055',
            route_line:        '#3a7fb8',
            customize_outlines: true,
        },
    },
    bright: {
        label: 'Bright',
        colors: {
            land:              '#f7f4ee',
            water:             '#86c6ff',
            green:             '#8fcf7a',
            farmland:          '#cdebb3',
            road_major:        '#f7b955',
            road_minor:        '#fff9ec',
            road_casing:       '#d9bf8b',
            rail:              '#9d8f80',
            building:          '#d9d0c3',
            outline:           '#b5aa9a',
            label:             '#2d2b27',
            label_halo:        '#fdfaf3',
            road_label:        '#3a342c',
            route_line:        '#1f7bbf',
            customize_outlines: true,
        },
    },
    warm: {
        label: 'Warm',
        colors: {
            land:              '#f4ead6',
            water:             '#a8c8e0',
            green:             '#9abf6a',
            farmland:          '#cfe8a0',
            road_major:        '#e0a048',
            road_minor:        '#e8d8b8',
            road_casing:       '#c89040',
            rail:              '#c09060',
            building:          '#d0b88c',
            outline:           '#c0a878',
            label:             '#3c2c18',
            label_halo:        '#f4ead6',
            road_label:        '#3c2c18',
            route_line:        '#c05820',
            customize_outlines: true,
        },
    },
    mono: {
        label: 'Mono',
        colors: {
            land:              '#eeeeee',
            water:             '#c0ccd4',
            green:             '#c4d4c0',
            farmland:          '#dce4d8',
            road_major:        '#aaaaaa',
            road_minor:        '#d0d0d0',
            road_casing:       '#888888',
            rail:              '#909090',
            building:          '#c4c4c4',
            outline:           '#aaaaaa',
            label:             '#282828',
            label_halo:        '#ffffff',
            road_label:        '#222222',
            route_line:        '#444444',
            customize_outlines: true,
        },
    },
};

/**
 * Allgemeiner Proxy-URL-Helper (außerhalb beider Klassen nutzbar).
 * @param {string} url
 * @returns {string}
 */
function vmProxyUrl(url) {
    const proxy = vmEndpoint('proxy');
    // static site / proxy switched off: directly to the provider
    return proxy ? vmWithParam(proxy, 'url', url) : url;
}

/**
 * Server-seitig mitgegebene Basisstil-Zuordnung für Custom-Themes (Name → liberty|bright|positron|fiord|dark).
 * Wird per boot.php sowohl im Backend (rex.vector_maps_theme_base_styles) als auch im
 * Frontend (window.VM_THEME_BASE_STYLES) injiziert.
 * @returns {Record<string, string>}
 */
function vmThemeBaseStyleMap() {
    return vmConfig().bases || {};
}

/**
 * Löst den tatsächlichen Basisstil für einen Style-/Theme-Namen auf,
 * ohne dafür das Theme-JSON per Fetch laden zu müssen.
 * @param {string} name
 * @returns {string}
 */
function vmResolveBaseStyle(name) {
    if (VM_THEME_BASES.includes(name) || vmParseLocalStyle(name)) return name;
    const known = vmThemeBaseStyleMap()[name];
    return VM_THEME_BASES.includes(known) ? known : 'liberty';
}

function vmProxyStyleUrl(nameOrUrl, lang = null) {
    if (nameOrUrl === 'satellite') return VM_SATELLITE_STYLE;
    if (vmParseLocalStyle(nameOrUrl)) return vmLocalStyle(nameOrUrl, lang || vmLang());
    if (nameOrUrl.startsWith('http')) return vmProxyUrl(nameOrUrl);
    if (VM_EXTRA_STYLES[nameOrUrl]) return vmProxyUrl(VM_EXTRA_STYLES[nameOrUrl]);
    // Bekannte OFM-Styles direkt weiterleiten
    if (VM_OFM_STYLES.includes(nameOrUrl)) {
        return vmProxyUrl('https://tiles.openfreemap.org/styles/' + nameOrUrl);
    }
    // Theme-Name (eingebaut oder custom) → bekannten Basisstil nutzen statt pauschal Liberty zu laden
    const base = vmResolveBaseStyle(nameOrUrl);
    if (VM_EXTRA_STYLES[base]) return vmProxyUrl(VM_EXTRA_STYLES[base]);
    return vmProxyUrl('https://tiles.openfreemap.org/styles/' + base);
}

/* ---------- Local maps: PMTiles archives on the own server, Protomaps basemap style ----------------------------------
 * map-style="local:<archive>[:<flavor>]": the archive comes from the endpoint maps_pmtiles (range requests, same
 * origin), a path "local:/media/x.pmtiles" from the web server directly (same origin only). The style is built in the
 * browser with the Protomaps basemap layers (assets/maplibre/protomaps.js, loaded on demand); sprites and the glyph
 * ranges for Latin, Greek and Cyrillic are assets of the addon, other glyph ranges come through the proxy.
 */

/** Base URL of the Protomaps assets (sprites, glyphs) */
const VM_PROTOMAPS_ASSETS = new URL('../protomaps/', import.meta.url).href;
/** Bundled glyphs (build.mjs: BASEMAPS_GLYPH_RANGES) */
const VM_LOCAL_FONTS = ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic'];
const VM_LOCAL_GLYPH_RANGES = ['0-255', '256-511', '512-767', '768-1023', '1024-1279', '8192-8447'];
const VM_LOCAL_SOURCE = 'protomaps';

/** The module protomaps.js ({Protocol, layers, namedFlavor}) once loaded and the pmtiles:// protocol registered */
let vmProtomaps = null;
let vmProtomapsLoading = null;

function vmLoadProtomaps() {
    if (vmProtomaps) return Promise.resolve(vmProtomaps);
    if (!vmProtomapsLoading) {
        const url = new URL('../maplibre/protomaps.js', import.meta.url);
        url.search = new URL(import.meta.url).search;
        vmProtomapsLoading = import(url.href).then((mod) => {
            const protocol = new mod.Protocol({ metadata: true });
            maplibregl.addProtocol('pmtiles', protocol.tile);
            vmProtomaps = mod;
            return mod;
        });
    }
    return vmProtomapsLoading;
}

/** Does this element (or the site default) use a local map? */
function vmUsesLocalStyle(el) {
    return !!vmParseLocalStyle(el.getAttribute('map-style') || vmConfig().style || '');
}

/** Address of a local archive: endpoint with name and version, or a same-origin path; '' when not allowed */
function vmLocalArchiveUrl(archive) {
    if (archive.startsWith('/')) {
        const url = new URL(archive, location.href);
        return url.origin === location.origin ? url.href : '';
    }
    const endpoint = vmEndpoint('pmtiles');
    if (!endpoint) return '';
    let url = vmWithParam(endpoint, 'name', archive);
    const v = (vmConfig().pmtiles_v || {})[archive];
    if (v) url = vmWithParam(url, 'v', String(v));
    return url;
}

/** Style object of a local map (protomaps.js must be loaded: vmLoadProtomaps) */
function vmLocalStyle(name, lang, colors = null) {
    const local = vmParseLocalStyle(name);
    const empty = { version: 8, sources: {}, layers: [] };
    if (!local) return empty;
    if (!vmProtomaps) {
        console.warn('[maps] local map style used before protomaps.js was loaded:', name);
        return empty;
    }
    const archiveUrl = vmLocalArchiveUrl(local.archive);
    if (!archiveUrl) {
        console.error('[maps] local map not available (endpoint missing or foreign host):', local.archive);
        return empty;
    }
    const flavor = vmProtomapsFlavor(vmProtomaps.namedFlavor(local.flavor), colors);
    return {
        version: 8,
        glyphs: VM_PROTOMAPS_ASSETS + 'fonts/{fontstack}/{range}.pbf',
        sprite: VM_PROTOMAPS_ASSETS + 'sprites/v4/' + local.flavor,
        sources: {
            [VM_LOCAL_SOURCE]: {
                type: 'vector',
                url: 'pmtiles://' + archiveUrl,
                attribution: '<a href="https://protomaps.com">Protomaps</a> © <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>',
            },
        },
        layers: vmProtomaps.layers(VM_LOCAL_SOURCE, flavor, { lang: String(lang || 'de').slice(0, 2) }),
        metadata: { 'maps:local': local },
    };
}

/** Remember on the map which local map it shows (theme, language) – or that it shows none */
function vmNoteLocalStyle(map, name, lang) {
    const local = typeof name === 'string' ? vmParseLocalStyle(name) : null;
    map._vmLocal = local ? Object.assign({ name, lang: String(lang || vmLang()).slice(0, 2) }, local) : null;
}

/** Theme colours on a local map: the Protomaps layers with a themed flavour, colours set as paint properties */
function vmApplyLocalTheme(map, colors) {
    const local = map._vmLocal;
    if (!vmProtomaps || !local) return;
    const flavor = vmProtomapsFlavor(vmProtomaps.namedFlavor(local.flavor), colors);
    for (const layer of vmProtomaps.layers(VM_LOCAL_SOURCE, flavor, { lang: local.lang })) {
        if (!map.getLayer(layer.id) || !layer.paint) continue;
        for (const [prop, value] of Object.entries(layer.paint)) {
            if (!/color$/.test(prop)) continue;
            try { vmSetPaint(map, layer.id, prop, value); } catch (_) { /* read-only property */ }
        }
    }
}

/** Glyph ranges that are not bundled: Protomaps assets through the proxy */
function vmLocalGlyphUrl(url) {
    if (!url.startsWith(VM_PROTOMAPS_ASSETS + 'fonts/')) return null;
    const m = /fonts\/([^/]+)\/(\d+-\d+)\.pbf$/.exec(url);
    if (!m) return null;
    if (VM_LOCAL_FONTS.includes(decodeURIComponent(m[1])) && VM_LOCAL_GLYPH_RANGES.includes(m[2])) return null;
    return vmProxyUrl('https://protomaps.github.io/basemaps-assets/fonts/' + m[1] + '/' + m[2] + '.pbf');
}

/** Fonts, die OpenFreeMap tatsächlich hostet */
const VM_OFM_KNOWN_FONTS = ['Noto Sans Regular', 'Noto Sans Bold', 'Noto Sans Italic', 'Noto Sans Bold Italic'];

function vmTransformRequest(url) {
    const glyph = vmLocalGlyphUrl(url);
    if (glyph) return { url: glyph };
    // OFM-Glyphen: nur ersten Font verwenden + auf bekannte OFM-Fonts normalisieren
    if (url.includes('tiles.openfreemap.org/fonts/')) {
        url = url.replace(/(openfreemap\.org\/fonts\/)([^/]+)(\/\d)/, (_, pre, stack, after) => {
            const first = decodeURIComponent(stack).split(',')[0].trim();
            const isBold = /bold/i.test(first);
            const mapped = VM_OFM_KNOWN_FONTS.includes(first)
                ? first
                : isBold ? 'Noto Sans Bold' : 'Noto Sans Regular';
            return pre + encodeURIComponent(mapped) + after;
        });
    }
    const proxied = [
        'tiles.openfreemap.org/',
        'tiles.versatiles.org/',
        'sgx.geodatenzentrum.de/',
        'api.maptiler.com/',
        'tiles.stadiamaps.com/',
        'cdn.protomaps.com/',
        'tile.openstreetmap.org/',
        'router.project-osrm.org/',
        'overpass-api.de/',
        'server.arcgisonline.com/',
        'services.arcgisonline.com/',
    ];
    if (proxied.some(h => url.includes(h))) return { url: vmProxyUrl(url) };
    return { url };
}

/**
 * Sichert ['get', …] in numerischen Expressions mit einem Fallback ab: ['coalesce', ['get', …], 0].
 * Verhindert MapLibre-Warnungen "Expected value to be of type number, but found null", z. B. wenn
 * OSM-Gebäude keine height/min_height haben.
 *
 * Idempotent: Ein ['get', …], das direkt in einem coalesce steht, ist schon abgesichert und bleibt
 * unverändert; verschachtelte coalesce werden zusammengefasst und Argumente hinter dem ersten festen
 * Wert entfernt (nie erreicht). So wächst die Expression bei wiederholtem Aufruf (Sprachwechsel,
 * styledata) nicht, und früher mehrfach eingewickelte Styles werden wieder gerade
 * (['coalesce', ['coalesce', ['get', 'x'], 0], 0] → ['coalesce', ['get', 'x'], 0]).
 * Auch die Reihenfolge bleibt richtig: ['coalesce', ['get', 'render_height'], ['get', 'height'], 0]
 * bleibt so – vorher wurde daraus coalesce(coalesce(render_height, 0), …) und height griff nie.
 *
 * @param {*} expr
 * @param {string|null} prop nur dieses Feld absichern (null = jedes get)
 * @returns {*}
 */
// Ausdrücke, deren Argumente keine Zahlenwerte sind (Vergleiche, Bedingungen, Text): dort nichts absichern
const VM_GUARD_SKIP = new Set(['==', '!=', '<', '<=', '>', '>=', '!', 'all', 'any', 'none', 'has', '!has', 'in', '!in',
    'to-boolean', 'to-string', 'typeof', 'geometry-type', 'id', 'properties', 'feature-state', 'zoom', 'literal',
    'within', 'distance', 'is-supported-script', 'collator', 'format', 'image', 'number-format', 'concat',
    'downcase', 'upcase', 'resolved-locale', 'get', 'at', 'index-of', 'slice', 'length']);

function vmGuardGets(expr, prop) {
    if (!Array.isArray(expr) || expr.length === 0 || typeof expr[0] !== 'string') {
        return Array.isArray(expr) ? expr.map((e) => vmGuardGets(e, prop)) : expr;
    }
    const isGet = (e) => Array.isArray(e) && e[0] === 'get';
    const op = expr[0];
    if (op === 'get') return (prop === null || expr[1] === prop) ? ['coalesce', expr, 0] : expr;
    if (VM_GUARD_SKIP.has(op)) return expr;
    // nur Ausgabewerte absichern – Eingaben, Bedingungen und Stufen bleiben, wie sie sind
    const guardAt = (i) => vmGuardGets(expr[i], prop);
    if (op === 'match') {          // ['match', input, label, output, …, fallback]
        return expr.map((e, i) => (i >= 3 && (i % 2 === 1 || i === expr.length - 1) ? guardAt(i) : e));
    }
    if (op === 'case') {           // ['case', cond, output, …, fallback]
        return expr.map((e, i) => (i >= 2 && (i % 2 === 0 || i === expr.length - 1) ? guardAt(i) : e));
    }
    if (op === 'interpolate' || op === 'interpolate-hcl' || op === 'interpolate-lab') {   // [op, type, input, stop, output, …]
        return expr.map((e, i) => (i >= 4 && i % 2 === 0 ? guardAt(i) : e));
    }
    if (op === 'step') {           // ['step', input, output0, stop, output, …]
        return expr.map((e, i) => (i >= 2 && i % 2 === 0 ? guardAt(i) : e));
    }
    if (op !== 'coalesce') return expr.map((e, i) => (i === 0 ? e : vmGuardGets(e, prop)));

    // coalesce: Argumente bearbeiten (gets direkt darin sind schon abgesichert), verschachtelte coalesce einebnen
    // Steht ein coalesce nicht am Ende, ist seine abschließende 0 ein früher angehängter Fallback, der die
    // folgenden Argumente verdecken würde – weglassen (coalesce(coalesce(a, 0), b, 0) → coalesce(a, b, 0)).
    const args = [];
    const rest = expr.slice(1);
    rest.forEach((arg, i) => {
        const done = isGet(arg) ? arg : vmGuardGets(arg, prop);
        if (Array.isArray(done) && done[0] === 'coalesce') {
            const inner = done.slice(1);
            if (i < rest.length - 1 && inner.length > 1 && inner[inner.length - 1] === 0) inner.pop();
            args.push(...inner);
        } else {
            args.push(done);
        }
    });
    // hinter dem ersten festen Wert (Zahl, Text, true/false) wird nichts mehr ausgewertet
    const fixed = args.findIndex((a) => a !== null && !Array.isArray(a));
    const out = fixed === -1 ? args : args.slice(0, fixed + 1);
    // endet die Kette mit einem get des gesuchten Felds, fehlt der Fallback
    const last = out[out.length - 1];
    if (isGet(last) && (prop === null || last[1] === prop)) out.push(0);

    return ['coalesce', ...out];
}

/**
 * Filters of the provider styles compare missing numbers (e.g. OpenFreeMap: ['<=', ['get', 'ref_length'], 6] for
 * roads without a ref). MapLibre then warns "Expected value to be of type number, but found null" for every tile and
 * falls back to false. Guard such gets with a fallback that keeps the result false (no warning, same rendering).
 */
function vmGuardFilter(expr) {
    if (!Array.isArray(expr)) return expr;
    const op = expr[0];
    const isGet = (e) => Array.isArray(e) && e[0] === 'get' && e.length === 2 && typeof e[1] === 'string';
    if (['<', '<=', '>', '>='].includes(op) && expr.length >= 3) {
        const [a, b] = [expr[1], expr[2]];
        // ['<=', get, number] → false when missing: coalesce to a value on the "wrong" side of the comparison
        const big = 1e12;
        if (isGet(a) && typeof b === 'number') {
            return [op, ['coalesce', a, op.startsWith('<') ? big : -big], b, ...expr.slice(3)];
        }
        if (typeof a === 'number' && isGet(b)) {
            return [op, a, ['coalesce', b, op.startsWith('<') ? -big : big], ...expr.slice(3)];
        }
        return expr;
    }
    if (op === 'all' || op === 'any' || op === 'none' || op === '!' || op === 'case') return expr.map((e, i) => (i === 0 ? e : vmGuardFilter(e)));
    return expr;
}

/** Apply vmGuardFilter() to all layers of the current style (on style.load, before tiles are parsed) */
function vmFixStyleFilters(map) {
    const layers = map.getStyle()?.layers || [];
    for (const layer of layers) {
        if (!layer.filter || layer.id.startsWith('vm-')) continue;
        const fixed = vmGuardFilter(layer.filter);
        if (JSON.stringify(fixed) !== JSON.stringify(layer.filter)) {
            try { map.setFilter(layer.id, fixed, { validate: false }); } catch (_) { /* layer gone */ }
        }
    }
}

/**
 * Sichert ['get', prop] (auch tief in Expressions) mit coalesce ab – siehe vmGuardGets().
 * @param {*} expr
 * @param {string} prop
 * @returns {*}
 */
function vmWrapGetWithCoalesce(expr, prop) {
    return vmGuardGets(expr, prop);
}

/**
 * Sichert alle ['get', …] in numerischen Expressions mit coalesce ab – siehe vmGuardGets().
 * @param {*} expr
 * @returns {*}
 */
function vmWrapAnyGetWithCoalesce(expr) {
    return vmGuardGets(expr, null);
}

/**
 * Ersetzt rekursiv alle null-Literale in numerischen Expressions durch 0.
 * Einige externe Styles enthalten in Extrusion-Expressions null-Fallbacks,
 * die in MapLibre Warnungen auslösen.
 * @param {*} expr
 * @returns {*}
 */
function vmReplaceNullWithZero(expr) {
    if (expr === null) return 0;
    if (!Array.isArray(expr)) return expr;
    return expr.map((entry) => vmReplaceNullWithZero(entry));
}

/**
 * Prüft rekursiv, ob ein Expression-Array null enthält.
 * @param {*} expr
 * @returns {boolean}
 */
function vmExprHasNull(expr) {
    if (expr === null) return true;
    if (!Array.isArray(expr)) return false;
    return expr.some((entry) => vmExprHasNull(entry));
}

/**
 * Härtet numerische Paint-Properties allgemein gegen null in Expressions.
 * Damit werden MapLibre-Warnungen aus externen Styles reduziert, die
 * bei der Expression-Evaluation null statt number liefern.
 * @param {maplibregl.Map} map
 */
function vmFixNumericPaintExpressions(map) {
    const layers = map.getStyle()?.layers;
    if (!layers) return;

    // Nur numerische Paint-Properties patchen (Farbwerte unberührt lassen).
    const numericPropPattern = /(width|radius|opacity|size|height|base|blur|offset|padding|gap|spacing)$/;

    for (const layer of layers) {
        const paint = layer.paint;
        if (!paint || typeof paint !== 'object') continue;

        for (const [prop, value] of Object.entries(paint)) {
            if (!numericPropPattern.test(prop)) continue;

            let patched = value;
            if (patched === null) {
                patched = 0;
            } else if (Array.isArray(patched) && vmExprHasNull(patched)) {
                patched = vmReplaceNullWithZero(patched);
            }

            if (Array.isArray(patched)) {
                patched = vmWrapAnyGetWithCoalesce(patched);
                patched = vmReplaceNullWithZero(patched);
            }

            if (JSON.stringify(patched) === JSON.stringify(value)) continue;

            try {
                map.setPaintProperty(layer.id, prop, patched);
            } catch (_) {}
        }
    }
}

/**
 * Härtet numerische Layout-Properties gegen null in Expressions.
 * Einige Styles liefern hier null-Werte, die beim Evaluate in Warnungen enden.
 * @param {maplibregl.Map} map
 */
function vmFixNumericLayoutExpressions(map) {
    const layers = map.getStyle()?.layers;
    if (!layers) return;

    const numericLayoutProps = new Set([
        'icon-size',
        'icon-offset',
        'icon-rotate',
        'text-size',
        'text-offset',
        'text-rotate',
        'text-letter-spacing',
        'text-line-height',
        'text-max-width',
        'symbol-spacing',
    ]);

    for (const layer of layers) {
        const layout = layer.layout;
        if (!layout || typeof layout !== 'object') continue;

        for (const [prop, value] of Object.entries(layout)) {
            if (!numericLayoutProps.has(prop)) continue;

            let patched = value;
            if (patched === null) {
                patched = 0;
            } else if (Array.isArray(patched) && vmExprHasNull(patched)) {
                patched = vmReplaceNullWithZero(patched);
            }

            if (Array.isArray(patched)) {
                patched = vmWrapAnyGetWithCoalesce(patched);
                patched = vmReplaceNullWithZero(patched);
            }

            if (JSON.stringify(patched) === JSON.stringify(value)) continue;

            try {
                map.setLayoutProperty(layer.id, prop, patched);
            } catch (_) {}
        }
    }
}

/**
 * Patcht alle fill-extrusion-Layer im geladenen Style (inkl. OFM-eigene)
 * so dass fehlende height/min_height-Werte mit 0 ersetzt werden.
 * @param {maplibregl.Map} map
 */
function vmFixExtrusionLayers(map) {
    const layers = map.getStyle()?.layers;
    if (!layers) return;
    for (const layer of layers) {
        if (layer.type !== 'fill-extrusion') continue;
        try {
            const h = map.getPaintProperty(layer.id, 'fill-extrusion-height');
            const b = map.getPaintProperty(layer.id, 'fill-extrusion-base');
            if (h !== undefined && h !== null) {
                const patched = vmReplaceNullWithZero(vmWrapGetWithCoalesce(h, 'height'));
                if (JSON.stringify(patched) !== JSON.stringify(h))
                    map.setPaintProperty(layer.id, 'fill-extrusion-height', patched);
            }
            if (b !== undefined && b !== null) {
                const patched = vmReplaceNullWithZero(vmWrapGetWithCoalesce(b, 'min_height'));
                if (JSON.stringify(patched) !== JSON.stringify(b))
                    map.setPaintProperty(layer.id, 'fill-extrusion-base', patched);
            }
        } catch (_) {}
    }

    // Zusätzlich generische Null→0-Härtung für numerische Paint-Expressions.
    vmFixNumericPaintExpressions(map);
    // Und für numerische Layout-Expressions (z. B. text-size / icon-size).
    vmFixNumericLayoutExpressions(map);
}

/**
 * Paint-/Layout-Eigenschaft nur setzen, wenn sich der Wert ändert. setPaintProperty/setLayoutProperty lösen
 * „styledata“ aus; Handler, die darauf Theme oder Sprache neu anwenden, liefen sonst endlos weiter.
 */
function vmSetPaint(map, layerId, prop, value) {
    const cur = map.getPaintProperty(layerId, prop);
    if (cur === value || JSON.stringify(cur) === JSON.stringify(value)) return;
    map.setPaintProperty(layerId, prop, value);
}

function vmSetLayout(map, layerId, prop, value) {
    const cur = map.getLayoutProperty(layerId, prop);
    if (cur === value || JSON.stringify(cur) === JSON.stringify(value)) return;
    map.setLayoutProperty(layerId, prop, value);
}

/**
 * Wendet ein Theme-Farbobjekt auf eine geladene MapLibre-Karte an.
 * Iteriert alle Layer und überschreibt Farb-Properties nach Source-Layer und Typ.
 * @param {maplibregl.Map} map
 * @param {Object} colors  — { land, water, green, road_major, road_minor, building, label, label_halo, road_label }
 */
/**
 * Ordnet Ebenen der Schemas VersaTiles (Shortbread) und basemap.de den OpenMapTiles-Gruppen zu,
 * damit Themes auf allen Vektorstilen wirken. Rückgabe: [Gruppe, Ebenen-Kennung für die Muster] –
 * Gruppe null = Ebene nicht umfärben.
 */
const VM_THEME_SL_MAP = {
    // VersaTiles (Shortbread)
    ocean: 'water', water_polygons: 'water', water_lines: 'water',
    land: 'landcover', sites: 'landuse', buildings: 'building', streets: 'transportation',
    street_polygons: 'aeroway', street_labels: 'transportation_name', boundaries: 'boundary',
    // basemap.de
    Gewaesserflaeche: 'water', Gewaesserlinie: 'water', Vegetationsflaeche: 'landcover',
    Siedlungsflaeche: 'landuse', Grenze_Flaeche: 'park', Grenze_Linie: 'boundary',
    Gebaeudeflaeche: 'building', Verkehrslinie: 'transportation', Verkehrsflaeche: 'aeroway',
};
function vmThemeLayerGroup(layer) {
    const sl = layer['source-layer'] || '';
    const id = layer.id || '';
    if (!(sl in VM_THEME_SL_MAP)) return [sl, id];
    // Brücken-Deckflächen, Sandbänke und Mittellinien behalten ihre Farbe
    if (/^Bruecken?_Auf|Mittellinie|Sandbank|Watt|glacier/i.test(id)) return [null, id];
    // Kontur/Outline als Casing kennzeichnen (Muster unten: case|casing)
    const lid = id.replace(/:outline$|_Kontur$|^Kontur_|_Kontur_/, (m) => m.replace(/Kontur|outline/, 'casing'));
    return [VM_THEME_SL_MAP[sl], lid];
}

/**
 * Opacity of a pattern fill: reduced on dark land (the sprite patterns are drawn for light maps), the style's own
 * value on light land. The original value is remembered per style layer.
 */
function vmSetPatternOpacity(map, layer, colors, darkOpacity) {
    // a new style (setStyle) brings new layers with the same ids: start over
    if (!map._vmPatternOpacity || map._vmPatternOpacity.style !== map.style) map._vmPatternOpacity = { style: map.style, values: {} };
    const orig = map._vmPatternOpacity.values;
    if (!(layer.id in orig)) orig[layer.id] = layer.paint['fill-opacity'] ?? null;
    const dark = vmParseHex(colors.land) && vmLuminance(colors.land) < 0.2;
    const base = orig[layer.id];
    const value = !dark ? base : (typeof base === 'number' ? Math.min(base, darkOpacity) : darkOpacity);
    try { vmSetPaint(map, layer.id, 'fill-opacity', value); } catch (_) {}
}

function vmApplyTheme(map, colors) {
    if (!colors) return;
    if (map._vmLocal) { vmApplyLocalTheme(map, colors); return; }
    // isStyleLoaded() prueft auch ob Tiles geladen sind -> gibt false waehrend Tiles streamen.
    // Wir brauchen nur die Layer-Definitionen (Style-JSON), nicht geladene Tiles.
    const layers = map.getStyle()?.layers;
    if (!layers || !layers.length) return;
    // Halo-Breite: numerischer Wert oder null (→ Stil-Standard beibehalten)
    const haloWidth = colors.halo_width !== undefined ? parseFloat(colors.halo_width) : null;
    // Outline/Casing-Overrides: nur anwenden wenn customize_outlines nicht explizit false
    const applyOutlines = colors.customize_outlines !== false;
    for (const layer of layers) {
        const type = layer.type;
        // basemap.de zeichnet den Hintergrund als Fläche
        if (layer.id === 'Hintergrund' && type === 'fill') { try { vmSetPaint(map, layer.id, 'fill-color', colors.land); } catch (_) {} continue; }
        const [sl, lid] = vmThemeLayerGroup(layer);
        if (sl === null) continue;
        try {
            // Eigene Route-Layer (dynamisch via vmAddRoutePanel hinzugefügt)
            if (layer.id === 'vm-route-line') {
                if (colors.route_line) vmSetPaint(map, layer.id, 'line-color', colors.route_line);
            } else if (layer.id === 'vm-route-casing') {
                if (colors.label_halo) vmSetPaint(map, layer.id, 'line-color', colors.label_halo);
            } else if (type === 'background') {
                // VersaTiles: unsichtbare Platzhalter-Ebenen (slot-*) nicht einfärben
                if (!layer.id.startsWith('slot-')) vmSetPaint(map, layer.id, 'background-color', colors.land);
            } else if (type === 'symbol' && !sl) {
                // eigene Beschriftungen (Cluster-Zahlen, Regionen-Labels) behalten ihre Farben
            } else if (type === 'symbol' && vmIsShieldLayer(layer)) {
                // road number shields draw their text on a light sprite icon: keep the style's own (dark) text
                // colours, the light label colour of a dark theme would be unreadable there
            } else if (type === 'symbol') {
                // transportation_name-Layer (Straßen-/Autobahnbeschriftungen): road_label statt label
                const isRoadLabel = sl === 'transportation_name';
                const textColor   = isRoadLabel && colors.road_label ? colors.road_label : colors.label;
                vmSetPaint(map, layer.id, 'text-color', textColor);
                vmSetPaint(map, layer.id, 'text-halo-color', colors.label_halo);
                if (haloWidth !== null && !isNaN(haloWidth)) {
                    vmSetPaint(map, layer.id, 'text-halo-width', haloWidth);
                }
                // Hinweis: icon-color wirkt nur bei SDF-Sprites — OFM Liberty nutzt PNG-Sprites
                // für Autobahn-Schilder, daher kein road_shield-Feld.
            } else if (sl === 'water' || sl === 'waterway') {
                if (type === 'fill') {
                    vmSetPaint(map, layer.id, 'fill-color', colors.water);
                    try { vmSetPaint(map, layer.id, 'fill-outline-color', colors.water); } catch (_) {}
                }
                if (type === 'line') vmSetPaint(map, layer.id, 'line-color', colors.water);
            } else if (sl === 'park') {
                // Schutzgebiete / Nationalparks (eigener Source-Layer in OFM Liberty)
                const parkColor   = colors.farmland !== undefined ? colors.farmland : colors.green;
                const parkOutline = (applyOutlines && colors.outline !== undefined) ? colors.outline : parkColor;
                if (type === 'fill') {
                    vmSetPaint(map, layer.id, 'fill-color', parkColor);
                    if (applyOutlines) try { vmSetPaint(map, layer.id, 'fill-outline-color', parkOutline); } catch (_) {}
                }
                // park_outline ist ein separater line-Layer (rgba(228,241,215,1) im OFM-Standard)
                if (type === 'line' && applyOutlines) vmSetPaint(map, layer.id, 'line-color', parkOutline);
            } else if (sl === 'landcover' || sl === 'landuse') {
                // 3 Grün-Klassen: dunkles Grün (Wald), helles Grün (Wiesen/Parks), Land (sonstige Landnutzung)
                const isDark  = /wood|forest|scrub|wald|gehoelz/i.test(lid);
                const isLight = /grass|park|nature|meadow|farm|agri|allot|wetland|crop|orchard|vineyard|garden|land-vegetation|leisure|burial|gruen|heide|moor|acker|sport|friedhof/i.test(lid);
                let c;
                if (isDark)       c = colors.green;
                else if (isLight) c = colors.farmland !== undefined ? colors.farmland : colors.green;
                else              c = colors.land;
                if (type === 'fill' && layer.paint && layer.paint['fill-pattern']) {
                    // pattern fills (wetland) ignore fill-color: only soften them on dark land
                    vmSetPatternOpacity(map, layer, colors, 0.35);
                } else if (type === 'fill') {
                    vmSetPaint(map, layer.id, 'fill-color', c);
                    try { vmSetPaint(map, layer.id, 'fill-outline-color', c); } catch (_) {}
                } else if (type === 'line') {
                    // Separate Outline-Layer (z.B. landuse_overlay_line) → gleiche Farbe
                    vmSetPaint(map, layer.id, 'line-color', c);
                }
            } else if (sl === 'aeroway') {
                // Flughafen-Flächen und Rollwege ähnlich wie Nebenstraßen einfärben
                if (type === 'fill') {
                    vmSetPaint(map, layer.id, 'fill-color', colors.road_minor);
                    try { vmSetPaint(map, layer.id, 'fill-outline-color', colors.road_minor); } catch (_) {}
                }
                if (type === 'line') vmSetPaint(map, layer.id, 'line-color', colors.road_minor);
            } else if (sl === 'boundary') {
                // country / administrative boundaries
                if (type === 'line') {
                    try { vmSetPaint(map, layer.id, 'line-color', colors.boundary || colors.label); } catch (_) {}
                }
            } else if (sl === 'transportation' && type === 'fill' && layer.paint && layer.paint['fill-pattern']) {
                // hatched areas (pedestrian zones): the light pattern glares on dark land – tone it down
                vmSetPatternOpacity(map, layer, colors, 0.18);
            } else if (sl === 'transportation') {
                const isMajor = /motorway|trunk|primary|autobahn|bundesstr|landesstr/i.test(lid);
                const isCase  = /case|casing/i.test(lid);
                const isRail  = /rail|transit|subway|tram|light_rail|monorail|funicular|bahnstrecke|seilbahn|lift/i.test(lid);
                if (type === 'line') {
                    if (isCase) {
                        // Casing/Outline-Layer der Straßen — nur wenn customize_outlines aktiv
                        if (applyOutlines) {
                            const casingColor = colors.road_casing !== undefined ? colors.road_casing : colors.road_minor;
                            vmSetPaint(map, layer.id, 'line-color', casingColor);
                        }
                    } else {
                        let lineColor;
                        if (isRail)       lineColor = colors.rail !== undefined ? colors.rail : colors.road_minor;
                        else if (isMajor) lineColor = colors.road_major;
                        else              lineColor = colors.road_minor;
                        vmSetPaint(map, layer.id, 'line-color', lineColor);
                    }
                }
            } else if (sl === 'building') {
                const buildingOutline = (applyOutlines && colors.outline !== undefined) ? colors.outline : colors.building;
                if (type === 'fill' && /casing/.test(lid)) {
                    // VersaTiles: Umriss als eigene, leicht größere Fläche
                    if (applyOutlines) vmSetPaint(map, layer.id, 'fill-color', buildingOutline);
                } else if (type === 'fill') {
                    vmSetPaint(map, layer.id, 'fill-color', colors.building);
                    if (applyOutlines) try { vmSetPaint(map, layer.id, 'fill-outline-color', buildingOutline); } catch (_) {}
                } else if (type === 'line') {
                    // Separate Gebäude-Outline-Layer — nur wenn customize_outlines aktiv
                    if (applyOutlines) vmSetPaint(map, layer.id, 'line-color', buildingOutline);
                } else if (type === 'fill-extrusion') {
                    // 3D-Gebäude (dynamisch via vmAdd3dBuildings / add3dBuildings hinzugefügt)
                    vmSetPaint(map, layer.id, 'fill-extrusion-color', colors.building);
                }
            }
        } catch (_) { /* Einige Paint-Properties sind schreibgeschützt — ignorieren */ }
    }
}

/** Theme data of the endpoint, once per page and name (several maps, picker) – name → Promise<data|null> */
const VM_THEME_CACHE = new Map();

/** Theme data from the endpoint; versioned with config.themes_v so the browser may cache it */
function vmFetchTheme(themeName) {
    if (!VM_THEME_CACHE.has(themeName)) {
        let url = vmWithParam(vmEndpoint('theme'), 'name', themeName);
        const v = vmConfig().themes_v;
        if (v) url = vmWithParam(url, 'v', String(v));
        VM_THEME_CACHE.set(themeName, fetch(url, { credentials: 'same-origin' })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null));
    }
    return VM_THEME_CACHE.get(themeName);
}

/**
 * Load a theme (built-in or custom from the endpoint) and apply it. With {dark: true} a custom theme is replaced by
 * its dark counterpart (field "dark" of the theme data) when it has one. Stores the colours in map._vmThemeColors,
 * the styledata handler re-applies them after style changes.
 * @param {maplibregl.Map} map
 * @param {string} themeName
 * @param {{dark?: boolean}} [options]
 */
async function vmLoadAndApplyTheme(map, themeName, options = {}) {
    let colors;
    let baseStyle = null;
    const token = map._vmThemeToken = (map._vmThemeToken || 0) + 1;
    const stale = () => token !== map._vmThemeToken;
    // never leave the map invisible: reveal it on errors as well
    const reveal = () => { if (map._vmEl) map._vmEl.classList.add('vm-theme-ready'); };
    if (VM_BUILT_IN_THEMES[themeName]) {
        colors = VM_BUILT_IN_THEMES[themeName].colors;
    } else {
        if (!vmEndpoint('theme')) {
            console.warn('[maps] custom themes need the REDAXO endpoint – only built-in themes are available:', themeName);
            reveal();
            return;
        }
        let data = await vmFetchTheme(themeName);
        if (stale()) return;
        if (data && options.dark && typeof data.dark === 'string' && data.dark !== '' && data.dark !== themeName) {
            const darkData = VM_BUILT_IN_THEMES[data.dark] ? { colors: VM_BUILT_IN_THEMES[data.dark].colors } : await vmFetchTheme(data.dark);
            if (stale()) return;
            if (darkData) data = darkData;
        }
        if (!data) { VM_THEME_CACHE.delete(themeName); console.warn('[maps] theme not found:', themeName); reveal(); return; }
        colors = data.colors;
        if (typeof data.base_style === 'string') {
            const candidate = data.base_style.toLowerCase();
            if (VM_THEME_BASES.includes(candidate)) baseStyle = candidate;
        }
    }
    colors = vmDeriveThemeColors(colors || {});

    // base style of the theme (e.g. bright/positron): switch the style first, then apply
    if (baseStyle && map._vmBaseStyle !== baseStyle) {
        map._vmThemeColors = colors;
        vmSetStyleKeepingOwn(map, baseStyle);
        // reveal at the latest after 15 s when the style does not load
        const release = setTimeout(reveal, 15000);
        map.once('idle', () => { clearTimeout(release); if (!stale()) vmApplyTheme(map, map._vmThemeColors); reveal(); });
        return;
    }

    // store before applying, the styledata handler restores them
    map._vmThemeColors = colors;
    vmApplyTheme(map, colors);
    if (map._vmEl) vmRefreshMarkerColors(map._vmEl);
    reveal();
    // safety net: apply again on idle when tiles delayed the first application
    map.once('idle', () => {
        if (map._vmThemeColors && !stale()) vmApplyTheme(map, map._vmThemeColors);
        reveal();
    });
}

/**
 * setStyle() that keeps the own sources and layers (ids "vm-…": markers, route, GeoJSON, nearby) – no re-adding,
 * no lost click handlers. Language and 3D buildings are restored by the style.load/styledata handlers.
 */
function vmSetStyleKeepingOwn(map, style) {
    // fanned-out markers (leader lines, hidden originals) must not be carried into the new style
    if (map._vmEl) vmCollapseSpider(map._vmEl, false);
    if (typeof style === 'string') {
        map._vmBaseStyle = style.startsWith('http') ? style : vmResolveBaseStyle(style);
        map._vmNoLanguage = map._vmBaseStyle.startsWith('basemap-de') || !!vmParseLocalStyle(style);
    }
    const lang = map._vmLocal ? map._vmLocal.lang : (map._vmEl && map._vmEl.getAttribute('language')) || vmLang();
    vmNoteLocalStyle(map, style, lang);
    map.setStyle(typeof style === 'string' ? vmProxyStyleUrl(style, lang) : style, {
        diff: false,
        transformStyle: (previous, next) => {
            if (!previous) return next;
            const sources = Object.assign({}, next.sources);
            const own = (previous.layers || []).filter((l) => l.id.startsWith('vm-') && typeof l.source === 'string'
                && l.source.startsWith('vm-') && previous.sources && previous.sources[l.source]);
            own.forEach((l) => { sources[l.source] = previous.sources[l.source]; });
            return Object.assign({}, next, { sources, layers: [...(next.layers || []), ...own] });
        },
    });
}

/* ---------- Light / dark ---------- */

/**
 * Is the page dark? Checked in this order: REDAXO 6 backend (body.rex-theme-dark / .rex-theme-light, the core
 * dispatches rex:theme.change), data-theme / data-bs-theme / data-color-scheme / data-mode on <html> or <body>,
 * class dark/light on <html>, color-scheme of <html> (only "dark" or "light" alone), else prefers-color-scheme.
 */
function vmIsDarkPage() {
    const html = document.documentElement;
    const body = document.body;
    if (body) {
        if (body.classList.contains('rex-theme-dark')) return true;
        if (body.classList.contains('rex-theme-light')) return false;
    }
    for (const node of [html, body]) {
        if (!node) continue;
        const v = (node.getAttribute('data-theme') || node.getAttribute('data-bs-theme')
            || node.getAttribute('data-color-scheme') || node.getAttribute('data-mode') || '').toLowerCase();
        if (v === 'dark') return true;
        if (v === 'light') return false;
    }
    if (html.classList.contains('dark')) return true;
    if (html.classList.contains('light')) return false;
    const scheme = String(html.style.colorScheme || getComputedStyle(html).colorScheme || '').trim().toLowerCase().replace(/^only\s+/, '');
    if (scheme === 'dark') return true;
    if (scheme === 'light') return false;
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
}

/** dark-mode="on|off|auto" of the element, auto follows the page */
function vmIsDarkFor(el) {
    const mode = String(el.getAttribute('dark-mode') || 'auto').trim().toLowerCase();
    if (mode === 'on' || mode === 'dark' || mode === 'true') return true;
    if (mode === 'off' || mode === 'light' || mode === 'false') return false;
    return vmIsDarkPage();
}

function vmReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/** Camera move that respects prefers-reduced-motion (jumpTo instead of flyTo/easeTo) */
function vmMoveCamera(map, options, kind = 'fly') {
    if (vmReducedMotion()) {
        const { center, zoom, bearing, pitch } = options;
        const jump = {};
        if (center !== undefined) jump.center = center;
        if (zoom !== undefined) jump.zoom = zoom;
        if (bearing !== undefined) jump.bearing = bearing;
        if (pitch !== undefined) jump.pitch = pitch;
        map.jumpTo(jump);
    } else if (kind === 'ease') {
        map.easeTo(options);
    } else {
        map.flyTo(options);
    }
}

/** fitBounds() that respects prefers-reduced-motion */
function vmFitBounds(map, bounds, options = {}) {
    map.fitBounds(bounds, vmReducedMotion() ? Object.assign({}, options, { animate: false, duration: 0 }) : options);
}

function vmApplySchemeClass(node, dark) {
    if (!node) return;
    node.classList.toggle('vm-scheme-dark', dark);
    node.classList.toggle('vm-scheme-light', !dark);
}

/** Map elements that follow the page scheme (picker included via vmPickerInstance) */
const VM_SCHEME_ELEMENTS = new Set();
let vmSchemeWatching = false;

/** One watcher for the whole page: <html>/<body> attributes, prefers-color-scheme, rex:theme.change */
function vmWatchScheme() {
    if (vmSchemeWatching) return;
    vmSchemeWatching = true;
    let queued = false;
    const update = () => {
        if (queued) return;
        queued = true;
        setTimeout(() => { queued = false; vmSchemeChanged(); }, 0);
    };
    const opts = { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-bs-theme', 'data-color-scheme', 'data-mode'] };
    new MutationObserver(update).observe(document.documentElement, opts);
    if (document.body) new MutationObserver(update).observe(document.body, opts);
    const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    if (mq && mq.addEventListener) mq.addEventListener('change', update);
    document.addEventListener('rex:theme.change', update);
}

function vmSchemeChanged() {
    VM_SCHEME_ELEMENTS.forEach((el) => {
        if (!el.isConnected && !el._vmMap) { VM_SCHEME_ELEMENTS.delete(el); return; }
        vmUpdateAppearance(el);
    });
    const darkPage = vmIsDarkPage();
    if (vmPickerInstance && vmPickerInstance.dialog) vmApplySchemeClass(vmPickerInstance.dialog, darkPage);
    document.querySelectorAll('.vm-picker-field').forEach((field) => vmApplySchemeClass(field, darkPage));
}

function vmParseColorsAttr(el, name) {
    const raw = el.getAttribute(name);
    if (!raw) return null;
    try {
        const v = JSON.parse(raw);
        return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
    } catch (e) {
        console.warn('[maps] ' + name + ': invalid JSON', e);
        return null;
    }
}

/**
 * What the map shows for light or dark: {style, theme, colors}
 *   inline colours (theme-colors[-dark]) → base style stays, colours derived; dark without theme-colors-dark →
 *   vmDarkThemeColors(); named theme → built-in light themes get vmDarkThemeColors() of their colours (accent kept),
 *   custom themes load their "dark"
 *   counterpart (vmLoadAndApplyTheme); plain style → its dark counterpart (vmDarkStyleFor).
 */
function vmResolveAppearance(el, dark) {
    const cfg = vmConfig();
    const mapStyle = el.getAttribute('map-style') || cfg.style || 'liberty';
    const isRaster = VM_RASTER_STYLES.includes(mapStyle);
    const isUrl = mapStyle.startsWith('http');
    const isThemeStyle = !isRaster && !isUrl && !VM_OFM_STYLES.includes(mapStyle) && !VM_EXTRA_STYLES[mapStyle] && !vmParseLocalStyle(mapStyle);
    const light = isRaster ? null : vmParseColorsAttr(el, 'theme-colors');
    if (light) {
        const darkColors = vmParseColorsAttr(el, 'theme-colors-dark');
        const colors = !dark ? vmDeriveThemeColors(light)
            : (darkColors ? vmDeriveThemeColors(darkColors) : vmDarkThemeColors(light));
        return { style: isUrl ? mapStyle : vmResolveBaseStyle(mapStyle), theme: null, colors };
    }
    let theme = el.getAttribute('theme') || (isThemeStyle ? mapStyle : null)
        || (!el.hasAttribute('map-style') && !el.hasAttribute('theme') && !isRaster ? (cfg.theme_default || null) : null);
    if (theme && !isRaster) {
        const darkBuiltIn = dark ? vmDarkBuiltInColors(theme, VM_BUILT_IN_THEMES) : null;
        if (darkBuiltIn) return { style: mapStyle, theme: null, colors: darkBuiltIn };
        return { style: mapStyle, theme, colors: null };
    }
    return { style: dark && !isUrl ? vmDarkStyleFor(mapStyle) : mapStyle, theme: null, colors: null };
}

/** Apply the theme part of the current appearance (after load or after a switch) */
function vmApplyAppearanceTheme(el, map) {
    const a = el._vmAppearance;
    if (!a || VM_RASTER_STYLES.includes(a.style)) { el.classList.add('vm-theme-ready'); return; }
    if (a.colors) {
        map._vmThemeToken = (map._vmThemeToken || 0) + 1;
        map._vmThemeColors = a.colors;
        vmApplyTheme(map, a.colors);
        el.classList.add('vm-theme-ready');
    } else if (a.theme) {
        vmLoadAndApplyTheme(map, a.theme, { dark: !!el._vmDark });
    } else {
        map._vmThemeToken = (map._vmThemeToken || 0) + 1;
        map._vmThemeColors = null;
    }
    vmRefreshMarkerColors(el);
}

/** Re-evaluate light/dark and the theme attributes; switches smoothly (paint properties) when the style stays */
function vmUpdateAppearance(el) {
    const dark = vmIsDarkFor(el);
    vmApplySchemeClass(el, dark);
    vmApplySchemeClass(el._vmMarkerList, dark);
    const map = el._vmMap;
    if (!map || !el._vmAppearance) { el._vmDark = dark; return; }
    const next = vmResolveAppearance(el, dark);
    const prev = el._vmAppearance;
    const darkChanged = el._vmDark !== dark;
    el._vmDark = dark;
    const same = prev.style === next.style && prev.theme === next.theme && JSON.stringify(prev.colors) === JSON.stringify(next.colors);
    if (same && !darkChanged) return;
    el._vmAppearance = next;
    if (!map.getSource('satellite')) {
        if (prev.style !== next.style) {
            // the styledata handler re-applies map._vmThemeColors once the new style is there
            map._vmThemeColors = next.colors || null;
            vmSetStyleKeepingOwn(map, next.style);
            map.once('style.load', () => vmApplyAppearanceTheme(el, map));
        } else if (!same || (next.theme && darkChanged)) {
            vmApplyAppearanceTheme(el, map);
        }
    }
    vmRefreshMarkerColors(el);
    if (darkChanged) el.dispatchEvent(new CustomEvent('vectormap:appearance', { bubbles: true, detail: { dark } }));
}

/**
 * Setzt die Kartensprache durch direktes Manipulieren der text-field-Expressions
 * aller Symbol-Layer. Implementiert die offizielle OFM-Empfehlung (Issue #22):
 *   – name_XX  (OFM-internes Unterstriche-Feld, z. B. name_de)
 *   – name:XX  (OSM-Standard, z. B. name:de)
 *   – name     (lokaler/nativer Name als Fallback)
 * Non-Latin-Schriften (CJK, Arabisch …) werden zweizeilig dargestellt:
 *   name:latin + Zeilenumbruch + name:nonlatin
 * Straßen-/Autobahn-Nummern ('ref'-Expressions) werden übersprungen.
 * @param {maplibregl.Map} map
 * @param {string} lang  — ISO-639-1 (z. B. 'de', 'en', 'fr')
 */
function vmSetLanguage(map, lang) {
    // local maps: the Protomaps layers are built for one language – rebuild the style when it changes
    if (lang && map._vmLocal) {
        const short = String(lang).slice(0, 2);
        if (map._vmLocal.lang !== short) {
            map._vmLocal.lang = short;
            vmSetStyleKeepingOwn(map, map._vmLocal.name);
        }
        return;
    }
    if (!lang || !map.isStyleLoaded() || map._vmNoLanguage) return;
    // basemap.de (auch nach Stilwechsel in Demo/Picker): nur deutsche Namen – Beschriftung nicht umstellen
    const sources = map.getStyle().sources || {};
    if (Object.values(sources).some((src) => String(src.url || (src.tiles || [])[0] || '').includes('geodatenzentrum'))) return;
    // Zeilentrennzeichen: bei Linien/Highways Leerzeichen, sonst Zeilenumbruch
    const sepLine  = ' ';
    const sepOther = '\n';
    const layers = map.getStyle().layers;
    for (const layer of layers) {
        // nur Beschriftungen des Kartenstils (Vektorkacheln) – eigene Ebenen (Cluster-Zahlen, Regionen) behalten ihren Text
        if (layer.type !== 'symbol' || !layer['source-layer']) continue;
        try {
            const tf = map.getLayoutProperty(layer.id, 'text-field');
            // Leer oder nur ref-Expressions (Straßennummern) → überspringen
            if (tf === undefined || tf === null || tf === '') continue;
            if (Array.isArray(tf) && tf[0] === 'to-string' &&
                Array.isArray(tf[1]) && tf[1][0] === 'get' && tf[1][1] === 'ref') continue;

            const isLine = layer.id.includes('line') || layer.id.includes('highway');
            const sep    = isLine ? sepLine : sepOther;

            // Reihenfolge: OFM-Unterstriche → OSM-Doppelpunkt → nativer Name
            const parts = [
                ['get', 'name_' + lang],
                ['get', 'name:' + lang],
                ['get', 'name'],
            ];

            vmSetLayout(map, layer.id, 'text-field', [
                'case',
                ['has', 'name:nonlatin'],
                // Zweizeilig: bevorzugte-Sprache\nnon-latin (für Arabisch, CJK …)
                ['concat',
                    ['coalesce', ['get', 'name:' + lang], ['get', 'name:latin']],
                    sep,
                    ['get', 'name:nonlatin'],
                ],
                // Einzeilig: coalesce über name_XX, name:XX, name
                ['coalesce', ...parts],
            ]);
        } catch (_) { /* schreibgeschützte Layer ignorieren */ }
    }
}

/**
 * Wird vom Custom Element (connectedCallback) und von VectorMapPicker.initAll() aufgerufen.
 * Setzt Höhe sofort, baut die eigentliche Karte lazily via IntersectionObserver.
 * @param {HTMLElement} el
 */
let vmDefaultLabelCount = 0;

/* ---------- Map profiles (profile="…" on maps created by script; server-rendered maps arrive expanded) ---------- */

const VM_PROFILES = new Map();

/** Attributes of a profile from the endpoint maps_profile (one request per name and page) */
function vmLoadProfile(name) {
    const endpoint = vmConfig().profile;
    if (!endpoint) return Promise.resolve(null);
    if (!VM_PROFILES.has(name)) {
        const url = new URL(endpoint, location.href);
        url.searchParams.set('name', name);
        VM_PROFILES.set(name, fetch(url.href, { credentials: 'same-origin' })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null));
    }
    return VM_PROFILES.get(name);
}

/** Adds the attributes of the profile the element does not set itself (the element's attributes win) */
async function vmApplyProfile(el) {
    const name = el.getAttribute('profile');
    el.removeAttribute('profile');
    const data = name ? await vmLoadProfile(name) : null;
    if (!data || !data.attributes) return;
    Object.entries(data.attributes).forEach(([key, value]) => {
        if (el.hasAttribute(key) || value === false || value === null) return;
        el.setAttribute(key, value === true ? '' : (typeof value === 'object' ? JSON.stringify(value) : String(value)));
    });
    el.setAttribute('data-maps-profile', data.name || name);
}

function initVectorMap(el) {
    if (el._vmInitialized) return;
    if (el.hasAttribute('profile')) {
        if (el._vmProfilePending) return;
        el._vmProfilePending = true;
        vmApplyProfile(el).finally(() => { el._vmProfilePending = false; initVectorMap(el); });
        return;
    }
    el._vmInitialized = true;
    el.classList.add('vm-initialized');
    // labelled region; the default name comes from the lang files (aria-label overrides it)
    if (!el.hasAttribute('role')) el.setAttribute('role', 'region');
    if (!el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby')) {
        // several maps on a page need distinct names: "Karte", "Karte 2", …
        vmDefaultLabelCount++;
        el.setAttribute('aria-label', vmDefaultLabelCount > 1 ? vmT('map_label_n', { n: vmDefaultLabelCount }) : vmT('map_label'));
    }
    vmApplySchemeClass(el, vmIsDarkFor(el));
    VM_SCHEME_ELEMENTS.add(el);
    vmWatchScheme();

    // Höhe sofort setzen — Layout-Stabilität auch vor dem WebGL-Aufbau
    const height = el.getAttribute('height') || '400';
    el.style.display   = 'block';
    el.style.height    = /^\d+$/.test(height) ? height + 'px' : height;
    el.style.position  = 'relative';
    el.style.overflow  = 'hidden';
    el.style.setProperty('--vm-map-h', el.style.height);

    // Schmale Karte (Handy, enge Spalte): Klasse vm-compact – Routenplaner als einklappbare Leiste unten,
    // Seiten-Layout untereinander (vectormaps.css)
    if ('ResizeObserver' in window && !el._vmResizeObs) {
        el._vmResizeObs = new ResizeObserver(() => el.classList.toggle('vm-compact', el.clientWidth > 0 && el.clientWidth < 560));
        el._vmResizeObs.observe(el);
    }

    // Lazy init via IntersectionObserver — verhindert „Too many active WebGL contexts"
    // wenn viele <vectormap>-Elemente gleichzeitig auf der Seite vorhanden sind
    if ('IntersectionObserver' in window) {
        const obs = new IntersectionObserver((entries, o) => {
            if (!entries[0].isIntersecting) return;
            o.disconnect();
            vmEnqueueBuild(el);
        }, { rootMargin: '50px 0px' });
        obs.observe(el);
        return;
    }
    vmEnqueueBuild(el);
}

const VM_CONTROL_POSITIONS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

function vmNormalizeControlPosition(raw, fallback = 'top-right') {
    const pos = String(raw || '').toLowerCase();
    return VM_CONTROL_POSITIONS.includes(pos) ? pos : fallback;
}

function vmResolveClusterPosition(clusterRaw, fallback = 'top-right') {
    const cluster = String(clusterRaw || '').toLowerCase();
    if (cluster === 'left') return 'top-left';
    if (cluster === 'right') return 'top-right';
    if (VM_CONTROL_POSITIONS.includes(cluster)) return cluster;
    return fallback;
}

function vmResolveControlsPosition(el, fallback = 'top-right') {
    if (el.hasAttribute('controls-position')) {
        return vmNormalizeControlPosition(el.getAttribute('controls-position'), fallback);
    }
    return vmResolveClusterPosition(el.getAttribute('controls-cluster'), fallback);
}

function vmResolveButtonsBasePosition(el, fallback = 'top-right') {
    if (el.hasAttribute('buttons-position')) {
        return vmNormalizeControlPosition(el.getAttribute('buttons-position'), vmResolveControlsPosition(el, fallback));
    }
    return vmResolveControlsPosition(el, fallback);
}

function vmSetCornerVars(el, prefix, position, offsetPx = 10, stackOffset = 0, crossOffsetPx = null) {
    const pos = vmNormalizeControlPosition(position, null);
    if (!pos) return;

    const px = (n) => `${Math.max(0, Math.round(n))}px`;
    const base = Number(offsetPx) || 10;
    const stack = Number(stackOffset) || 0;
    const cross = null === crossOffsetPx ? base : (Number(crossOffsetPx) || 10);

    if (pos === 'top-left') {
        el.style.setProperty(`--${prefix}-top`, px(base + stack));
        el.style.setProperty(`--${prefix}-left`, px(cross));
        el.style.setProperty(`--${prefix}-right`, 'auto');
        el.style.setProperty(`--${prefix}-bottom`, 'auto');
    } else if (pos === 'top-right') {
        el.style.setProperty(`--${prefix}-top`, px(base + stack));
        el.style.setProperty(`--${prefix}-right`, px(cross));
        el.style.setProperty(`--${prefix}-left`, 'auto');
        el.style.setProperty(`--${prefix}-bottom`, 'auto');
    } else if (pos === 'bottom-left') {
        el.style.setProperty(`--${prefix}-bottom`, px(base + stack));
        el.style.setProperty(`--${prefix}-left`, px(cross));
        el.style.setProperty(`--${prefix}-right`, 'auto');
        el.style.setProperty(`--${prefix}-top`, 'auto');
    } else {
        el.style.setProperty(`--${prefix}-bottom`, px(base + stack));
        el.style.setProperty(`--${prefix}-right`, px(cross));
        el.style.setProperty(`--${prefix}-left`, 'auto');
        el.style.setProperty(`--${prefix}-top`, 'auto');
    }
}

function vmApplyOverlayPositions(el) {
    const reserve = vmCollectControlReserve(el);
    const edgeOffset = parseFloat(el.getAttribute('buttons-offset') || '10');
    const basePos = vmResolveButtonsBasePosition(el, 'top-right');
    const locatePos = vmNormalizeControlPosition(el.getAttribute('locate-position'), basePos);
    const satPos = vmNormalizeControlPosition(el.getAttribute('satellite-position'), basePos);
    const gap = parseFloat(el.getAttribute('buttons-gap') || '38');

    const locateBase = edgeOffset + (reserve[locatePos] || 0);
    vmSetCornerVars(el, 'vm-locate', locatePos, locateBase, 0, edgeOffset);

    // Nur bei gleicher Ecke stacken, sonst unabhängig platzieren
    const satStack = satPos === locatePos ? gap : 0;
    const satBase = edgeOffset + (reserve[satPos] || 0);
    vmSetCornerVars(el, 'vm-satellite', satPos, satBase, satStack, edgeOffset);
}

function vmCollectControlReserve(el) {
    const reserve = {
        'top-left': 0,
        'top-right': 0,
        'bottom-left': 0,
        'bottom-right': 0,
    };

    // Wenn die Karte bereits gerendert ist, echte Eckhöhen messen statt fixer Schätzwerte.
    const mapPane = el._vmMapContainer || null;
    const controlContainer = mapPane ? mapPane.querySelector('.maplibregl-control-container') : null;
    if (controlContainer) {
        VM_CONTROL_POSITIONS.forEach((pos) => {
            const corner = controlContainer.querySelector('.maplibregl-ctrl-' + pos);
            if (corner) {
                reserve[pos] = Math.max(0, Math.ceil(corner.offsetHeight || 0));
            }
        });
        return reserve;
    }

    if (!el.hasAttribute('no-navigation')) {
        const navPos = vmResolveControlsPosition(el, 'top-right');
        reserve[navPos] += 74;
    }

    if (el.hasAttribute('fullscreen')) {
        const fsFallback = vmResolveControlsPosition(el, 'top-right');
        const fsPos = vmNormalizeControlPosition(el.getAttribute('fullscreen-position'), fsFallback);
        reserve[fsPos] += 42;
    }

    return reserve;
}

function vmApplyRoutePanelPosition(el) {
    const panel = el._vmRoutePanel;
    if (!panel) return;
    const mapPane = el._vmMapContainer || el.querySelector('.vm-map-pane');

    const layout = String(el.getAttribute('route-panel-layout') || '').toLowerCase();
    if (layout === 'side-right' || layout === 'side-left') {
        panel.classList.add('vm-route-panel--side');
        el.classList.add('vm-route-layout-side');
        el.classList.toggle('vm-route-layout-left', layout === 'side-left');

        // initVectorMap setzt inline display:block/overflow:hidden.
        // Für Side-Layout überschreiben wir das explizit auf dem Host.
        el.style.display = 'flex';
        el.style.alignItems = 'stretch';
        el.style.gap = '12px';
        el.style.overflow = 'visible';

        if (mapPane) {
            mapPane.style.flex = '1 1 auto';
            mapPane.style.minWidth = '0';
            mapPane.style.height = '100%';
        }

        const w = String(el.getAttribute('route-panel-width') || '340');
        const width = /^\d+$/.test(w) ? (w + 'px') : w;
        el.style.setProperty('--vm-route-side-width', width);
        return;
    }

    panel.classList.remove('vm-route-panel--side');
    el.classList.remove('vm-route-layout-side', 'vm-route-layout-left');
    el.style.display = 'block';
    el.style.alignItems = '';
    el.style.gap = '';
    el.style.overflow = 'hidden';

    if (mapPane) {
        mapPane.style.flex = '';
        mapPane.style.minWidth = '';
        mapPane.style.height = '100%';
    }

    const pos = vmNormalizeControlPosition(el.getAttribute('route-panel-position'), 'top-left');
    vmSetCornerVars(el, 'vm-rp', pos, parseFloat(el.getAttribute('route-panel-offset') || '12'), 0);

    const preset = String(el.getAttribute('route-panel-style') || '').toLowerCase();
    panel.classList.remove('vm-route-panel--glass', 'vm-route-panel--contrast', 'vm-route-panel--brand');
    if (preset === 'glass' || preset === 'contrast' || preset === 'brand') {
        panel.classList.add('vm-route-panel--' + preset);
    }
}

function vmApplyControlsStylePreset(el) {
    const presetClasses = [
        'vm-controls-style-soft',
        'vm-controls-style-rail',
        'vm-controls-style-minimal',
        'vm-controls-style-bold',
    ];
    el.classList.remove(...presetClasses);

    const preset = String(el.getAttribute('controls-style') || '').toLowerCase();
    if (!preset) return;

    const allow = new Set(['soft', 'rail', 'minimal', 'bold']);
    if (allow.has(preset)) {
        el.classList.add('vm-controls-style-' + preset);
    }
}

function vmSetInfoHtml(el, html) {
    if (!el._vmInfoWindow) return;
    const box = el._vmInfoWindow.querySelector('.vm-info-window__content');
    if (box) box.innerHTML = String(html || '');
}

function vmFindDirectChildByClass(el, className) {
    for (let i = 0; i < el.children.length; i++) {
        const child = el.children[i];
        if (child.classList && child.classList.contains(className)) {
            return child;
        }
    }
    return null;
}

function vmExtractInlineInfoWindow(el) {
    if (el._vmInlineInfoRead) return;
    el._vmInlineInfoRead = true;

    const inlineInfo = vmFindDirectChildByClass(el, 'mapinfo');
    if (!inlineInfo) return;

    if (!el.hasAttribute('info-html')) {
        el.setAttribute('info-html', inlineInfo.innerHTML);
    }
    if (!el.hasAttribute('info-position') && inlineInfo.hasAttribute('data-position')) {
        el.setAttribute('info-position', inlineInfo.getAttribute('data-position') || 'top-left');
    }
    if (!el.hasAttribute('info-class') && inlineInfo.hasAttribute('data-class')) {
        el.setAttribute('info-class', inlineInfo.getAttribute('data-class') || '');
    }
    if (inlineInfo.hasAttribute('data-closable')) {
        el.setAttribute('info-closable', '');
    }

    inlineInfo.remove();
}

function vmApplyInfoWindow(el) {
    vmExtractInlineInfoWindow(el);
    const infoHtml = el.getAttribute('info-html');
    const infoVisible = el.getAttribute('info-visible');

    if (!infoHtml || infoVisible === 'false') {
        if (el._vmInfoWindow) el._vmInfoWindow.style.display = 'none';
        return;
    }

    if (!el._vmInfoWindow) {
        const wrap = document.createElement('div');
        wrap.className = 'vm-info-window';
        wrap.innerHTML = '<div class="vm-info-window__content"></div>';
        el.appendChild(wrap);
        el._vmInfoWindow = wrap;
    }

    const customClass = el.getAttribute('info-class');
    el._vmInfoWindow.className = 'vm-info-window' + (customClass ? ' ' + customClass : '');
    el._vmInfoWindow.style.display = '';
    vmSetInfoHtml(el, infoHtml);

    let closeBtn = el._vmInfoWindow.querySelector('.vm-info-window__close');
    if (el.hasAttribute('info-closable') && !closeBtn) {
        closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'vm-info-window__close';
        closeBtn.setAttribute('aria-label', vmT('info_close'));
        closeBtn.innerHTML = '<span aria-hidden="true">✕</span>';
        closeBtn.addEventListener('click', () => {
            el.setAttribute('info-visible', 'false');
            if (el._vmInfoWindow) el._vmInfoWindow.style.display = 'none';
        });
        el._vmInfoWindow.appendChild(closeBtn);
    } else if (!el.hasAttribute('info-closable') && closeBtn) {
        closeBtn.remove();
    }

    const infoPos = vmNormalizeControlPosition(el.getAttribute('info-position'), 'top-left');
    vmSetCornerVars(el, 'vm-info', infoPos, parseFloat(el.getAttribute('info-offset') || '12'), 0);
}

function vmAttachElementApi(el) {
    if (el._vmApiAttached) return;
    el._vmApiAttached = true;

    el.setInfoHtml = (html) => {
        el.setAttribute('info-html', String(html));
        if (el._vmMapBuilt) vmApplyInfoWindow(el);
    };
    el.showInfoWindow = () => {
        el.setAttribute('info-visible', 'true');
        if (el._vmMapBuilt) vmApplyInfoWindow(el);
    };
    el.hideInfoWindow = () => {
        el.setAttribute('info-visible', 'false');
        if (el._vmMapBuilt && el._vmInfoWindow) el._vmInfoWindow.style.display = 'none';
    };
    el.setInfoPosition = (pos) => {
        el.setAttribute('info-position', String(pos));
        if (el._vmMapBuilt) vmApplyInfoWindow(el);
    };
    el.setMarkers = (markers) => {
        el.setAttribute('markers', JSON.stringify(Array.isArray(markers) ? markers : []));
    };
    el.getMarkers = () => (el._vmMarkers ? el._vmMarkers.items.map((m) => Object.assign({}, m)) : []);
    el.openMarker = (index) => vmShowMarker(el, Number(index), { focus: false });
    el.setThemeColors = (light, dark = null) => {
        if (light) el.setAttribute('theme-colors', JSON.stringify(light)); else el.removeAttribute('theme-colors');
        if (dark) el.setAttribute('theme-colors-dark', JSON.stringify(dark)); else el.removeAttribute('theme-colors-dark');
    };
    el.setDarkMode = (mode) => el.setAttribute('dark-mode', String(mode || 'auto'));
    el.rebuild = () => vmRebuild(el);
    el.reloadGeoJson = () => { vmReloadGeoJson(el); };
    el.isDark = () => !!el._vmDark;
    if (!Object.getOwnPropertyDescriptor(el, 'map')) {
        Object.defineProperty(el, 'map', { configurable: true, get: () => el._vmMap || null });
    }
}

function vmObserveDynamicAttributes(el) {
    if (el._vmObserver) return;
    const dynamicAttrs = new Set([
        'controls-position', 'controls-cluster', 'fullscreen-position',
        'buttons-position', 'locate-position', 'satellite-position', 'buttons-offset', 'buttons-gap',
        'controls-style',
        'route-panel-position', 'route-panel-offset', 'route-panel-style',
        'info-html', 'info-position', 'info-offset', 'info-class', 'info-visible', 'info-closable',
        'dark-mode', 'theme-colors', 'theme-colors-dark', 'theme', 'map-style', 'scroll-protection',
        'markers', 'cluster', 'marker-list', 'categories', 'legend', 'legend-position',
        'marker-filter', 'marker-search', 'marker-near', 'text-alternative',
        'geojson', 'geojson-sources', 'geojson-map', 'geojson-filter', 'geojson-refresh', 'geojson-popup', 'geojson-color', 'geojson-opacity',
    ]);
    const appearanceAttrs = new Set(['dark-mode', 'theme-colors', 'theme-colors-dark', 'theme', 'map-style']);
    const markerAttrs = new Set(['markers', 'cluster', 'marker-list', 'categories', 'legend', 'legend-position',
        'marker-filter', 'marker-search', 'marker-near', 'text-alternative']);

    const observer = new MutationObserver((mutations) => {
        mutations.forEach((m) => {
            if (m.type !== 'attributes') return;
            if (!dynamicAttrs.has(m.attributeName)) return;
            if (appearanceAttrs.has(m.attributeName)) {
                vmUpdateAppearance(el);
                return;
            }
            if (markerAttrs.has(m.attributeName)) {
                if (m.attributeName.startsWith('legend') && el._vmLegend) { el._vmLegend.remove(); el._vmLegend = null; }
                if (el._vmMap) vmQueueMarkerRefresh(el);
                return;
            }
            if (m.attributeName.startsWith('geojson')) {
                vmReloadGeoJson(el);
                return;
            }
            if (m.attributeName.includes('info-')) {
                vmApplyInfoWindow(el);
                return;
            }
            if (m.attributeName.startsWith('route-panel-')) {
                vmApplyRoutePanelPosition(el);
                return;
            }
            if (m.attributeName === 'scroll-protection') {
                if (el._vmMap) vmUpdateScrollProtection(el, el._vmMap);
                return;
            }
            if (m.attributeName === 'controls-style') {
                vmApplyControlsStylePreset(el);
                return;
            }
            vmApplyOverlayPositions(el);
        });
    });

    observer.observe(el, { attributes: true });
    el._vmObserver = observer;
}

/**
 * Erstellt die MapLibre-Karte für ein <vectormap>-Element.
 * Wird von initVectorMap() aufgerufen — lazy sobald das Element in den Viewport scrollt.
 * @param {HTMLElement} el
 */
/** Alle aktiven Map-Instanzen (FIFO – älteste wird bei Limit destroyed) */
const VM_ACTIVE_MAPS = [];
const VM_MAX_MAPS = 10;

function vmRegisterMap(map) {
    VM_ACTIVE_MAPS.push(map);
    // entfernte Karten (Element weg, PJAX) aus der Liste nehmen – sonst wächst sie und hält alte Karten im Speicher
    map.once('remove', () => {
        const i = VM_ACTIVE_MAPS.indexOf(map);
        if (i !== -1) VM_ACTIVE_MAPS.splice(i, 1);
    });
    while (VM_ACTIVE_MAPS.length > VM_MAX_MAPS) {
        // die älteste Karte, die gerade nicht zu sehen ist (sichtbare nie abbauen)
        const visible = (m) => {
            const r = m.getContainer().getBoundingClientRect();
            return r.bottom > 0 && r.top < window.innerHeight;
        };
        const victim = VM_ACTIVE_MAPS.find((m) => m !== map && !visible(m));
        if (!victim) break;
        try { victim.remove(); } catch (_) { VM_ACTIVE_MAPS.splice(VM_ACTIVE_MAPS.indexOf(victim), 1); }
    }
}

/** Sequentielle Build-Queue — verhindert gleichzeitigen WebGL-Context-Aufbau */
const VM_BUILD_QUEUE = [];
let   VM_BUILD_RUNNING = false;

function vmEnqueueBuild(el) {
    VM_BUILD_QUEUE.push(el);
    if (!VM_BUILD_RUNNING) vmDrainBuildQueue();
}

function vmDrainBuildQueue() {
    if (VM_BUILD_QUEUE.length === 0) { VM_BUILD_RUNNING = false; return; }
    VM_BUILD_RUNNING = true;
    const el = VM_BUILD_QUEUE.shift();
    // ein Fehler bei einer Karte (z. B. kein WebGL2) darf die übrigen nicht aufhalten
    try { vmBuildMap(el); } catch (err) { vmShowMapError(el, err); }
    // 150 ms Pause zwischen Maps — WebGL-Context sauber aufgebaut
    setTimeout(vmDrainBuildQueue, 150);
}

/**
 * Fehlende Sprite-Icons durch ein leeres 1×1-Bild ersetzen (verhindert Console-Spam).
 * MapLibre 6: Bilder liefert setMissingStyleImageResolver (styleimagemissing meldet nur noch).
 */
function vmIgnoreMissingImages(map) {
    const pixel = (id) => {
        try { if (!map.hasImage(id)) map.addImage(id, { width: 1, height: 1, data: new Uint8ClampedArray(4) }); } catch (_) { /* map removed */ }
    };
    const resolve = (id) => {
        if (map.hasImage(id)) return undefined;
        // own marker symbols and clusters are drawn on demand, everything else becomes a blank pixel;
        // MapLibre awaits a returned Promise (URL icons load first)
        if (id.startsWith('vm-sym|')) return Promise.resolve(vmDrawSymbolImage(map, id)).then((ok) => { if (!ok) pixel(id); });
        if (id.startsWith('vm-cl|') && vmDrawClusterImage(map, id)) return undefined;
        pixel(id);
        return undefined;
    };
    if (typeof map.setMissingStyleImageResolver === 'function') map.setMissingStyleImageResolver(resolve);
    else map.on('styleimagemissing', (e) => resolve(e.id));
}

/** Statt einer leeren Fläche: Hinweis, warum die Karte fehlt (MapLibre 6 braucht WebGL2) */
function vmShowMapError(el, err) {
    console.warn('[maps] the map could not be created:', err);
    const gpu = err && (err.name === 'GPUInitializationError' || /webgl/i.test(String(err.message || '')));
    el.classList.add('vm-map-failed');
    const box = document.createElement('p');
    box.className = 'vm-map-error';
    box.textContent = gpu ? vmT('map_error_webgl') : vmT('map_error');
    // fallback content of the element (address, links) becomes visible below the note
    if (el._vmFallback) el._vmFallback.before(box);
    else (el._vmMapContainer || el).appendChild(box);
}

function vmBuildMap(el) {
    if (el._vmMapBuilt) return;
    // local maps need protomaps.js (PMTiles protocol, basemap layers) before the style can be built
    if (!vmProtomaps && vmUsesLocalStyle(el)) {
        vmLoadProtomaps().then(() => vmBuildMap(el), (err) => vmShowMapError(el, err));
        return;
    }
    el._vmMapBuilt = true;

    // center="lat,lng" hat Priorität, dann einzelne lat/lng-Attribute, sonst Deutschland-Mitte
    let startLat, startLng;
    const centerStr = el.getAttribute('center');
    const latAttr   = el.getAttribute('lat');
    const lngAttr   = el.getAttribute('lng');
    if (centerStr) {
        [startLat, startLng] = centerStr.split(',').map(Number);
    } else if (latAttr && lngAttr) {
        startLat = parseFloat(latAttr);
        startLng = parseFloat(lngAttr);
    } else {
        startLat = 51.165691;
        startLng = 10.451526;
    }
    const zoom        = parseFloat(el.getAttribute('zoom')      || '6');
    const pitch       = parseFloat(el.getAttribute('pitch')     || '0');
    const bearing     = parseFloat(el.getAttribute('bearing')   || '0');
    // light/dark and theme (defaults of the site: settings default_style / default_theme, see Maps::assets())
    const dark        = vmIsDarkFor(el);
    el._vmDark        = dark;
    vmApplySchemeClass(el, dark);
    const appearance  = vmResolveAppearance(el, dark);
    el._vmAppearance  = appearance;
    const mapStyle    = appearance.style;
    const controlsPos = vmResolveControlsPosition(el, 'top-right');
    const interactive = el.getAttribute('interactive') !== 'false';
    const minZoom     = el.hasAttribute('min-zoom') ? parseFloat(el.getAttribute('min-zoom')) : 0;
    const maxZoom     = el.hasAttribute('max-zoom') ? parseFloat(el.getAttribute('max-zoom')) : 22;
    // Sprache: Attribut > html[lang]-Attribut > navigator.language > 'de'
    const lang = el.getAttribute('language') || vmLang();
    const isRaster    = VM_RASTER_STYLES.includes(mapStyle);
    const hasTheme    = !isRaster && !!(appearance.theme || appearance.colors);

    // fallback content inside the element (address, link …): kept for screen readers, shown when the map fails
    const fallbackNodes = [...el.childNodes].filter((n) => (n.nodeType === 1
        ? !n.classList.contains('mapinfo') && !n.classList.contains('vm-fallback')
        : n.nodeType === 3 && n.textContent.trim() !== ''));
    if (fallbackNodes.length) {
        const fallback = document.createElement('div');
        fallback.className = 'vm-fallback';
        fallbackNodes.forEach((n) => fallback.appendChild(n));
        el.appendChild(fallback);
        el._vmFallback = fallback;
    }

    // map container
    const container = document.createElement('div');
    container.className = 'vm-map-pane';
    el.appendChild(container);
    el._vmMapContainer = container;

    const t = vmI18n();
    const map = new maplibregl.Map({
        container,
        style: vmProxyStyleUrl(mapStyle, lang),
        validateStyle: false,
        center: [startLng, startLat],
        zoom,
        minZoom,
        maxZoom,
        pitch,
        bearing,
        maxPitch: 60,
        interactive,
        attributionControl: !el.hasAttribute('no-attribution'),
        transformRequest: (url) => vmTransformRequest(url),
        locale: {
            'Map.Title': t.map_canvas,
            'NavigationControl.ZoomIn': t.zoom_in,
            'NavigationControl.ZoomOut': t.zoom_out,
            'NavigationControl.ResetBearing': t.reset_bearing,
            'AttributionControl.ToggleAttribution': t.attribution,
            'FullscreenControl.Enter': t.fullscreen,
            'FullscreenControl.Exit': t.fullscreen_exit,
            'Popup.Close': t.popup_close,
            'Marker.Title': t.marker,
            'CooperativeGesturesHandler.WindowsHelpText': t.scroll_zoom_hint,
            'CooperativeGesturesHandler.MacHelpText': t.scroll_zoom_hint_mac,
            'CooperativeGesturesHandler.MobileHelpText': t.touch_pan_hint,
        },
        // scroll protection: the page scrolls over the map, Ctrl/⌘ + wheel zooms, two fingers move the map
        cooperativeGestures: interactive && vmScrollProtection(el),
    });
    // MapLibre makes the canvas a region of its own; inside the labelled element it is the keyboard-operated widget
    map.getCanvas().setAttribute('role', 'application');
    // provider filters that compare missing numbers: fix before the first tiles are parsed (no console warnings)
    map.on('style.load', () => vmFixStyleFilters(map));

    el._vmMap = map;
    vmApplyControlsStylePreset(el);
    vmAttachElementApi(el);
    vmObserveDynamicAttributes(el);
    map._vmEl = el;  // Rueckwaerts-Referenz fuer Theme-Fade-in
    map._vmBaseStyle = mapStyle.startsWith('http') ? mapStyle : vmResolveBaseStyle(mapStyle);
    // basemap.de hat keine Namen in anderen Sprachen – Beschriftung nicht umstellen (sonst blieben Felder leer)
    map._vmNoLanguage = map._vmBaseStyle.startsWith('basemap-de');
    vmNoteLocalStyle(map, mapStyle, lang);
    vmRegisterMap(map);

    // show the map once the theme is applied (no flash of the unstyled map)
    if (hasTheme) {
        el.classList.add('vm-has-theme');
        // Einblend-Dauer per Attribut steuerbar: theme-transition="600" (ms), Default 350
        const tranMs = parseInt(el.getAttribute('theme-transition') || '350', 10);
        el.style.setProperty('--vm-theme-transition', (tranMs / 1000).toFixed(2) + 's');
    }

    // Fehlende Sprite-Icons stumm ignorieren (verhindert Console-Spam)
    vmIgnoreMissingImages(map);

    if (!el.hasAttribute('no-navigation')) {
        map.addControl(new maplibregl.NavigationControl(), controlsPos);
    }

    // Optional: Fullscreen-Control
    if (el.hasAttribute('fullscreen')) {
        const fsPos = vmNormalizeControlPosition(el.getAttribute('fullscreen-position'), controlsPos);
        const fs = new VMFullscreenControl();
        map.addControl(fs, fsPos);
        fs.joinNavigation();
    }

    if (el.hasAttribute('locate')) {
        vmAddLocateButton(el, map);
    }

    // export="png": save the map as image (with attribution)
    const exportFormats = vmParseExportFormats(el.getAttribute('export'));
    if (exportFormats.length) {
        map.addControl(new VMExportControl(el, exportFormats), vmNormalizeControlPosition(el.getAttribute('export-position'), controlsPos));
    }

    if (el.hasAttribute('show-satellite')) {
        vmAddSatelliteToggle(el, map, mapStyle);
    }

    vmApplyOverlayPositions(el);
    vmApplyInfoWindow(el);

    // Route-Panel (interaktive Adresssuche) — vor map.on('load') damit Panel sofort im DOM ist
    if (el.hasAttribute('route-panel')) {
        vmAddRoutePanel(el, map);
    }

    // „In Karten-App öffnen“ ohne Route-Panel: eigener Knopf auf der Karte
    if (el.hasAttribute('map-apps') && !el.hasAttribute('route-panel')) {
        const appsPos = vmNormalizeControlPosition(el.getAttribute('map-apps-position'), 'bottom-left');
        map.addControl(new VMMapAppsControl(el), appsPos);
    }

    const has3d = el.hasAttribute('3d');

    // Nearby-Suche hat eigenen load-Handler, damit Geolocation-Wartezeit korrekt gehandelt wird
    if (el.hasAttribute('nearby')) {
        const nearbyFilter = el.getAttribute('nearby');
        const nearbyRadius = parseInt(el.getAttribute('nearby-radius') || '1000', 10);
        const nearbyLabel  = el.getAttribute('nearby-label') || '';
        const nearbyLocate = el.hasAttribute('nearby-locate');

        map.on('load', () => {
            if (!isRaster) { vmSetLanguage(map, lang); vmFixExtrusionLayers(map); }
            if (has3d && !isRaster) vmAdd3dBuildings(map);
            vmAddMarkers(el, map);
            vmLoadGeoJson(el, map);
            vmApplyAppearanceTheme(el, map);
            if (nearbyLocate) {
                vmStartNearbyWithLocate(el, map, nearbyFilter, nearbyRadius, nearbyLabel);
            } else {
                const c = map.getCenter();
                vmFetchNearby(el, map, nearbyFilter, nearbyRadius, nearbyLabel, c.lat, c.lng);
            }
        });
    } else {
        map.on('load', () => {
            // Sprache setzen (nur bei Vektor-Stilen)
            if (!isRaster) { vmSetLanguage(map, lang); vmFixExtrusionLayers(map); }
            if (has3d && !isRaster) vmAdd3dBuildings(map);
            vmAddMarkers(el, map);
            vmLoadGeoJson(el, map);

            // Automatisches Routing nur wenn KEIN interaktives Panel vorhanden
            const routeFrom = el.getAttribute('route-from');
            const routeTo   = el.getAttribute('route-to');
            if (routeFrom && routeTo && !el.hasAttribute('route-panel')) {
                vmDrawRoute(el, map, routeFrom, routeTo, el.getAttribute('route-mode') || 'driving');
            }

            const flyTo = el.getAttribute('fly-to');
            if (flyTo) {
                const [fLat, fLng, fZoom] = flyTo.split(',').map(Number);
                const delay = parseInt(el.getAttribute('fly-delay') || '0', 10);

                // Erst fliegen wenn das Element wirklich im Viewport sichtbar ist
                const doFly = () => setTimeout(() => vmMoveCamera(map, {
                    center:   [fLng, fLat],
                    zoom:     fZoom || (zoom + 5),
                    duration: 2500,
                }), delay);

                if ('IntersectionObserver' in window) {
                    let hasFired = false;
                    const obs = new IntersectionObserver((entries) => {
                        if (!hasFired && entries[0].isIntersecting) {
                            hasFired = true;
                            obs.disconnect();
                            doFly();
                        }
                    }, { threshold: 0.25 });
                    obs.observe(el);
                } else {
                    // Fallback: sofort fliegen
                    doFly();
                }
            }

            // theme after routing/markers so that the layer order is right
            vmApplyAppearanceTheme(el, map);
        });
    }
    map.once('load', () => {
        el.classList.add('vm-map-ready');
        el.dispatchEvent(new CustomEvent('vectormap:ready', { bubbles: true, detail: { map } }));
    });
    // style switches (dark mode, satellite, theme base style): language again
    map.on('style.load', () => { if (map._vmStyleLoadedOnce) vmSetLanguage(map, el._vmLang); map._vmStyleLoadedOnce = true; });
    // Esc closes popups and spiderfied markers
    el.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        let handled = vmCloseMarkerPopup(el);
        if (!handled && el._vmLastPopup && el._vmLastPopup.isOpen()) { el._vmLastPopup.remove(); handled = true; }
        if (!handled) handled = vmCollapseSpider(el, true);
        if (handled) e.stopPropagation();
    }, { signal: vmSignal(el) });
    VM_SCHEME_ELEMENTS.add(el);
    vmWatchScheme();

    // Performance: vmFixExtrusionLayers nur einmal pro Style-Load ausführen.
    // Vorher lief die teure JSON.stringify-Schleife bei JEDEM styledata-Event,
    // was während flyTo()/Animationen die CPU auslastete und 3D-Gebäude ruckeln
    // ließ. Flag wird bei 'style.load' zurückgesetzt (z.B. nach Satellit-Toggle).
    if (!isRaster) {
        let _extrusionPatched = false;
        map.on('style.load', () => { _extrusionPatched = false; });
        map.on('styledata', () => {
            if (_extrusionPatched || !map.isStyleLoaded()) return;
            vmFixExtrusionLayers(map);
            _extrusionPatched = true;
        });
    }

    // styledata: 3D-Gebäude + Theme-Wiederherstellung (z.B. nach Satellit-Toggle)
    // Debounce-Flag verhindert Endlosschleife: setPaintProperty feuert selbst styledata
    map.on('styledata', () => {
        if (!map.isStyleLoaded() || map._vmApplyingTheme) return;
        // aktueller Stil zählt (Satellit kann umgeschaltet sein), nicht der Startwert
        const rasterNow = !!map.getSource('satellite');
        if (has3d && !rasterNow) vmAdd3dBuildings(map);
        if (map._vmThemeColors && !rasterNow) {
            map._vmApplyingTheme = true;
            vmApplyTheme(map, map._vmThemeColors);
            // Asynchron zuruecksetzen: styledata aus setPaintProperty kommt via rAF
            requestAnimationFrame(() => { map._vmApplyingTheme = false; });
        }
    });

    // Sprache über JS-API änderbar machen
    el._vmLang = lang;
    el.setLanguage = (newLang) => {
        el._vmLang = newLang;
        vmSetLanguage(map, newLang);
    };
}

function vmAdd3dBuildings(map) {
    if (map.getLayer('vm-el-3d')) return;
    const sources = map.getStyle().sources;
    const srcName = Object.keys(sources).find(k => sources[k].type === 'vector') || 'openmaptiles';
    map.addLayer({
        id:            'vm-el-3d',
        source:        srcName,
        'source-layer': 'building',
        filter:        ['!=', ['get', 'hide_3d'], true],
        type:          'fill-extrusion',
        minzoom:       15,
        paint: {
            'fill-extrusion-color':   '#aaa',
            'fill-extrusion-height':  ['interpolate', ['linear'], ['zoom'], 15, 0, 15.05, ['coalesce', ['get', 'render_height'], ['get', 'height'], 0]],
            'fill-extrusion-base':    ['interpolate', ['linear'], ['zoom'], 15, 0, 15.05, ['coalesce', ['get', 'render_min_height'], ['get', 'min_height'], 0]],
            'fill-extrusion-opacity': 0.85,
        },
    });
}

/** DOM element of a custom HTML pin (marker field html); symbols and URL icons are drawn as map images */
function vmCreateMarkerEl(m) {
    if (!m.html) return null;
    const div = document.createElement('div');
    div.className = 'vm-custom-marker';
    div.innerHTML = m.html;
    return div;
}

/** Accessible name of a popup dialog: its first heading (aria-labelledby), else the given fallback text */
function vmNamePopupDialog(popupEl, fallback) {
    const content = popupEl.querySelector('.maplibregl-popup-content') || popupEl;
    const heading = content.querySelector('h1, h2, h3, h4, h5, h6, .vm-popup-title, strong');
    if (heading && heading.textContent.trim()) {
        if (!heading.id) heading.id = 'vm-ph-' + Math.random().toString(36).slice(2, 8);
        popupEl.setAttribute('aria-labelledby', heading.id);
        popupEl.removeAttribute('aria-label');
        return;
    }
    const text = vmPlainText(fallback || '') || vmT('popup_label');
    popupEl.setAttribute('aria-label', text.length > 120 ? text.slice(0, 117) + '…' : text);
}

/**
 * Liefert den konfigurierten Fokusmodus für Popups.
 * Erlaubte Werte: restore | canvas | none
 * @param {HTMLElement|null|undefined} el
 * @param {'restore'|'canvas'|'none'} fallback
 * @returns {'restore'|'canvas'|'none'}
 */
function vmGetPopupFocusMode(el, fallback = 'restore') {
    const raw = el && el.getAttribute ? String(el.getAttribute('popup-focus-mode') || '').toLowerCase() : '';
    if (raw === 'restore' || raw === 'canvas' || raw === 'none') return raw;
    return fallback;
}

/**
 * Verbessert Keyboard-/Focus-Verhalten für Marker-Popups:
 * - Marker wird per Tastatur fokussier- und auslösbar
 * - Beim Öffnen via Tastatur erhält der Close-Button den Fokus
 * - Beim Schließen springt der Fokus zurück zum auslösenden Marker
 * @param {maplibregl.Marker} marker
 * @param {maplibregl.Popup} popup
 * @param {HTMLElement|null} el
 */
function vmBindPopupA11y(marker, popup, el = null) {
    // Hinweis: Alle Popups werden mit focusAfterOpen: false erzeugt. MapLibre würde sonst den Fokus
    // auf den Schließen-Button setzen – bei automatisch geöffneten Popups (z. B. route-to) scrollt
    // der Browser dann beim Seitenaufruf zur Karte. Den Fokus für Tastaturnutzer setzt diese Funktion.
    if (!marker || !popup) return;

    const triggerEl = marker.getElement && marker.getElement();
    if (!triggerEl) return;

    let openedViaKeyboard = false;
    let focusRestoreTarget = null;
    const focusMode = vmGetPopupFocusMode(el, 'restore');

    // Marker für Keyboard-Nutzung vorbereiten
    triggerEl.classList.add('vm-marker-focusable');
    if (!triggerEl.hasAttribute('tabindex')) {
        triggerEl.setAttribute('tabindex', '0');
    }
    if (!triggerEl.hasAttribute('role')) {
        triggerEl.setAttribute('role', 'button');
    }
    const popupText = vmPlainText(popup._content ? popup._content.textContent : '');
    if (popupText) triggerEl.setAttribute('aria-label', popupText.length > 120 ? popupText.slice(0, 117) + '…' : popupText);

    triggerEl.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        openedViaKeyboard = true;
        focusRestoreTarget = triggerEl;
        marker.togglePopup();
    });

    triggerEl.addEventListener('click', () => {
        openedViaKeyboard = false;
        focusRestoreTarget = triggerEl;
    });

    popup.on('open', () => {
        const popupEl = popup.getElement();
        if (!popupEl) return;
        vmKeepPopupInView(popup);

        popupEl.setAttribute('role', 'dialog');
        popupEl.setAttribute('aria-modal', 'false');
        vmNamePopupDialog(popupEl, triggerEl.getAttribute('aria-label') || triggerEl.getAttribute('title') || vmT('marker'));
        if (el) el._vmLastPopup = popup;

        const closeBtn = popupEl.querySelector('.maplibregl-popup-close-button');
        if (closeBtn) {
            closeBtn.setAttribute('aria-label', vmT('popup_close'));
            if (openedViaKeyboard) {
                requestAnimationFrame(() => closeBtn.focus());
            }
        }
        if (!openedViaKeyboard && el) vmAnnounce(el, vmT('popup_opened', { title: popupEl.getAttribute('aria-label') || vmT('marker') }));
    });

    popup.on('close', () => {
        if (focusMode === 'restore' && focusRestoreTarget && document.contains(focusRestoreTarget)) {
            focusRestoreTarget.focus();
        }
        openedViaKeyboard = false;
    });
}

/**
 * Fokusmanagement für Popups ohne Marker-Trigger (z.B. Layer-Klicks).
 * @param {maplibregl.Map} map
 * @param {maplibregl.Popup} popup
 * @param {HTMLElement|null} el
 */
function vmBindFeaturePopupA11y(map, popup, el = null) {
    if (!map || !popup) return;

    const canvas = map.getCanvas();
    if (!canvas.hasAttribute('tabindex')) canvas.setAttribute('tabindex', '0');

    const activeEl = document.activeElement;
    const restoreTarget = (el && activeEl && el.contains(activeEl)) ? activeEl : canvas;
    const focusMode = vmGetPopupFocusMode(el, 'canvas');

    popup.on('open', () => {
        const popupEl = popup.getElement();
        if (!popupEl) return;
        vmKeepPopupInView(popup);

        popupEl.setAttribute('role', 'dialog');
        popupEl.setAttribute('aria-modal', 'false');
        vmNamePopupDialog(popupEl, '');
        if (el) el._vmLastPopup = popup;

        const closeBtn = popupEl.querySelector('.maplibregl-popup-close-button');
        if (closeBtn) {
            closeBtn.setAttribute('aria-label', vmT('popup_close'));
            requestAnimationFrame(() => closeBtn.focus());
        }
    });

    popup.on('close', () => {
        if (focusMode === 'none') return;
        if (focusMode === 'canvas') {
            if (document.contains(canvas)) canvas.focus();
            return;
        }
        if (restoreTarget && document.contains(restoreTarget) && typeof restoreTarget.focus === 'function') {
            restoreTarget.focus();
        }
    });
}

/* ---------- Markers ----------------------------------------------------------------------------------------------
 * All markers live in one GeoJSON source ("vm-markers", clustered from VM_CLUSTER_THRESHOLD markers on) and are drawn
 * by symbol layers with generated images – fast for thousands of points. Marker symbols (shape, colours, icon, size)
 * become images "vm-sym|shape|fill|stroke|icon|iconColor|w|h|count", drawn on demand by the missing image resolver
 * (bundled icons as paths, URL icons recoloured: currentColor → icon colour). Empty fill/stroke take the theme accent
 * and ring, so a light/dark switch only changes the image ids. Markers come from the attribute markers and from the
 * points of GeoJSON sources (geojson, geojson-sources); categories (attribute categories) style them and the legend
 * toggles them. DOM elements exist only for
 *   – focus proxies: invisible buttons over the visible pins/clusters (keyboard, screen readers), capped,
 *   – custom pins (html), only while visible and not clustered,
 *   – spiderfied markers (inseparable markers fanned out with leader lines).
 * Markers at the same address (< 1 m) become one stacked pin with a combined popup.
 * ---------------------------------------------------------------------------------------------------------------- */

const VM_CLUSTER_THRESHOLD = 50;
const VM_PROXY_LIMIT = 150;
const VM_STACK_METERS = 1;
const VM_SPIDER_METERS = 5;
const VM_PIN_LAYER_FILTER = ['all', ['!', ['has', 'point_count']], ['==', ['get', 'custom'], 0]];

/** Scroll protection of a map element (attribute scroll-protection, site default) */
function vmScrollProtection(el) {
    return vmScrollProtectionFor(el.getAttribute('scroll-protection'), vmConfig().scroll_protection);
}

/** Switch the scroll protection of a map: off in fullscreen, otherwise as configured */
function vmUpdateScrollProtection(el, map) {
    const handler = map && map.cooperativeGestures;
    if (!handler || !map.scrollZoom) return;
    const fullscreen = el.classList.contains('vm-fs-pseudo')
        || (document.fullscreenElement || document.webkitFullscreenElement) === el;
    const on = vmScrollProtection(el) && !fullscreen && map.scrollZoom.isEnabled();
    if (on && !handler.isEnabled()) handler.enable();
    else if (!on && handler.isEnabled()) handler.disable();
}

/** Colours of pins and clusters from the current theme (dark-aware) */
function vmMarkerPalette(el) {
    const colors = (el._vmMap && el._vmMap._vmThemeColors) || null;
    const dark = !!el._vmDark;
    const accentRaw = (colors && vmParseHex(colors.accent) && colors.accent) || (dark ? VM_ACCENT_DARK : VM_ACCENT_LIGHT);
    const accent = vmToHex(vmParseHex(accentRaw));
    const ring = dark ? '#111318' : '#ffffff';
    return { accent, onAccent: vmReadableOn(accent), ring };
}

/** Same-origin URLs directly, everything else through the proxy (the PHP whitelist applies) */
function vmDataUrl(url) {
    return vmResolveDataUrl(url, location.origin, vmProxyUrl);
}

const VM_SYM_ICON_CACHE = new Map();

/** A URL icon as decoded image; SVG is fetched and recoloured (currentColor → colour), then loaded as blob: URL */
function vmLoadSymbolIcon(url, color) {
    const key = url + '|' + color;
    if (VM_SYM_ICON_CACHE.has(key)) return VM_SYM_ICON_CACHE.get(key);
    const promise = (async () => {
        const src = vmDataUrl(url);
        if (!src) return null;
        let objectUrl = '';
        if (/\.svg(\?|#|$)/i.test(url)) {
            try {
                const res = await fetch(src);
                if (res.ok) {
                    let svg = await res.text();
                    if (color) svg = svg.replace(/currentColor/g, color);
                    objectUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
                }
            } catch (_) { /* plain image below */ }
        }
        const img = new Image();
        img.src = objectUrl || src;
        try {
            await img.decode();
        } catch (_) {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            console.warn('[maps] marker icon could not be loaded:', url);
            return null;
        }
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        return img;
    })();
    VM_SYM_ICON_CACHE.set(key, promise);
    return promise;
}

/** Draw a symbol image on demand (MapLibre asks through the missing image resolver); URL icons → Promise */
function vmDrawSymbolImage(map, id) {
    // vm-sym|shape|fill|stroke|icon|iconColor|w|h|count
    const [, shapeRaw, fill, stroke, iconEnc, iconColorRaw, wRaw, hRaw, count] = id.split('|');
    let icon = '';
    try { icon = decodeURIComponent(iconEnc || ''); } catch (_) { icon = ''; }
    const shape = VM_PIN_SHAPES[shapeRaw] && !(shapeRaw === 'none' && (count || !icon)) ? shapeRaw : 'pin';
    const geo = VM_PIN_SHAPES[shape];
    const w = parseFloat(wRaw) || geo.w;
    const h = parseFloat(hRaw) || geo.h;
    const iconColor = iconColorRaw || (shape === 'none' ? fill : (vmParseHex(fill) ? vmReadableOn(fill) : '#ffffff'));
    const kind = count ? '' : vmIconKind(icon);
    const draw = (img) => {
        try { if (map.hasImage(id)) return true; } catch (_) { return false; } // map removed meanwhile
        const ratio = 2;
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(w * ratio);
        canvas.height = Math.ceil(h * ratio);
        const ctx = canvas.getContext('2d');
        if (!ctx) return false;
        ctx.scale((ratio * w) / geo.w, (ratio * h) / geo.h);
        if (shape === 'none') {
            if (img) ctx.drawImage(img, 0, 0, geo.w, geo.h);
        } else {
            const outline = new Path2D(geo.d);
            ctx.fillStyle = fill;
            ctx.fill(outline);
            ctx.lineWidth = 2;
            ctx.strokeStyle = stroke;
            ctx.stroke(outline);
            const [cx, cy, box] = geo.icon;
            ctx.fillStyle = iconColor;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            if (count) {
                ctx.font = 'bold ' + (count.length > 2 ? 9 : 11) + 'px system-ui, sans-serif';
                ctx.fillText(count, cx, cy + 0.5);
            } else if (kind === 'name') {
                ctx.save();
                ctx.translate(cx - box / 2, cy - box / 2);
                ctx.scale(box / 24, box / 24);
                ctx.strokeStyle = iconColor;
                ctx.lineWidth = 2.2;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                VM_PIN_ICONS[icon].forEach((d) => ctx.stroke(new Path2D(d)));
                ctx.restore();
            } else if (kind === 'url') {
                if (img) ctx.drawImage(img, cx - box / 2, cy - box / 2, box, box);
            } else if (kind === 'text') {
                ctx.font = Math.round(box * 0.9) + 'px system-ui, sans-serif';
                ctx.fillText(icon, cx, cy + 1);
            } else if (shape === 'pin' || shape === 'drop') {
                ctx.beginPath();
                ctx.arc(cx, cy, 4, 0, Math.PI * 2);
                ctx.fillStyle = stroke;
                ctx.fill();
            }
        }
        try {
            if (!map.hasImage(id)) map.addImage(id, ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: ratio });
        } catch (_) { return false; }
        return true;
    };
    if (kind === 'url') return vmLoadSymbolIcon(icon, iconColor).then(draw, () => draw(null));
    return draw(null);
}

/** Draw cluster images on demand */
function vmDrawClusterImage(map, id) {
    // vm-cl|accent|onAccent|ring|label
    const [, accent, onAccent, ring, label] = id.split('|');
    const ratio = 2;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const size = label.length >= 4 ? 48 : label.length === 3 ? 42 : label.length === 2 ? 36 : 32;
    canvas.width = size * ratio;
    canvas.height = size * ratio;
    ctx.scale(ratio, ratio);
    const c = size / 2;
    ctx.beginPath();
    ctx.arc(c, c, c - 1, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.28;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(c, c, c - 5, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = ring;
    ctx.stroke();
    ctx.fillStyle = onAccent;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, c, c + 0.5);
    if (!map.hasImage(id)) map.addImage(id, ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: ratio });
    return true;
}

/** icon-image expressions for the current palette (empty fill/stroke → accent/ring) */
function vmPinImageExpr(pal) {
    return ['concat', 'vm-sym|', ['get', 'shape'], '|',
        ['case', ['==', ['get', 'fill'], ''], pal.accent, ['get', 'fill']], '|',
        ['case', ['==', ['get', 'stroke'], ''], pal.ring, ['get', 'stroke']], '|',
        ['get', 'icon'], '|', ['get', 'ic'], '|', ['to-string', ['get', 'w']], '|', ['to-string', ['get', 'h']], '|',
        ['case', ['>', ['get', 'n'], 1], ['to-string', ['get', 'n']], '']];
}
function vmClusterImageExpr(pal) {
    return ['concat', 'vm-cl|', pal.accent, '|', pal.onAccent, '|', pal.ring, '|', ['to-string', ['get', 'point_count_abbreviated']]];
}

function vmParseJsonAttr(el, name, fallback) {
    const raw = el.getAttribute(name);
    if (!raw) return fallback;
    try {
        return JSON.parse(raw);
    } catch (e) {
        console.warn('[maps] ' + name + ': invalid JSON', e);
        return fallback;
    }
}

function vmParseMarkersAttr(el) {
    const list = vmParseJsonAttr(el, 'markers', []);
    return Array.isArray(list) ? list : [];
}

/** Category rules (attribute categories): {key: {label, color, icon, shape, stroke, icon_color, size}}, "*" = default */
function vmParseCategories(el) {
    const cats = vmParseJsonAttr(el, 'categories', null);
    return cats && typeof cats === 'object' && !Array.isArray(cats) ? cats : null;
}

/** Markers of the attribute and the points of all GeoJSON sources, normalized, with their symbol */
function vmCollectMarkerItems(el) {
    const raw = vmParseMarkersAttr(el).slice();
    (el._vmGeoSources || []).forEach((src) => { if (src.points) raw.push(...src.points); });
    const cats = vmParseCategories(el);
    const items = raw.map((m, i) => vmNormalizeMarker(m, i)).filter(Boolean);
    items.forEach((m, i) => {
        m.index = i;
        const src = m.source && (el._vmGeoSources || []).find((s) => s.key === m.source);
        const rule = Object.assign({}, src ? src.defaults : null, vmResolveCategory(m.category, cats));
        m.symbol = vmSymbolSpec(m, rule);
    });
    return items;
}

/** Legend key of a marker: its category when a rule (or, without rules, any category) exists, else '' (others) */
function vmLegendKey(m, cats) {
    if (!m.category) return '';
    if (!cats) return m.category;
    return cats[m.category] && m.category !== '*' ? m.category : '';
}

/** Create the marker state (once per map) and set the data; maps without markers get no source/layers */
function vmAddMarkers(el, map) {
    const geoPoints = (el._vmGeoSources || []).some((s) => s.points && s.points.length);
    if (!el._vmMarkers && !el.hasAttribute('markers') && !geoPoints) return;
    if (!el._vmMarkers) el._vmMarkers = ({
        src: 'vm-markers', items: [], groups: [], syms: [], hidden: new Set(), proxies: new Map(),
        spider: null, popup: null, cluster: null, clusterMaxZoom: 16,
    });
    vmSetMarkerData(el, map, !el._vmMarkers.drawn);
    el._vmMarkers.drawn = true;
}

/** Debounced re-render after attribute changes */
function vmQueueMarkerRefresh(el) {
    clearTimeout(el._vmMarkerTimer);
    el._vmMarkerTimer = setTimeout(() => {
        if (!el._vmMap || !el.classList.contains('vm-map-ready')) return; // the load handler adds them
        vmAddMarkers(el, el._vmMap);
    }, 0);
}

/** Popup, spider or focus on a marker: data updates (GeoJSON refresh) wait until the user is done */
function vmMarkersBusy(el) {
    const state = el._vmMarkers;
    const map = el._vmMap;
    if (!state || !map) return false;
    const active = document.activeElement;
    return !!(state.popup || state.spider
        || (active && active !== map.getCanvas() && map.getCanvasContainer().contains(active)));
}

function vmSetMarkerData(el, map, initial) {
    const state = el._vmMarkers;
    const cats = vmParseCategories(el);
    const items = vmCollectMarkerItems(el);
    // legend/filter toggles and the search (marker-search) decide what is shown – markers, clusters and list alike
    const query = state.query || '';
    const visible = items.filter((m) => !state.hidden.has(vmLegendKey(m, cats)) && vmMarkerMatches(m, query, vmCategoryLabel(m, cats)));
    state.items = items;
    state.visible = visible;
    state.cats = cats;
    state.deferred = false;
    state.groups = vmGroupMarkers(visible, VM_STACK_METERS).map((grp) => grp.map((i) => visible[i].index));
    // data version: features of the source carry it, so stale features (setData is async) are never read with new groups
    state.version = (state.version || 0) + 1;
    vmCollapseSpider(el, false);
    vmCloseMarkerPopup(el, false);
    // markers changed: proxies are rebuilt
    state.proxies.forEach((m) => m.remove());
    state.proxies.clear();

    const defaultSym = vmSymbolSpec({}, null);
    state.syms = state.groups.map((g) => {
        if (g.length === 1) return items[g[0]].symbol;
        // a stack keeps the look of its markers when they share it, the number replaces the icon
        const first = items[g[0]].symbol;
        const same = g.every((i) => items[i].symbol.fill === first.fill && items[i].symbol.shape === first.shape);
        const base = same && first.shape !== 'none' ? first : defaultSym;
        return Object.assign({}, base, { icon: '' });
    });
    const features = state.groups.map((g, gi) => {
        const first = items[g[0]];
        const sym = state.syms[gi];
        return {
            type: 'Feature',
            properties: {
                g: gi, v: state.version, n: g.length, lat: first.lat, custom: g.length === 1 && first.html ? 1 : 0,
                shape: sym.shape, fill: sym.fill, stroke: sym.stroke, icon: encodeURIComponent(sym.icon), ic: sym.iconColor,
                w: sym.w, h: sym.h, anchor: sym.anchor, top: g.length > 1 ? 1 : 0,
            },
            geometry: { type: 'Point', coordinates: [first.lng, first.lat] },
        };
    });
    const data = { type: 'FeatureCollection', features };
    // the total decides, so toggling categories does not switch clustering
    const cluster = vmShouldCluster(items.length, el.getAttribute('cluster'), VM_CLUSTER_THRESHOLD);

    // clustering can only be switched by re-creating the source
    if (map.getSource(state.src) && state.cluster !== cluster) {
        ['vm-markers-cluster', 'vm-markers-pin'].forEach((id) => { if (map.getLayer(id)) map.removeLayer(id); });
        map.removeSource(state.src);
    }
    state.cluster = cluster;
    state.clusterMaxZoom = Math.min(16, Math.max(0, Math.floor(map.getMaxZoom()) - 1));
    if (!map.getSource(state.src)) {
        map.addSource(state.src, {
            type: 'geojson',
            data,
            cluster,
            clusterRadius: 48,
            clusterMaxZoom: state.clusterMaxZoom,
        });
        vmAddMarkerLayers(el, map);
    } else {
        map.getSource(state.src).setData(data);
    }
    vmBindMarkerHandlers(el, map);
    vmRenderMarkerTools(el);
    vmRenderLegend(el);
    vmRenderMarkerList(el);
    vmRenderTextAlternative(el);

    if (initial && visible.length > 1 && el.getAttribute('fit-bounds') !== 'false') vmFitMarkerBounds(map, visible);
    vmQueueMarkerDomSync(el);
}

function vmAddMarkerLayers(el, map) {
    const pal = vmMarkerPalette(el);
    map.addLayer({
        id: 'vm-markers-pin',
        type: 'symbol',
        source: 'vm-markers',
        filter: VM_PIN_LAYER_FILTER,
        layout: {
            'icon-image': vmPinImageExpr(pal),
            'icon-anchor': ['get', 'anchor'],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            // southern pins in front, stacks (count badge) above single pins
            'symbol-sort-key': ['+', ['-', 0, ['get', 'lat']], ['*', ['get', 'top'], 1000]],
        },
    });
    map.addLayer({
        id: 'vm-markers-cluster',
        type: 'symbol',
        source: 'vm-markers',
        filter: ['has', 'point_count'],
        layout: {
            'icon-image': vmClusterImageExpr(pal),
            'icon-allow-overlap': true,
            // clusters always show and take their place: place names of the base map underneath give way instead
            // of being printed through the count ("10" over "Köln")
            'icon-ignore-placement': false,
        },
    });
}

/** New palette (theme or light/dark changed): new image ids, the resolver draws them */
function vmRefreshMarkerColors(el) {
    const map = el && el._vmMap;
    if (!map || !el._vmMarkers) return;
    const pal = vmMarkerPalette(el);
    try {
        if (map.getLayer('vm-markers-pin')) map.setLayoutProperty('vm-markers-pin', 'icon-image', vmPinImageExpr(pal));
        if (map.getLayer('vm-markers-cluster')) map.setLayoutProperty('vm-markers-cluster', 'icon-image', vmClusterImageExpr(pal));
        if (map.getLayer('vm-markers-spider')) map.setPaintProperty('vm-markers-spider', 'line-color', pal.accent);
    } catch (_) { /* style switching */ }
    el.style.setProperty('--vm-marker-accent', pal.accent);
    el.style.setProperty('--vm-marker-on-accent', pal.onAccent);
    el.style.setProperty('--vm-marker-ring', pal.ring);
    // the legend carries inline SVG with the palette colours
    vmRenderLegend(el, true);
    vmRenderMarkerTools(el, true);
}

function vmBindMarkerHandlers(el, map) {
    const state = el._vmMarkers;
    if (state.bound) return;
    state.bound = true;
    map.on('click', 'vm-markers-cluster', (e) => {
        const f = e.features && e.features[0];
        if (f) vmActivateCluster(el, f.properties.cluster_id, f.geometry.coordinates.slice(), false);
    });
    map.on('click', 'vm-markers-pin', (e) => {
        const f = e.features && e.features[0];
        if (f) vmActivateGroup(el, f.properties.g, false);
    });
    ['vm-markers-cluster', 'vm-markers-pin'].forEach((layer) => {
        map.on('mouseenter', layer, () => map.getCanvasContainer().classList.add('vm-pointer'));
        map.on('mouseleave', layer, () => map.getCanvasContainer().classList.remove('vm-pointer'));
    });
    // spiderfied markers collapse on zoom and on clicks elsewhere on the map
    map.on('zoomstart', () => vmCollapseSpider(el, false));
    map.on('click', (e) => {
        if (!state.spider) return;
        const hit = map.queryRenderedFeatures(e.point, { layers: ['vm-markers-cluster', 'vm-markers-pin'].filter((l) => map.getLayer(l)) });
        if (!hit.length) vmCollapseSpider(el, false);
    });
    map.on('moveend', () => vmQueueMarkerDomSync(el));
    map.on('sourcedata', (e) => { if (e.sourceId === state.src && e.isSourceLoaded) vmQueueMarkerDomSync(el); });
}

/** Zoom into a cluster, or spiderfy its leaves when they cannot be separated by zooming */
async function vmActivateCluster(el, clusterId, center, viaKeyboard) {
    const map = el._vmMap;
    const state = el._vmMarkers;
    const source = map.getSource(state.src);
    if (!source) return;
    let zoom;
    try { zoom = await source.getClusterExpansionZoom(clusterId); } catch (_) { return; }
    const maxZoom = map.getMaxZoom();
    let leaves = null;
    if (zoom > maxZoom || map.getZoom() >= maxZoom - 0.01 || zoom > 16) {
        try { leaves = await source.getClusterLeaves(clusterId, 60, 0); } catch (_) { leaves = null; }
    }
    if (leaves && leaves.length) {
        const groups = leaves.map((f) => f.properties.g);
        const pts = groups.map((g) => state.items[state.groups[g][0]]);
        if (zoom > maxZoom || vmGroupMarkers(pts, VM_SPIDER_METERS).length === 1 || map.getZoom() >= maxZoom - 0.01) {
            vmSpiderfy(el, center, groups, viaKeyboard);
            return;
        }
    }
    state.focusAfterMove = viaKeyboard ? { lng: center[0], lat: center[1] } : null;
    vmMoveCamera(map, { center, zoom: Math.min(zoom, maxZoom) }, 'ease');
}

/** Screen box of a drawn symbol at a point */
function vmSymbolBox(p, sym) {
    const halfW = Math.max(8, sym.w / 2 - 3);
    const top = sym.anchor === 'bottom' ? p.y - sym.h : p.y - sym.h / 2;
    const bottom = sym.anchor === 'bottom' ? p.y : p.y + sym.h / 2;
    return [[p.x - halfW, top], [p.x + halfW, bottom]];
}

/** Click/Enter on a pin: overlapping pins → spiderfy, otherwise the popup (combined for stacked markers) */
function vmActivateGroup(el, g, viaKeyboard, trigger = null) {
    const map = el._vmMap;
    const state = el._vmMarkers;
    const first = state.items[state.groups[g][0]];
    const near = map.queryRenderedFeatures(vmSymbolBox(map.project([first.lng, first.lat]), state.syms[g]), { layers: ['vm-markers-pin'] });
    const groups = [...new Set(near.map((f) => f.properties.g))];
    if (!groups.includes(g)) groups.unshift(g);
    if (groups.length > 1 && !(state.spider && state.spider.groups.includes(g))) {
        vmSpiderfy(el, [first.lng, first.lat], groups, viaKeyboard);
        return;
    }
    vmOpenGroupPopup(el, g, [first.lng, first.lat], { focus: viaKeyboard, trigger });
}

/** Popup offsets for a symbol (anchor bottom: above the tip, center: around the middle) */
function vmPopupOffset(sym) {
    const w = sym ? sym.w : 26;
    const h = sym ? sym.h : 36;
    const bottomAnchored = !sym || sym.anchor === 'bottom';
    const up = bottomAnchored ? h : h / 2;
    const down = bottomAnchored ? 0 : h / 2;
    const mid = bottomAnchored ? -h / 2 : 0;
    return {
        center: [0, mid], top: [0, down], 'top-left': [0, down], 'top-right': [0, down],
        bottom: [0, -up], 'bottom-left': [0, -up], 'bottom-right': [0, -up], left: [w / 2, mid], right: [-w / 2, mid],
    };
}

/** Popup for a group of markers (one marker or a stack at one address); highlight = index of a stacked marker */
function vmOpenGroupPopup(el, g, lngLat, { focus = false, trigger = null, sym = null, highlight = null } = {}) {
    const map = el._vmMap;
    const state = el._vmMarkers;
    const members = state.groups[g].map((i) => state.items[i]);
    vmCloseMarkerPopup(el, false);
    const t = vmI18n();
    const wrap = document.createElement('div');
    let label;
    if (members.length === 1) {
        const m = members[0];
        label = vmMarkerName(m, vmT('marker_fallback', { n: m.index + 1 }));
        wrap.className = 'vm-popup';
        wrap.innerHTML = vmMarkerPopupHtml(m, t.website) || '<strong class="vm-popup-title">' + vmEscapeHtml(label) + '</strong>';
    } else {
        // stacked markers: one popup with all of them, headings + content, scrollable and keyboard-reachable
        label = vmT('stack_label', { count: members.length });
        const headingId = 'vm-stack-' + Math.random().toString(36).slice(2, 8);
        wrap.className = 'vm-popup vm-popup--stack';
        wrap.innerHTML = '<h2 class="vm-popup-stack-heading" id="' + headingId + '">' + vmEscapeHtml(label) + '</h2>'
            + '<ol class="vm-popup-stack" tabindex="0" aria-labelledby="' + headingId + '">'
            + members.map((m) => {
                const name = vmMarkerName(m, vmT('marker_fallback', { n: m.index + 1 }));
                const body = m.popup ? vmMarkerPopupHtml(m, t.website)
                    : (m.address ? '<p class="vm-popup-address">' + vmEscapeHtml(m.address) + '</p>' : '')
                      + (m.url ? '<p class="vm-popup-link"><a href="' + vmEscapeHtml(m.url) + '">' + vmEscapeHtml(t.website) + '</a></p>' : '');
                return '<li data-vm-index="' + m.index + '"' + (m.index === highlight ? ' class="vm-popup-current" aria-current="true"' : '') + '>'
                    + '<h3 class="vm-popup-title">' + vmEscapeHtml(name) + '</h3>' + (m.popup ? '<div>' + body + '</div>' : body) + '</li>';
            }).join('')
            + '</ol>';
    }
    const popup = new maplibregl.Popup({ focusAfterOpen: false, offset: vmPopupOffset(sym || state.syms[g]), maxWidth: '320px', className: 'vm-marker-popup' })
        .setLngLat(lngLat)
        .setDOMContent(wrap)
        .addTo(map);
    vmKeepPopupInView(popup);
    const popupEl = popup.getElement();
    popupEl.setAttribute('role', 'dialog');
    popupEl.setAttribute('aria-label', label);
    const closeBtn = popupEl.querySelector('.maplibregl-popup-close-button');
    if (closeBtn) closeBtn.setAttribute('aria-label', t.popup_close);
    const current = wrap.querySelector('.vm-popup-current');
    if (current) current.parentElement.scrollTop = current.offsetTop - current.parentElement.offsetTop;
    const restore = trigger || (document.activeElement && el.contains(document.activeElement) ? document.activeElement : null);
    state.popup = popup;
    state.popupGroup = g;
    vmMarkListActive(el, members.map((m) => m.index));
    popup.on('close', () => {
        if (state.popup === popup || state.popup === null) { state.popup = null; state.popupGroup = null; vmMarkListActive(el, []); }
        const mode = vmGetPopupFocusMode(el, 'restore');
        if (mode !== 'none' && restore && restore.isConnected && popup._vmRestoreFocus !== false) restore.focus({ preventScroll: true });
        if (state.deferred && !state.spider) vmQueueMarkerRefresh(el);
    });
    if (focus) requestAnimationFrame(() => (closeBtn || popupEl).focus({ preventScroll: true }));
    // opened by mouse or from code: the focus stays, so screen readers hear it from the live region
    else vmAnnounce(el, vmT('popup_opened', { title: label }));
    el.dispatchEvent(new CustomEvent('vectormap:markeropen', {
        bubbles: true,
        detail: { marker: members.length === 1 ? Object.assign({}, members[0]) : null, markers: members.map((m) => Object.assign({}, m)) },
    }));
    return popup;
}

/**
 * Keep an open popup inside the map: limit the height of a list of places to the map and pan the map
 * so that the whole popup is visible (a popup at the edge would otherwise be cut off).
 */
function vmKeepPopupInView(popup) {
    requestAnimationFrame(() => {
        const map = popup._map;
        const popupEl = popup.getElement();
        if (!map || !popupEl) return;
        const box = map.getContainer().getBoundingClientRect();
        const list = popupEl.querySelector('.vm-popup-stack');
        if (list) list.style.maxHeight = Math.max(80, Math.min(220, box.height - 140)) + 'px';
        const r = popupEl.getBoundingClientRect();
        const pad = 10;
        let dx = 0;
        let dy = 0;
        if (r.top < box.top + pad) dy = r.top - box.top - pad;
        else if (r.bottom > box.bottom - pad) dy = Math.min(r.bottom - box.bottom + pad, r.top - box.top - pad);
        if (r.left < box.left + pad) dx = r.left - box.left - pad;
        else if (r.right > box.right - pad) dx = Math.min(r.right - box.right + pad, r.left - box.left - pad);
        if (dx || dy) map.panBy([dx, dy], { duration: vmReducedMotion() ? 0 : 250 });
    });
}

/** Close the marker popup; true when one was open. restoreFocus=false when another popup replaces it */
function vmCloseMarkerPopup(el, restoreFocus = true) {
    const state = el._vmMarkers;
    if (!state || !state.popup) return false;
    const popup = state.popup;
    state.popup = null;
    if (!restoreFocus) popup._vmRestoreFocus = false;
    popup.remove();
    return true;
}

/** Hide the original pins of spiderfied groups (the fanned-out pins replace them) */
function vmSetSpiderFilter(el, groups) {
    const map = el._vmMap;
    if (!map || !map.getLayer('vm-markers-pin')) return;
    const filter = groups && groups.length
        ? ['all', ...VM_PIN_LAYER_FILTER.slice(1), ['!', ['in', ['get', 'g'], ['literal', groups]]]]
        : VM_PIN_LAYER_FILTER;
    try { map.setFilter('vm-markers-pin', filter); } catch (_) { /* style switching */ }
}

/** Fan out markers around a centre: leader lines (layer), focusable pins (DOM); returns [{g, pos, btn, sym}] */
function vmSpiderfy(el, center, groups, viaKeyboard) {
    const map = el._vmMap;
    const state = el._vmMarkers;
    vmCollapseSpider(el, false);
    vmCloseMarkerPopup(el, false);
    const pal = vmMarkerPalette(el);
    const origin = map.project(center);
    const offsets = vmSpiralPositions(groups.length);
    const legs = [];
    const container = document.createElement('div');
    container.className = 'vm-spider';
    container.setAttribute('role', 'group');
    container.setAttribute('aria-label', vmT('spider_label', { count: groups.length }));
    const markers = [];
    const entries = [];
    const iconUrl = (u) => vmDataUrl(u);
    groups.forEach((g, i) => {
        const pos = map.unproject([origin.x + offsets[i].x, origin.y + offsets[i].y]);
        legs.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [center, [pos.lng, pos.lat]] } });
        const members = state.groups[g].map((idx) => state.items[idx]);
        const first = members[0];
        const sym = state.syms[g];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vm-spider-pin';
        const name = members.length > 1 ? vmT('stack_label', { count: members.length }) : vmMarkerName(first, vmT('marker_fallback', { n: first.index + 1 }));
        btn.setAttribute('aria-label', name);
        const custom = members.length === 1 && first.html;
        if (custom) {
            btn.classList.add('vm-spider-pin--custom');
            const node = vmCreateMarkerEl(first);
            if (node) btn.appendChild(node);
        } else {
            btn.innerHTML = vmSymbolSvg(sym, pal, members.length, iconUrl);
        }
        const anchor = custom ? (first.anchor || 'bottom') : sym.anchor;
        btn.addEventListener('keydown', (e) => vmMoveFocusByKey(e, [...container.querySelectorAll('.vm-spider-pin')]));
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const popup = vmOpenGroupPopup(el, g, [pos.lng, pos.lat], { focus: e.detail === 0, trigger: btn, sym: custom ? { w: 30, h: 30, anchor } : sym });
            popup._vmFromSpider = true;
        });
        const marker = new maplibregl.Marker({ element: btn, anchor })
            .setLngLat(pos)
            .addTo(map);
        markers.push(marker);
        container.appendChild(btn);
        entries.push({ g, pos: [pos.lng, pos.lat], btn, sym: custom ? { w: 30, h: 30, anchor } : sym });
    });
    // group for screen readers: the pins stay positioned by MapLibre, the group only names them
    const host = map.getCanvasContainer();
    markers.forEach((m) => m.getElement().setAttribute('data-vm-spider', '1'));
    const legsData = { type: 'FeatureCollection', features: legs };
    if (map.getSource('vm-markers-spider')) map.getSource('vm-markers-spider').setData(legsData);
    else {
        map.addSource('vm-markers-spider', { type: 'geojson', data: legsData });
        map.addLayer({
            id: 'vm-markers-spider',
            type: 'line',
            source: 'vm-markers-spider',
            paint: { 'line-color': pal.accent, 'line-width': 1.5, 'line-opacity': 0.9 },
        }, map.getLayer('vm-markers-pin') ? 'vm-markers-pin' : undefined);
    }
    vmSetSpiderFilter(el, groups);
    // MapLibre markers are positioned children of the canvas container – move them into the labelled group
    host.appendChild(container);
    markers.forEach((m) => container.appendChild(m.getElement()));
    state.spider = { groups, markers, container, trigger: document.activeElement && el.contains(document.activeElement) ? document.activeElement : null };
    if (viaKeyboard && markers[0]) requestAnimationFrame(() => markers[0].getElement().focus({ preventScroll: true }));
    return entries;
}

/** Collapse spiderfied markers; true when there were some. restoreFocus: back to the cluster/pin proxy */
function vmCollapseSpider(el, restoreFocus) {
    const state = el._vmMarkers;
    if (!state || !state.spider) return false;
    const { markers, container, trigger } = state.spider;
    state.spider = null;
    if (state.popup && state.popup._vmFromSpider) vmCloseMarkerPopup(el, false);
    markers.forEach((m) => m.remove());
    container.remove();
    const map = el._vmMap;
    if (map && map.getSource('vm-markers-spider')) map.getSource('vm-markers-spider').setData({ type: 'FeatureCollection', features: [] });
    vmSetSpiderFilter(el, null);
    if (restoreFocus && trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
    if (state.deferred && !state.popup) vmQueueMarkerRefresh(el);
    return true;
}

/* --- DOM for visible features: focus proxies and custom pins --- */

function vmQueueMarkerDomSync(el) {
    if (el._vmMarkerSyncQueued) return;
    el._vmMarkerSyncQueued = true;
    setTimeout(() => { el._vmMarkerSyncQueued = false; vmSyncMarkerDom(el); }, 60);
}

function vmSyncMarkerDom(el) {
    const map = el._vmMap;
    const state = el._vmMarkers;
    if (!map || !state || !map.getSource(state.src)) return;
    const bounds = map.getBounds();
    const seen = new Map();
    let features = [];
    try { features = map.querySourceFeatures(state.src); } catch (_) { return; }
    // the worker has not applied the latest setData yet (search, filter): wait for its sourcedata event
    if (features.some((f) => f.properties && !f.properties.cluster && f.properties.v !== state.version)) return;
    for (const f of features) {
        const p = f.properties || {};
        const key = p.cluster ? 'c' + p.cluster_id : 'g' + p.g;
        if (seen.has(key)) continue;
        const [lng, lat] = f.geometry.coordinates;
        if (!bounds.contains([lng, lat])) continue;
        seen.set(key, { key, lng, lat, p });
    }
    // reading order: top to bottom, left to right
    const center = map.getCenter();
    let list = [...seen.values()];
    if (list.length > VM_PROXY_LIMIT) {
        list.sort((a, b) => Math.hypot(a.lng - center.lng, a.lat - center.lat) - Math.hypot(b.lng - center.lng, b.lat - center.lat));
        list = list.slice(0, VM_PROXY_LIMIT);
    }
    list.sort((a, b) => (b.lat - a.lat) || (a.lng - b.lng));
    const wanted = new Set(list.map((x) => x.key));

    // remove what is no longer visible (keep the focused one until focus moves)
    for (const [key, marker] of state.proxies) {
        if (wanted.has(key)) continue;
        const node = marker.getElement();
        if (node.contains(document.activeElement)) continue;
        marker.remove();
        state.proxies.delete(key);
    }
    for (const item of list) {
        if (state.proxies.has(item.key)) continue;
        state.proxies.set(item.key, vmCreateProxy(el, item));
    }
    // DOM order = tab order (only when focus is not on a proxy, moving a focused node would blur it)
    const host = map.getCanvasContainer();
    const focusInside = [...state.proxies.values()].some((m) => m.getElement().contains(document.activeElement));
    if (!focusInside) list.forEach((item) => { const m = state.proxies.get(item.key); if (m) host.appendChild(m.getElement()); });
}

function vmCreateProxy(el, item) {
    const map = el._vmMap;
    const state = el._vmMarkers;
    const p = item.p;
    const btn = document.createElement('button');
    btn.type = 'button';
    let anchor = 'bottom';
    if (p.cluster) {
        btn.className = 'vm-marker-proxy vm-marker-proxy--cluster';
        btn.setAttribute('aria-label', vmT('cluster_label', { count: p.point_count }));
        anchor = 'center';
        btn.addEventListener('click', (e) => { e.stopPropagation(); vmActivateCluster(el, p.cluster_id, [item.lng, item.lat], e.detail === 0); });
    } else {
        const members = state.groups[p.g].map((i) => state.items[i]);
        const first = members[0];
        const name = members.length > 1 ? vmT('stack_label', { count: members.length }) : vmMarkerName(first, vmT('marker_fallback', { n: first.index + 1 }));
        btn.setAttribute('aria-label', name);
        if (p.custom) {
            btn.className = 'vm-marker-custom';
            const custom = vmCreateMarkerEl(first);
            if (custom) btn.appendChild(custom);
            anchor = first.anchor || 'bottom';
        } else {
            const sym = state.syms[p.g];
            btn.className = 'vm-marker-proxy vm-marker-proxy--' + sym.shape;
            // CSSOM (CSP-safe): the focus ring follows the size of the drawn symbol
            btn.style.width = sym.w + 'px';
            btn.style.height = sym.h + 'px';
            anchor = sym.anchor;
        }
        btn.addEventListener('click', (e) => { e.stopPropagation(); vmActivateGroup(el, p.g, e.detail === 0, btn); });
    }
    // arrow keys, Home, End: next/previous place (reading order), Enter opens, Esc closes (element handler)
    btn.addEventListener('keydown', (e) => vmMarkerProxyKeydown(el, e));
    return new maplibregl.Marker({ element: btn, anchor }).setLngLat([item.lng, item.lat]).addTo(map);
}

/* --- legend (attribute legend): categories with symbol and count, toggles unless legend="static" --- */

/** Legend entries: the category rules in their order (or the categories found), then "others" */
function vmLegendEntries(el) {
    const state = el._vmMarkers;
    const cats = state.cats;
    const counts = new Map();
    state.items.forEach((m) => { const k = vmLegendKey(m, cats); counts.set(k, (counts.get(k) || 0) + 1); });
    const keys = cats ? Object.keys(cats).filter((k) => k !== '*' && counts.has(k)) : [...counts.keys()].filter((k) => k !== '');
    if (counts.has('')) keys.push('');
    return keys.map((key) => {
        const rule = key === '' ? (cats && cats['*']) || null : (cats && cats[key]) || null;
        const label = key === '' ? vmT('category_other') : String((rule && rule.label) || key);
        const sample = state.items.find((m) => vmLegendKey(m, cats) === key);
        return { key, label, count: counts.get(key) || 0, sym: sample ? sample.symbol : vmSymbolSpec({}, rule) };
    });
}

function vmRenderLegend(el, recolor = false) {
    const state = el._vmMarkers;
    const mode = el.getAttribute('legend');
    if (mode === null || mode === 'false' || !state) {
        if (el._vmLegend) { el._vmLegend.remove(); el._vmLegend = null; }
        return;
    }
    const entries = vmLegendEntries(el);
    const toggles = mode !== 'static';
    const pos = vmNormalizeControlPosition(el.getAttribute('legend-position') || 'below', 'below');
    const overlay = (el.getAttribute('legend-position') || 'below') !== 'below';
    const signature = [toggles, overlay, pos, entries.map((e) => e.key).join('\u0001')].join('|');
    let wrap = el._vmLegend;
    if (wrap && wrap._vmSignature !== signature) { wrap.remove(); wrap = el._vmLegend = null; }
    const pal = vmMarkerPalette(el);
    const iconUrl = (u) => vmDataUrl(u);
    const small = (sym) => Object.assign({}, sym, { w: Math.round((sym.w * 20) / sym.h), h: 20 });
    if (!wrap) {
        const titleId = 'vm-lg-' + Math.random().toString(36).slice(2, 8);
        wrap = document.createElement(toggles ? 'fieldset' : 'div');
        wrap.className = 'vm-legend' + (overlay ? ' vm-legend--overlay vm-legend--' + pos : '');
        if (!toggles) { wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-labelledby', titleId); }
        wrap.innerHTML = (toggles ? '<legend class="vm-legend-title">' : '<p class="vm-legend-title" id="' + titleId + '">')
            + vmEscapeHtml(vmT('legend')) + (toggles ? '</legend>' : '</p>')
            + '<ul class="vm-legend-items">'
            + entries.map((e) => '<li class="vm-legend-entry" data-vm-cat="' + vmEscapeHtml(e.key) + '">'
                + (toggles ? '<label class="vm-legend-item"><input type="checkbox" class="vm-legend-check">' : '<span class="vm-legend-item">')
                + '<span class="vm-legend-symbol"></span><span class="vm-legend-label"></span>'
                + (toggles ? '</label>' : '</span>') + '</li>').join('')
            + '</ul>'
            + (toggles ? '<p class="vm-sr-only vm-legend-status" role="status" aria-live="polite"></p>' : '');
        wrap._vmSignature = signature;
        if (toggles) {
            wrap.addEventListener('change', (e) => {
                const input = e.target.closest('.vm-legend-check');
                if (!input) return;
                const key = input.closest('[data-vm-cat]').getAttribute('data-vm-cat');
                if (input.checked) state.hidden.delete(key); else state.hidden.add(key);
                vmSetMarkerData(el, el._vmMap, false);
                const status = wrap.querySelector('.vm-legend-status');
                if (status) status.textContent = vmT('legend_status', { count: state.visible.length, total: state.items.length });
            });
        }
        if (overlay) el.appendChild(wrap);
        else vmPlaceBelow(el, wrap, VM_BELOW_ORDER.legend);
        el._vmLegend = wrap;
        recolor = true;
    }
    if (overlay) vmApplySchemeClass(wrap, !!el._vmDark);
    entries.forEach((e) => {
        const li = [...wrap.querySelectorAll('.vm-legend-entry')].find((n) => n.getAttribute('data-vm-cat') === e.key);
        if (!li) return;
        li.querySelector('.vm-legend-label').textContent = vmT('legend_item', { label: e.label, count: e.count });
        if (recolor) li.querySelector('.vm-legend-symbol').innerHTML = vmSymbolSvg(small(e.sym), pal, 1, iconUrl);
        const input = li.querySelector('.vm-legend-check');
        if (input) input.checked = !state.hidden.has(e.key);
    });
}

/* --- marker list (attribute marker-list) --- */

function vmRenderMarkerList(el) {
    const state = el._vmMarkers;
    if (!el.hasAttribute('marker-list')) {
        if (el._vmMarkerList) { el._vmMarkerList.remove(); el._vmMarkerList = null; }
        return;
    }
    let wrap = el._vmMarkerList;
    if (!wrap) {
        wrap = document.createElement('section');
        wrap.className = 'vm-marker-list';
        const headingId = 'vm-ml-' + Math.random().toString(36).slice(2, 8);
        wrap.setAttribute('aria-labelledby', headingId);
        wrap.innerHTML = '<h2 class="vm-marker-list-heading" id="' + headingId + '"></h2><ol class="vm-marker-list-items"></ol>';
        // below the map (after tools and legend below the map); it follows the page colours
        vmPlaceBelow(el, wrap, VM_BELOW_ORDER.list);
        el._vmMarkerList = wrap;
        wrap.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-vm-index]');
            if (btn) vmShowMarker(el, parseInt(btn.dataset.vmIndex, 10), { focus: true, trigger: btn });
        });
    }
    const visible = state.visible || state.items;
    wrap.querySelector('.vm-marker-list-heading').textContent = vmT('marker_list') + ' (' + vmT('marker_list_count', { count: visible.length }) + ')';
    const ol = wrap.querySelector('.vm-marker-list-items');
    const fallback = (m) => vmT('marker_fallback', { n: m.index + 1 });
    // "near me": nearest first, with the distance
    const rows = state.origin ? vmSortByDistance(visible, state.origin) : visible.map((marker) => ({ marker, meters: null }));
    const lang = vmLang();
    ol.innerHTML = rows.map(({ marker: m, meters }) => '<li><button type="button" class="vm-marker-list-item" data-vm-index="' + m.index + '">'
        + '<span class="vm-marker-list-title">' + vmEscapeHtml(vmMarkerName(m, fallback(m))) + '</span>'
        + (m.address && m.title ? '<span class="vm-marker-list-address">' + vmEscapeHtml(m.address) + '</span>' : '')
        + (meters !== null ? '<span class="vm-marker-list-distance">' + vmEscapeHtml(vmT('marker_distance', { distance: vmFormatDistance(meters, lang) })) + '</span>' : '')
        + '</button></li>').join('')
        || '<li class="vm-marker-list-empty">' + vmEscapeHtml(vmT('marker_search_none')) + '</li>';
}

function vmMarkListActive(el, indices) {
    const wrap = el._vmMarkerList;
    if (!wrap) return;
    wrap.querySelectorAll('[aria-current]').forEach((b) => b.removeAttribute('aria-current'));
    indices.forEach((i) => wrap.querySelector('button[data-vm-index="' + i + '"]')?.setAttribute('aria-current', 'true'));
}

/** Bring one marker into view (unclustered) and open its popup; hidden (category off) → false */
function vmShowMarker(el, index, { focus = false, trigger = null } = {}) {
    const map = el._vmMap;
    const state = el._vmMarkers;
    if (!map || !state || !state.items[index]) return Promise.resolve(false);
    const g = state.groups.findIndex((grp) => grp.includes(index));
    if (g < 0) return Promise.resolve(false);
    const m = state.items[index];
    vmCollapseSpider(el, false);
    vmCloseMarkerPopup(el, false);
    const minZoom = state.cluster ? state.clusterMaxZoom + 1 : 14;
    const zoom = Math.min(map.getMaxZoom(), Math.max(map.getZoom(), minZoom));
    return new Promise((resolve) => {
        const open = () => {
            // still hidden by a nearby marker (< 5 m)? → fan out and open this marker's popup on its fanned-out pin
            const near = [];
            state.groups.forEach((grp, gi) => {
                if (gi !== g && vmDistanceMeters(state.items[grp[0]], m) <= VM_SPIDER_METERS) near.push(gi);
            });
            if (near.length) {
                const entries = vmSpiderfy(el, [m.lng, m.lat], [g, ...near], false) || [];
                const entry = entries.find((e) => e.g === g);
                if (state.spider) state.spider.trigger = trigger;
                if (entry) {
                    const popup = vmOpenGroupPopup(el, g, entry.pos, { focus, trigger: trigger || entry.btn, sym: entry.sym, highlight: index });
                    popup._vmFromSpider = true;
                }
            } else {
                vmOpenGroupPopup(el, g, [m.lng, m.lat], { focus, trigger, highlight: index });
            }
            resolve(true);
        };
        const target = map.getCenter();
        if (Math.abs(map.getZoom() - zoom) < 0.01 && Math.abs(target.lng - m.lng) < 1e-9 && Math.abs(target.lat - m.lat) < 1e-9) open();
        else {
            map.once('moveend', open);
            vmMoveCamera(map, { center: [m.lng, m.lat], zoom, duration: 800 });
        }
    });
}

/** Fit the view to all markers */
function vmFitMarkerBounds(map, markers) {
    const first = [markers[0].lng, markers[0].lat];
    const bounds = markers.reduce((b, m) => b.extend([m.lng, m.lat]), new maplibregl.LngLatBounds(first, first));
    vmFitBounds(map, bounds, { padding: 60, maxZoom: 16, duration: 500 });
}

/* --- below the map: fixed order of the generated blocks (tools, legend, list, text alternative) --- */

const VM_BELOW_ORDER = { tools: 10, legend: 20, list: 30, alt: 40 };

/** Insert a generated block after the element, behind the blocks with a lower order */
function vmPlaceBelow(el, node, order) {
    node._vmBelowOrder = order;
    let ref = el;
    while (ref.nextElementSibling && ref.nextElementSibling._vmBelowOrder !== undefined && ref.nextElementSibling._vmBelowOrder < order) {
        ref = ref.nextElementSibling;
    }
    ref.after(node);
}

/* --- live region: announcements for screen readers (popup opened, filter results, export) --- */

function vmAnnounce(el, text) {
    let live = el._vmLive;
    if (!live || !live.isConnected) {
        live = document.createElement('p');
        live.className = 'vm-sr-only vm-live';
        live.setAttribute('role', 'status');
        live.setAttribute('aria-live', 'polite');
        el.appendChild(live);
        el._vmLive = live;
    }
    // clear first, so the same text is announced again
    live.textContent = '';
    clearTimeout(el._vmLiveTimer);
    el._vmLiveTimer = setTimeout(() => { live.textContent = text; }, 60);
}

/* --- keyboard: arrow keys between marker buttons (proxies, fanned-out pins) --- */

/** Arrow keys / Home / End move the focus within nodes; true when handled */
function vmMoveFocusByKey(e, nodes) {
    if (e.altKey || e.ctrlKey || e.metaKey) return false;
    const i = nodes.indexOf(e.currentTarget);
    if (i < 0 || !nodes.length) return false;
    let next;
    switch (e.key) {
        case 'ArrowRight': case 'ArrowDown': next = (i + 1) % nodes.length; break;
        case 'ArrowLeft': case 'ArrowUp': next = (i - 1 + nodes.length) % nodes.length; break;
        case 'Home': next = 0; break;
        case 'End': next = nodes.length - 1; break;
        default: return false;
    }
    // the map would pan on arrow keys (MapLibre listens on the canvas container)
    e.preventDefault();
    e.stopPropagation();
    nodes[next].focus({ preventScroll: true });
    return true;
}

function vmMarkerProxyKeydown(el, e) {
    const map = el._vmMap;
    if (!map) return;
    const host = map.getCanvasContainer();
    const nodes = [...host.children].filter((n) => n.matches('.vm-marker-proxy, .vm-marker-custom'));
    vmMoveFocusByKey(e, nodes);
}

/* --- filter, search and "near me" (attributes marker-filter, marker-search, marker-near) --- */

function vmFlagAttr(el, name) {
    return el.hasAttribute(name) && el.getAttribute(name) !== 'false';
}

/** Label of a marker's category (for the search) */
function vmCategoryLabel(m, cats) {
    const key = vmLegendKey(m, cats);
    return key && cats && cats[key] && cats[key].label ? String(cats[key].label) : '';
}

/** Re-filter after search/filter changes; status for screen readers */
function vmApplyMarkerFilter(el, { fit = false } = {}) {
    const state = el._vmMarkers;
    const map = el._vmMap;
    if (!state || !map) return;
    vmSetMarkerData(el, map, false);
    const count = state.visible.length;
    vmAnnounce(el, count ? vmT('legend_status', { count, total: state.items.length }) : vmT('marker_search_none'));
    // results outside the view: show them all
    if (fit && count) {
        const bounds = map.getBounds();
        if (!state.visible.every((m) => bounds.contains([m.lng, m.lat]))) {
            if (count === 1) vmMoveCamera(map, { center: [state.visible[0].lng, state.visible[0].lat], zoom: Math.max(map.getZoom(), 13), duration: 500 });
            else vmFitMarkerBounds(map, state.visible);
        }
    }
}

const VM_NEAR_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7"/></svg>';

function vmRenderMarkerTools(el, recolor = false) {
    const state = el._vmMarkers;
    const wantFilter = vmFlagAttr(el, 'marker-filter');
    const wantSearch = vmFlagAttr(el, 'marker-search');
    const wantNear = vmFlagAttr(el, 'marker-near');
    if (!state || !(wantFilter || wantSearch || wantNear)) {
        if (el._vmTools) { el._vmTools.remove(); el._vmTools = null; }
        return;
    }
    const entries = wantFilter ? vmLegendEntries(el) : [];
    const signature = [wantFilter, wantSearch, wantNear, entries.map((e) => e.key).join('\u0001')].join('|');
    let wrap = el._vmTools;
    if (wrap && wrap._vmSignature !== signature) { wrap.remove(); wrap = el._vmTools = null; }
    if (!wrap) {
        const id = 'vm-mt-' + Math.random().toString(36).slice(2, 8);
        wrap = document.createElement('div');
        wrap.className = 'vm-marker-tools';
        wrap.setAttribute('role', 'search');
        wrap.setAttribute('aria-label', vmT('marker_tools'));
        wrap.innerHTML = '<div class="vm-marker-tools-row">'
            + (wantSearch ? '<label class="vm-marker-search" for="' + id + '-q"><span class="vm-marker-search-label"></span>'
                + '<input type="search" class="vm-marker-search-input" id="' + id + '-q" autocomplete="off" spellcheck="false"></label>' : '')
            + (wantNear ? '<button type="button" class="vm-marker-near" aria-pressed="false">' + VM_NEAR_ICON + '<span></span></button>' : '')
            + '</div>'
            + (wantFilter ? '<div class="vm-marker-filter" role="group" aria-label="' + vmEscapeHtml(vmT('marker_filter')) + '">'
                + entries.map((e) => '<button type="button" class="vm-marker-chip" data-vm-cat="' + vmEscapeHtml(e.key) + '" aria-pressed="true">'
                    + '<span class="vm-marker-chip-symbol"></span><span class="vm-marker-chip-label"></span></button>').join('')
                + '</div>' : '')
            + '<p class="vm-marker-tools-status" aria-hidden="true"></p>';
        wrap._vmSignature = signature;
        const input = wrap.querySelector('.vm-marker-search-input');
        if (input) {
            wrap.querySelector('.vm-marker-search-label').textContent = vmT('marker_search');
            input.placeholder = el.getAttribute('marker-search-placeholder') || vmT('marker_search_placeholder');
            input.value = state.query || '';
            input.addEventListener('input', () => {
                clearTimeout(el._vmSearchTimer);
                el._vmSearchTimer = setTimeout(() => {
                    state.query = input.value;
                    vmApplyMarkerFilter(el, { fit: true });
                }, 250);
            });
            // Esc empties the field (native for type=search in some browsers only)
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && input.value) {
                    e.preventDefault();
                    e.stopPropagation();
                    input.value = '';
                    state.query = '';
                    vmApplyMarkerFilter(el);
                }
            });
        }
        const near = wrap.querySelector('.vm-marker-near');
        if (near) {
            near.querySelector('span').textContent = vmT('marker_near');
            near.addEventListener('click', () => vmToggleNearMe(el, near));
        }
        wrap.addEventListener('click', (e) => {
            const chip = e.target.closest('.vm-marker-chip');
            if (!chip) return;
            const key = chip.getAttribute('data-vm-cat');
            if (state.hidden.has(key)) state.hidden.delete(key); else state.hidden.add(key);
            vmApplyMarkerFilter(el);
        });
        vmPlaceBelow(el, wrap, VM_BELOW_ORDER.tools);
        el._vmTools = wrap;
        recolor = true;
    }
    const pal = vmMarkerPalette(el);
    const iconUrl = (u) => vmDataUrl(u);
    const small = (sym) => Object.assign({}, sym, { w: Math.round((sym.w * 18) / sym.h), h: 18 });
    entries.forEach((e) => {
        const chip = [...wrap.querySelectorAll('.vm-marker-chip')].find((n) => n.getAttribute('data-vm-cat') === e.key);
        if (!chip) return;
        chip.querySelector('.vm-marker-chip-label').textContent = vmT('legend_item', { label: e.label, count: e.count });
        if (recolor) chip.querySelector('.vm-marker-chip-symbol').innerHTML = vmSymbolSvg(small(e.sym), pal, 1, iconUrl);
        chip.setAttribute('aria-pressed', state.hidden.has(e.key) ? 'false' : 'true');
    });
    // visible count for sighted users (screen readers get the live region)
    const status = wrap.querySelector('.vm-marker-tools-status');
    const filtered = (state.visible || []).length !== state.items.length;
    status.textContent = filtered ? ((state.visible || []).length ? vmT('legend_status', { count: state.visible.length, total: state.items.length }) : vmT('marker_search_none')) : '';
    status.hidden = !filtered;
}

/** Show the own position on the map (one marker per map, moved on later calls) */
function vmShowUserMarker(el, map, lng, lat) {
    if (el._vmUserMarker) {
        el._vmUserMarker.setLngLat([lng, lat]);
        return;
    }
    const userMarker = new maplibregl.Marker({ color: '#2b7095' })
        .setLngLat([lng, lat])
        .setPopup(new maplibregl.Popup({ focusAfterOpen: false }).setText(vmT('your_location')))
        .addTo(map);
    vmBindPopupA11y(userMarker, userMarker.getPopup(), el);
    el._vmUserMarker = userMarker;
}

/** "Near me": locate (browser only, no request), sort the list by distance, show the nearest places */
function vmToggleNearMe(el, btn) {
    const state = el._vmMarkers;
    const map = el._vmMap;
    if (!state || !map) return;
    if (state.origin) {
        state.origin = null;
        btn.setAttribute('aria-pressed', 'false');
        vmRenderMarkerList(el);
        vmAnnounce(el, vmT('marker_near_off'));
        return;
    }
    if (!navigator.geolocation) { vmAnnounce(el, vmT('locate_unsupported')); return; }
    btn.classList.add('vm-locating');
    btn.setAttribute('aria-busy', 'true');
    vmAnnounce(el, vmT('nearby_locating'));
    navigator.geolocation.getCurrentPosition((pos) => {
        btn.classList.remove('vm-locating');
        btn.removeAttribute('aria-busy');
        if (!el._vmMap) return;
        const origin = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        state.origin = origin;
        btn.setAttribute('aria-pressed', 'true');
        vmShowUserMarker(el, map, origin.lng, origin.lat);
        vmRenderMarkerList(el);
        const sorted = vmSortByDistance(state.visible || [], origin);
        if (sorted.length) {
            const nearest = sorted[0];
            vmAnnounce(el, vmT('marker_near_active', {
                title: vmMarkerName(nearest.marker, vmT('marker_fallback', { n: nearest.marker.index + 1 })),
                distance: vmFormatDistance(nearest.meters, vmLang()),
            }));
            // own position and the three nearest places
            const pts = [origin, ...sorted.slice(0, 3).map((s) => s.marker)];
            vmFitMarkerBounds(map, pts);
        } else {
            vmMoveCamera(map, { center: [origin.lng, origin.lat], zoom: 14, duration: 800 });
        }
    }, () => {
        btn.classList.remove('vm-locating');
        btn.removeAttribute('aria-busy');
        vmAnnounce(el, vmT('locate_failed'));
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
}

/* --- text alternative (attribute text-alternative): list of the places for screen readers or visible --- */

const VM_TEXT_ALT_LIMIT = 500;

function vmRenderTextAlternative(el) {
    const state = el._vmMarkers;
    const mode = state ? vmTextAlternativeMode(el.getAttribute('text-alternative'), el.hasAttribute('marker-list')) : 'off';
    const items = state ? (state.visible || state.items) : [];
    if (mode === 'off' || !state || !state.items.length) {
        if (el._vmTextAlt) { el._vmTextAlt.remove(); el._vmTextAlt = null; }
        return;
    }
    let wrap = el._vmTextAlt;
    if (!wrap) {
        const headingId = 'vm-ta-' + Math.random().toString(36).slice(2, 8);
        wrap = document.createElement('section');
        wrap.setAttribute('aria-labelledby', headingId);
        wrap.innerHTML = '<h2 class="vm-text-alt-heading" id="' + headingId + '"></h2><ul class="vm-text-alt-items"></ul>';
        vmPlaceBelow(el, wrap, VM_BELOW_ORDER.alt);
        el._vmTextAlt = wrap;
    }
    wrap.className = 'vm-text-alt' + (mode === 'sr' ? ' vm-sr-only' : '');
    wrap.querySelector('.vm-text-alt-heading').textContent = vmT('text_alternative') + ' (' + vmT('marker_list_count', { count: items.length }) + ')';
    const cats = state.cats;
    const t = vmI18n();
    const rows = items.slice(0, VM_TEXT_ALT_LIMIT).map((m) => {
        const name = vmMarkerName(m, vmT('marker_fallback', { n: m.index + 1 }));
        const cat = vmLegendKey(m, cats) ? (vmCategoryLabel(m, cats) || m.category) : '';
        return '<li><strong>' + vmEscapeHtml(name) + '</strong>'
            + (cat ? ' <span class="vm-text-alt-cat">(' + vmEscapeHtml(cat) + ')</span>' : '')
            + '<br>' + vmEscapeHtml(m.address || vmT('coordinates', { coords: vmFormatCoords(m.lat, m.lng) }))
            + (m.url ? '<br><a href="' + vmEscapeHtml(m.url) + '">' + vmEscapeHtml(t.website) + ': ' + vmEscapeHtml(name) + '</a>' : '')
            + '</li>';
    });
    if (items.length > VM_TEXT_ALT_LIMIT) rows.push('<li>' + vmEscapeHtml(vmT('text_alternative_more', { count: items.length - VM_TEXT_ALT_LIMIT })) + '</li>');
    wrap.querySelector('.vm-text-alt-items').innerHTML = rows.join('');
}

/* --- export (attribute export="png") and print --- */

/** Attribution as plain text: the attribution control, otherwise the sources of the style */
function vmAttributionText(map) {
    const inner = map.getContainer().querySelector('.maplibregl-ctrl-attrib-inner');
    let text = inner ? inner.textContent : '';
    if (!text.trim()) {
        const sources = (map.getStyle() && map.getStyle().sources) || {};
        text = [...new Set(Object.values(sources).map((s) => vmPlainText(s.attribution || '')).filter(Boolean))].join(' | ');
    }
    return text.replace(/\s+/g, ' ').trim();
}

/** Wait until tiles and images are loaded (at most a few seconds) */
function vmWhenMapIdle(map, timeout = 8000) {
    return new Promise((resolve) => {
        if (map.loaded() && !map.isMoving()) { resolve(); return; }
        const timer = setTimeout(resolve, timeout);
        map.once('idle', () => { clearTimeout(timer); resolve(); });
        map.triggerRepaint();
    });
}

/**
 * The map as 2D canvas: synchronous redraw, then copy the WebGL canvas in the same task (no preserveDrawingBuffer
 * needed); with the attribution as a bar below (withAttribution).
 */
function vmSnapshotCanvas(el, withAttribution = true) {
    const map = el._vmMap;
    const src = map.getCanvas();
    const w = src.width;
    const h = src.height;
    const ratio = src.clientWidth ? w / src.clientWidth : 1;
    const text = withAttribution ? vmAttributionText(map) : '';
    const fontPx = Math.round(11 * ratio);
    const bar = text ? Math.round(fontPx * 2) : 0;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h + bar;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    map.redraw();
    ctx.drawImage(src, 0, 0);
    if (bar) {
        const dark = !!el._vmDark;
        ctx.fillStyle = dark ? '#1f2228' : '#ffffff';
        ctx.fillRect(0, h, w, bar);
        ctx.fillStyle = dark ? '#e6e9ef' : '#1f2933';
        ctx.font = fontPx + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.textBaseline = 'middle';
        const pad = Math.round(8 * ratio);
        let line = text;
        while (line.length > 1 && ctx.measureText(line).width > w - pad * 2) line = line.slice(0, -2) + '…';
        ctx.fillText(line, pad, h + bar / 2);
    }
    return canvas;
}

function vmDownloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.hidden = true;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** File name without extension: attribute export-filename, otherwise the i18n default */
function vmExportName(el) {
    const raw = el.getAttribute('export-filename') || vmT('export_filename');
    return String(raw).replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '') || 'map';
}

async function vmExportPng(el, btn) {
    const map = el._vmMap;
    if (!map) return;
    btn?.setAttribute('aria-busy', 'true');
    try {
        await vmWhenMapIdle(map);
        const canvas = vmSnapshotCanvas(el);
        const blob = canvas && await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (!blob) throw new Error('no image');
        vmDownloadBlob(blob, vmExportName(el) + '.png');
        vmAnnounce(el, vmT('export_done'));
    } catch (err) {
        console.warn('[maps] export failed:', err);
        vmAnnounce(el, vmT('export_failed'));
    } finally {
        btn?.removeAttribute('aria-busy');
    }
}

const VM_EXPORT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15" aria-hidden="true" focusable="false"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>';

/** Export button(s) as MapLibre control */
class VMExportControl {
    constructor(el, formats) { this.el = el; this.formats = formats; }
    onAdd() {
        const c = document.createElement('div');
        c.className = 'maplibregl-ctrl maplibregl-ctrl-group vm-export-ctrl';
        this.formats.forEach((format) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'vm-export-btn vm-export-btn--' + format;
            btn.title = vmT('export_' + format);
            btn.setAttribute('aria-label', vmT('export_' + format));
            btn.innerHTML = VM_EXPORT_ICON;
            btn.addEventListener('click', () => vmExportPng(this.el, btn));
            c.appendChild(btn);
        });
        this.container = c;
        return c;
    }
    onRemove() { this.container?.remove(); }
}

/* print: WebGL canvases often print empty – a 2D copy of each built map replaces them while printing */
function vmBeforePrint() {
    VM_ACTIVE_MAPS.forEach((map) => {
        const el = map._vmEl;
        if (!el || !el.isConnected || el._vmPrintCanvas) return;
        try {
            const canvas = vmSnapshotCanvas(el, false);
            if (!canvas) return;
            canvas.className = 'vm-print-canvas';
            canvas.setAttribute('aria-hidden', 'true');
            map.getCanvasContainer().appendChild(canvas);
            el._vmPrintCanvas = canvas;
        } catch (_) { /* tainted or lost context: print the live canvas */ }
    });
}
function vmAfterPrint() {
    VM_ACTIVE_MAPS.forEach((map) => {
        const el = map._vmEl;
        if (el && el._vmPrintCanvas) { el._vmPrintCanvas.remove(); el._vmPrintCanvas = null; }
    });
}
window.addEventListener('beforeprint', vmBeforePrint);
window.addEventListener('afterprint', vmAfterPrint);

/**
 * Entfernt eine bestehende Route (Layer, Source, Marker, Badge) von der Karte.
 * @param {HTMLElement} el
 * @param {maplibregl.Map} map
 */
function vmClearRoute(el, map) {
    // Unterstützt sowohl einzelne OSRM-Layer als auch mehrere Transit-Legs
    const layers  = el._vmRouteLayers  || ['vm-route-casing', 'vm-route-line'];
    const sources = el._vmRouteSources || ['vm-route'];
    layers.forEach(id  => { try { if (map.getLayer(id))  map.removeLayer(id);  } catch (_) {} });
    sources.forEach(id => { try { if (map.getSource(id)) map.removeSource(id); } catch (_) {} });
    el._vmRouteLayers  = null;
    el._vmRouteSources = null;
    if (el._vmRouteMarkers) {
        el._vmRouteMarkers.forEach(m => m.remove());
        el._vmRouteMarkers = [];
    }
    const badge = el.querySelector('.vm-route-badge');
    if (badge) badge.remove();
}

/**
 * "lat,lng" or an address → [lat, lng, label]. Addresses go through vmGeocode (own endpoint or Nominatim via proxy).
 * @param {string} input
 * @returns {Promise<[number, number, string]>}
 */
async function vmResolveLocation(input) {
    const trimmed = String(input || '').trim();
    const coords = vmParseLatLng(trimmed);
    if (coords) return [coords.lat, coords.lng, trimmed];
    const results = await vmGeocode(trimmed, 1);
    if (!results.length) throw new Error(vmT('route_not_found', { query: trimmed }));
    const label = results[0].label ? results[0].label.split(',').slice(0, 2).join(', ') : trimmed;
    return [results[0].lat, results[0].lng, label];
}

/** Arrow for an OSRM maneuver (decorative, the text says the same) */
function vmManeuverIcon(maneuver) {
    const t = maneuver.type     || '';
    const m = maneuver.modifier || '';
    if (t === 'depart')  return '▶';
    if (t === 'arrive')  return '⚑';
    if (t === 'roundabout' || t === 'rotary') return '↻';
    if (t === 'exit roundabout' || t === 'exit rotary') return '↗';
    if (m === 'uturn')          return '↩';
    if (m === 'sharp left')     return '↰';
    if (m === 'sharp right')    return '↱';
    if (m === 'left')           return '←';
    if (m === 'right')          return '→';
    if (m === 'slight left')    return '↖';
    if (m === 'slight right')   return '↗';
    return '↑';
}

/** Text of an OSRM step (lang files) */
function vmManeuverLabel(step) {
    const t    = step.maneuver.type     || '';
    const m    = step.maneuver.modifier || '';
    const name = step.name || '';
    const dirs = {
        left: 'dir_left', right: 'dir_right', 'slight left': 'dir_slight_left', 'slight right': 'dir_slight_right',
        'sharp left': 'dir_sharp_left', 'sharp right': 'dir_sharp_right', straight: 'dir_straight', uturn: 'dir_uturn',
    };
    if (t === 'depart') return name ? vmT('step_depart', { name }) : vmT('step_depart_plain');
    if (t === 'arrive') return name ? vmT('step_arrive', { name }) : vmT('step_arrive_plain');
    if (t === 'roundabout' || t === 'rotary') return vmT('step_roundabout') + (name ? ': ' + name : '');
    if (t === 'exit roundabout' || t === 'exit rotary') return name || vmT('step_exit');
    if (t === 'off ramp' || t === 'on ramp') return name || vmT(t === 'off ramp' ? 'step_exit' : 'step_on_ramp');
    if (name) return name;
    return dirs[m] ? vmT(dirs[m]) : vmT('step_continue');
}

function vmFormatNumber(value, digits) {
    try {
        return new Intl.NumberFormat(vmLang(), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
    } catch (_) {
        return value.toFixed(digits);
    }
}

/** Distance of a step: "350 m", "1,2 km" */
function vmFormatDistStep(meters) {
    if (!meters) return '';
    if (meters >= 1000) return vmFormatNumber(meters / 1000, 1) + ' km';
    return Math.round(meters) + ' m';
}

function vmFormatDuration(seconds) {
    const mins = Math.max(1, Math.round(seconds / 60));
    if (mins < 60) return mins + ' min';
    return Math.floor(mins / 60) + ' h ' + (mins % 60) + ' min';
}

/**
 * Turn-by-turn list in the route panel: a toggle button and an ordered list of steps (each a button that moves the
 * map to the step). Replaces an older list.
 */
function vmRenderSteps(panel, steps, map) {
    const old = panel.querySelector('.vm-rp-steps');
    if (old) old.remove();
    if (!steps || !steps.length) return;

    const listId = 'vm-rp-steps-' + Math.random().toString(36).slice(2, 8);
    const wrap = document.createElement('div');
    wrap.className = 'vm-rp-steps';
    wrap.innerHTML = '<button type="button" class="vm-rp-steps-header" aria-expanded="true" aria-controls="' + listId + '">'
        + '<span class="vm-rp-steps-toggle" aria-hidden="true"></span>'
        + '<span>' + vmEscapeHtml(vmT('route_steps')) + '</span>'
        + '<span class="vm-rp-steps-count">' + steps.length + '</span></button>'
        + '<ol class="vm-rp-steps-list" id="' + listId + '"></ol>';
    const list = wrap.querySelector('ol');
    steps.forEach((step) => {
        const [lng, lat] = step.maneuver.location;
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vm-rp-step';
        btn.innerHTML = '<span class="vm-rp-step-icon" aria-hidden="true">' + vmManeuverIcon(step.maneuver) + '</span>'
            + '<span class="vm-rp-step-text">' + vmEscapeHtml(vmManeuverLabel(step)) + '</span>'
            + '<span class="vm-rp-step-dist">' + vmEscapeHtml(vmFormatDistStep(step.distance)) + '</span>';
        btn.addEventListener('click', () => vmMoveCamera(map, { center: [lng, lat], zoom: 16, duration: 700 }));
        li.appendChild(btn);
        list.appendChild(li);
    });
    const header = wrap.querySelector('.vm-rp-steps-header');
    header.addEventListener('click', () => {
        const open = header.getAttribute('aria-expanded') !== 'true';
        header.setAttribute('aria-expanded', open ? 'true' : 'false');
        list.hidden = !open;
    });
    panel.appendChild(wrap);
}

/**
 * Compute and draw a route (OSRM via proxy). Returns {ok, mode, distance, duration, text} – text is the summary for
 * the live region – or {ok: false, error}.
 */
async function vmDrawRoute(el, map, fromStr, toStr, mode) {
    let fromLat, fromLng, fromLabel, toLat, toLng, toLabel;
    try {
        [fromLat, fromLng, fromLabel] = await vmResolveLocation(fromStr);
        [toLat,   toLng,   toLabel]   = await vmResolveLocation(toStr);
    } catch (resErr) {
        console.warn('[maps] geocoding failed:', resErr);
        return { ok: false, error: resErr.message || vmT('route_failed') };
    }

    vmClearRoute(el, map);

    // one public OSRM server per profile
    const vmOsrmBackends = {
        driving: 'https://router.project-osrm.org/route/v1/driving',
        cycling: 'https://routing.openstreetmap.de/routed-bike/route/v1/driving',
        walking: 'https://routing.openstreetmap.de/routed-foot/route/v1/driving',
    };
    const backendUrl = vmOsrmBackends[mode] || vmOsrmBackends.driving;
    const osrmUrl = `${backendUrl}/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson&steps=true`;
    try {
        const resp = await fetch(vmProxyUrl(osrmUrl));
        const data = await resp.json();
        if (!data.routes || !data.routes[0]) return { ok: false, error: vmT('route_failed') };

        const route = data.routes[0];
        const geom  = route.geometry;
        const pal   = vmMarkerPalette(el);
        const theme = map._vmThemeColors || {};

        map.addSource('vm-route', { type: 'geojson', data: geom });
        map.addLayer({ id: 'vm-route-casing', type: 'line', source: 'vm-route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint:  { 'line-color': theme.label_halo || pal.ring, 'line-width': 7, 'line-opacity': 0.8 },
        });
        map.addLayer({ id: 'vm-route-line', type: 'line', source: 'vm-route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint:  { 'line-color': theme.route_line || pal.accent, 'line-width': 4, 'line-opacity': 0.95 },
        });
        el._vmRouteLayers  = ['vm-route-casing', 'vm-route-line'];
        el._vmRouteSources = ['vm-route'];

        const startText = vmT('route_start') + ': ' + fromLabel;
        const destText = vmT('route_destination') + ': ' + toLabel;
        const fromMarker = new maplibregl.Marker({ color: '#1e8449' }).setLngLat([fromLng, fromLat])
            .setPopup(new maplibregl.Popup({ focusAfterOpen: false }).setText(startText)).addTo(map);
        const toMarker = new maplibregl.Marker({ color: '#c0392b' }).setLngLat([toLng, toLat])
            .setPopup(new maplibregl.Popup({ focusAfterOpen: false }).setText(destText)).addTo(map);
        vmBindPopupA11y(fromMarker, fromMarker.getPopup(), el);
        vmBindPopupA11y(toMarker, toMarker.getPopup(), el);
        el._vmRouteMarkers = [fromMarker, toMarker];

        const distance = vmFormatNumber(route.distance / 1000, 1) + ' km';
        const duration = vmFormatDuration(route.duration);
        const modeLabel = vmT('mode_' + (vmOsrmBackends[mode] ? mode : 'driving'));
        const badge = document.createElement('div');
        badge.className = 'vm-route-badge';
        badge.innerHTML = '<span>' + vmEscapeHtml(modeLabel + ' ' + distance) + '</span><span>~ ' + vmEscapeHtml(duration) + '</span>';
        el.appendChild(badge);

        el._vmRouteSteps = (route.legs || []).flatMap((leg) => leg.steps || []);

        const coords = geom.coordinates;
        const bounds = coords.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(coords[0], coords[0]));
        vmFitBounds(map, bounds, { padding: 50 });
        return { ok: true, mode, distance, duration, text: vmT('route_result', { mode: modeLabel, distance, duration }) };
    } catch (err) {
        console.warn('[maps] routing failed:', err);
        return { ok: false, error: vmT('route_failed') };
    }
}

/**
 * Accessible combobox for an address field: listbox of suggestions (vmGeocode), arrow keys move the active option
 * (aria-activedescendant), Enter takes it, Esc closes. announce() reports the number of suggestions.
 */
function vmSetupCombobox(el, input, listbox, announce) {
    let timer;
    let options = [];
    let active = -1;
    let request = 0;
    const close = () => {
        listbox.hidden = true;
        listbox.innerHTML = '';
        options = [];
        active = -1;
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
    };
    const setActive = (i) => {
        const items = listbox.querySelectorAll('[role="option"]');
        if (!items.length) return;
        active = (i + items.length) % items.length;
        items.forEach((item, n) => item.setAttribute('aria-selected', n === active ? 'true' : 'false'));
        input.setAttribute('aria-activedescendant', items[active].id);
        items[active].scrollIntoView({ block: 'nearest' });
    };
    const choose = (i) => {
        if (!options[i]) return;
        input.value = options[i].label;
        close();
        input.focus();
    };
    const open = (results) => {
        listbox.innerHTML = '';
        options = results;
        active = -1;
        if (!results.length) { close(); announce(vmT('no_results')); return; }
        results.forEach((r, i) => {
            const li = document.createElement('li');
            li.id = listbox.id + '-' + i;
            li.className = 'vm-rp-suggestion';
            li.setAttribute('role', 'option');
            li.setAttribute('aria-selected', 'false');
            li.textContent = r.label;
            li.addEventListener('mousedown', (e) => e.preventDefault()); // keep the focus in the input
            li.addEventListener('click', () => choose(i));
            listbox.appendChild(li);
        });
        listbox.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        announce(vmT('suggestions_count', { count: results.length }));
    };
    input.addEventListener('input', () => {
        clearTimeout(timer);
        const q = input.value.trim();
        // coordinates are not geocoded
        if (q.length < 3 || /^-?\d/.test(q)) { close(); return; }
        timer = setTimeout(async () => {
            const mine = ++request;
            const results = await vmGeocode(q, 5);
            if (mine === request && document.activeElement === input) open(results);
        }, 300);
    });
    input.addEventListener('keydown', (e) => {
        const isOpen = !listbox.hidden && options.length > 0;
        if (e.key === 'ArrowDown') { if (isOpen) { e.preventDefault(); setActive(active + 1); } }
        else if (e.key === 'ArrowUp') { if (isOpen) { e.preventDefault(); setActive(active - 1); } }
        else if (e.key === 'Enter') { if (isOpen && active >= 0) { e.preventDefault(); choose(active); } }
        else if (e.key === 'Escape') { if (isOpen) { e.preventDefault(); e.stopPropagation(); close(); } }
    });
    input.addEventListener('blur', () => setTimeout(close, 150));
}

/**
 * Route planner panel (attribute route-panel): labelled address fields with comboboxes, transport mode buttons
 * (aria-pressed), a live region for the status, steps as ordered list. Initial values from route-from / route-to /
 * route-mode.
 */
function vmAddRoutePanel(el, map) {
    const initFrom  = el.getAttribute('route-from') || '';
    const initTo    = el.getAttribute('route-to')   || '';
    const initModeRaw = el.getAttribute('route-mode') || 'driving';
    const initMode  = ['driving', 'walking', 'cycling'].includes(initModeRaw) ? initModeRaw : 'driving';
    const toLocked  = el.hasAttribute('route-to-locked');
    const noSteps   = el.hasAttribute('route-no-steps');
    const hasLocate = 'geolocation' in navigator;
    const t = vmI18n();
    const uid = 'vm-rp-' + Math.random().toString(36).slice(2, 8);
    const esc = vmEscapeHtml;

    const locateSvg = `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round' width='16' height='16' aria-hidden='true' focusable='false'><path d='M12 22s6.5-4.2 6.5-10.2A6.5 6.5 0 1 0 5.5 11.8C5.5 17.8 12 22 12 22Z'/><circle cx='12' cy='11' r='2.2'/></svg>`;
    const modeIcons = {
        driving: "<path d='M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z'/>",
        walking: "<path d='M13.49 5.48c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm-3.6 13.9l1-4.4 2.1 2v6h2v-7.5l-2.1-2 .6-3c1.3 1.5 3.3 2.5 5.5 2.5v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1l-5.2 2.2v4.7h2v-3.4l1.8-.7-1.6 8.1-4.9-1-.4 2 7 1.4z'/>",
        cycling: "<path d='M15.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM5 12c-2.8 0-5 2.2-5 5s2.2 5 5 5 5-2.2 5-5-2.2-5-5-5zm0 8.5c-1.9 0-3.5-1.6-3.5-3.5s1.6-3.5 3.5-3.5 3.5 1.6 3.5 3.5-1.6 3.5-3.5 3.5zm5.8-10l2.4-2.4.8.8c1.3 1.3 3 2.1 5 2.1V9c-1.5 0-2.7-.6-3.6-1.5l-1.9-1.9c-.5-.4-1-.6-1.6-.6s-1.1.2-1.4.6L7.8 8.4C7.3 8.8 7 9.4 7 10c0 .6.3 1.2.8 1.6L11 14v5h2v-6l-2.2-2.5zM19 12c-2.8 0-5 2.2-5 5s2.2 5 5 5 5-2.2 5-5-2.2-5-5-5zm0 8.5c-1.9 0-3.5-1.6-3.5-3.5s1.6-3.5 3.5-3.5 3.5 1.6 3.5 3.5-1.6 3.5-3.5 3.5z'/>",
    };
    const modeButton = (mode) => `<button type="button" class="vm-rp-mode${initMode === mode ? ' active' : ''}" data-mode="${mode}" aria-pressed="${initMode === mode ? 'true' : 'false'}" aria-label="${esc(t['mode_' + mode])}" title="${esc(t['mode_' + mode])}"><svg viewBox='0 0 24 24' fill='currentColor' width='18' height='18' aria-hidden='true' focusable='false'>${modeIcons[mode]}</svg></button>`;
    const combo = (cls, list) => `role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${list}"`;

    const panel = document.createElement('div');
    panel.className = 'vm-route-panel';
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', t.route_plan);
    panel.innerHTML = `
        <button type="button" class="vm-rp-toggle" aria-expanded="true"><span class="vm-rp-toggle-text">${esc(t.route_plan)}</span><span class="vm-rp-toggle-icon" aria-hidden="true"></span></button>
        <div class="vm-rp-field">
            <label class="vm-rp-label" for="${uid}-from">${esc(t.route_from)}</label>
            <div class="vm-rp-input-wrap">
                <input id="${uid}-from" class="vm-rp-from" type="text" autocomplete="off" ${combo('from', uid + '-from-list')}
                    placeholder="${esc(t.route_from_placeholder)}" value="${esc(initFrom)}">
                <ul class="vm-rp-suggestions" id="${uid}-from-list" role="listbox" aria-label="${esc(t.suggestions)}" hidden></ul>
            </div>
            ${hasLocate ? `<button type="button" class="vm-rp-locate" aria-label="${esc(t.route_use_location)}" title="${esc(t.route_use_location)}">${locateSvg}</button>` : ''}
        </div>
        <div class="vm-rp-field">
            <label class="vm-rp-label" for="${uid}-to">${esc(t.route_to)}</label>
            <div class="vm-rp-input-wrap">
                <input id="${uid}-to" class="vm-rp-to" type="text" autocomplete="off" ${toLocked ? 'readonly' : combo('to', uid + '-to-list')}
                    placeholder="${esc(t.route_to_placeholder)}" value="${esc(initTo)}">
                ${toLocked ? '' : `<ul class="vm-rp-suggestions" id="${uid}-to-list" role="listbox" aria-label="${esc(t.suggestions)}" hidden></ul>`}
            </div>
        </div>
        <div class="vm-rp-controls">
            <div class="vm-rp-modes" role="group" aria-label="${esc(t.route_mode)}">${modeButton('driving')}${modeButton('walking')}${modeButton('cycling')}</div>
            <button type="button" class="vm-rp-calc">${esc(t.route_calc)}</button>
            <button type="button" class="vm-rp-clear" hidden aria-label="${esc(t.route_clear)}" title="${esc(t.route_clear)}"><span aria-hidden="true">✕</span></button>
        </div>
        <p class="vm-rp-status" role="status" aria-live="polite"></p>`;

    el.appendChild(panel);
    el._vmRoutePanel = panel;
    vmApplyRoutePanelPosition(el);

    // "Open in a map app": destination from the "to" field at click time
    if (el.hasAttribute('map-apps')) {
        const apps = vmMapAppsMenu(el, () => panel.querySelector('.vm-rp-to')?.value.trim() || vmMapAppsTarget(el));
        apps.classList.add('vm-rp-apps');
        panel.appendChild(apps);
    }

    // side layout: panel as column left/right of the map
    const layout = String(el.getAttribute('route-panel-layout') || '').toLowerCase();
    const mapPane = el._vmMapContainer || el.firstElementChild;
    if (mapPane && (layout === 'side-left' || layout === 'side-right')) {
        if (layout === 'side-left') el.insertBefore(panel, mapPane); else el.appendChild(panel);
        requestAnimationFrame(() => map.resize());
    }

    const fromInput = panel.querySelector('.vm-rp-from');
    const toInput   = panel.querySelector('.vm-rp-to');
    const calcBtn   = panel.querySelector('.vm-rp-calc');
    const clearBtn  = panel.querySelector('.vm-rp-clear');
    const locateBtn = panel.querySelector('.vm-rp-locate');
    const status    = panel.querySelector('.vm-rp-status');
    const announce  = (text) => { status.textContent = ''; requestAnimationFrame(() => { status.textContent = text; }); };
    let currentMode = initMode;

    // small maps (phones): the panel becomes a collapsible bar, the toggle is only visible there (CSS)
    const toggleBtn = panel.querySelector('.vm-rp-toggle');
    const isCompact = () => el.classList.contains('vm-compact') || (el.clientWidth > 0 && el.clientWidth < 560);
    const setCollapsed = (on, label) => {
        panel.classList.toggle('vm-rp-collapsed', on);
        toggleBtn.setAttribute('aria-expanded', on ? 'false' : 'true');
        toggleBtn.querySelector('.vm-rp-toggle-text').textContent = label || (on ? t.route_plan : t.route_collapse);
        requestAnimationFrame(() => { try { map.resize(); } catch (_) { /* removed */ } });
    };
    toggleBtn.addEventListener('click', () => setCollapsed(!panel.classList.contains('vm-rp-collapsed')));
    if (isCompact()) setCollapsed(true, initFrom && initTo ? t.route_change : undefined);

    if (locateBtn) {
        locateBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            locateBtn.classList.add('locating');
            locateBtn.setAttribute('aria-busy', 'true');
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    locateBtn.classList.remove('locating');
                    locateBtn.removeAttribute('aria-busy');
                    fromInput.value = vmFormatLatLng(pos.coords.latitude, pos.coords.longitude);
                },
                () => {
                    locateBtn.classList.remove('locating');
                    locateBtn.removeAttribute('aria-busy');
                    announce(t.locate_failed);
                },
                { enableHighAccuracy: true, timeout: 8000 }
            );
        });
    }

    panel.querySelectorAll('.vm-rp-mode').forEach((btn) => {
        btn.addEventListener('click', () => {
            panel.querySelectorAll('.vm-rp-mode').forEach((b) => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
            btn.classList.add('active');
            btn.setAttribute('aria-pressed', 'true');
            currentMode = btn.dataset.mode;
        });
    });

    vmSetupCombobox(el, fromInput, panel.querySelector('#' + uid + '-from-list'), announce);
    if (!toLocked) vmSetupCombobox(el, toInput, panel.querySelector('#' + uid + '-to-list'), announce);

    let showDestination = async () => {};

    const run = async (fromVal, toVal) => {
        announce(t.route_calculating);
        const result = await vmDrawRoute(el, map, fromVal, toVal, currentMode);
        if (result && result.ok) {
            if (!noSteps) vmRenderSteps(panel, el._vmRouteSteps, map);
            clearBtn.hidden = false;
            announce(result.text);
            if (isCompact()) setCollapsed(true, t.route_change);
        } else {
            announce((result && result.error) || t.route_failed);
        }
    };

    calcBtn.addEventListener('click', async () => {
        const fromVal = fromInput.value.trim();
        const toVal   = toInput.value.trim();
        if (!fromVal) { fromInput.focus(); return; }
        if (!toVal) { toInput.focus(); return; }
        calcBtn.disabled = true;
        calcBtn.setAttribute('aria-busy', 'true');
        clearBtn.hidden = true;
        try {
            await run(fromVal, toVal);
        } finally {
            calcBtn.disabled = false;
            calcBtn.removeAttribute('aria-busy');
        }
    });

    clearBtn.addEventListener('click', () => {
        vmClearRoute(el, map);
        const stepsDiv = panel.querySelector('.vm-rp-steps');
        if (stepsDiv) stepsDiv.remove();
        clearBtn.hidden = true;
        calcBtn.focus();
        // locked destination: marker and popup again
        if (toLocked && initTo) showDestination();
    });

    // compute right away when both ends are given
    if (initFrom && initTo) {
        if (map.isStyleLoaded()) run(initFrom, initTo); else map.once('load', () => run(initFrom, initTo));
    }

    // only the destination: geocode it, marker + centre
    if (!initFrom && initTo) {
        const customPopup = el.getAttribute('route-to-popup') || null;
        showDestination = async () => {
            try {
                const [lat, lng, label] = await vmResolveLocation(initTo);
                // an explicit zoom attribute wins (pitch/bearing stay)
                const destZoom = el.hasAttribute('zoom') ? (parseFloat(el.getAttribute('zoom')) || 14) : 14;
                map.jumpTo({ center: [lng, lat], zoom: destZoom });
                const destPopup = new maplibregl.Popup({ focusAfterOpen: false, offset: 25, closeOnClick: false });
                if (customPopup) destPopup.setHTML(customPopup); else destPopup.setDOMContent(Object.assign(document.createElement('strong'), { textContent: label }));
                const destMarker = new maplibregl.Marker({ color: '#c0392b' })
                    .setLngLat([lng, lat])
                    .setPopup(destPopup)
                    .addTo(map);
                vmBindPopupA11y(destMarker, destPopup, el);
                destMarker.togglePopup();
                if (!el._vmRouteMarkers) el._vmRouteMarkers = [];
                el._vmRouteMarkers.push(destMarker);
            } catch (_) { /* address not found: map stays */ }
        };
        if (map.isStyleLoaded()) showDestination(); else map.once('load', showDestination);
    }
}

function vmAddLocateButton(el, map) {
    const btn = document.createElement('button');
    btn.className  = 'vm-locate-widget';
    btn.type       = 'button';
    btn.title      = vmT('locate_me');
    btn.setAttribute('aria-label', vmT('locate_me'));
    btn.innerHTML  = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s6.5-4.2 6.5-10.2A6.5 6.5 0 1 0 5.5 11.8C5.5 17.8 12 22 12 22Z"/><circle cx="12" cy="11" r="2.2"/></svg>`;

    btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!navigator.geolocation) {
            alert(vmI18n().locate_unsupported); return;
        }
        btn.classList.add('vm-locating');
        navigator.geolocation.getCurrentPosition(
            pos => {
                btn.classList.remove('vm-locating');
                const { longitude, latitude } = pos.coords;
                map.resize();
                map.stop();
                vmMoveCamera(map, { center: [longitude, latitude], zoom: 15, duration: 900 });
                // one location marker per map – moved on later clicks
                vmShowUserMarker(el, map, longitude, latitude);
            },
            () => { btn.classList.remove('vm-locating'); alert(vmI18n().locate_failed); }
        );
    });

    el.appendChild(btn);
}

/**
 * Fügt einen Satellitenbild-Toggle-Button zur Karte hinzu.
 * Wechselt zwischen dem aktuellen Vektorstil und ESRI World Imagery.
 * Nach Rückkehr zum Vektorstil werden Sprache und GeoJSON neu gesetzt.
 * Marker (HTML-Elemente) überleben Style-Wechsel automatisch.
 * @param {HTMLElement} el
 * @param {maplibregl.Map} map
 * @param {string} baseStyleName - Name des Basisstils (z.B. 'liberty')
 */
function vmAddSatelliteToggle(el, map, baseStyleName) {
    let isSat = false;

    const btn = document.createElement('button');
    btn.type  = 'button';
    btn.className = 'vm-satellite-widget';
    btn.title = vmT('satellite');
    btn.setAttribute('aria-label', vmT('satellite'));
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="2"/>
        <path d="M6.3 6.3 3 3"/>
        <path d="M17.7 6.3 21 3"/>
        <path d="M6.3 17.7 3 21"/>
        <path d="M17.7 17.7 21 21"/>
        <path d="M9 9a4 4 0 0 1 6 0"/>
        <path d="M6 6a8 8 0 0 1 12 0"/>
    </svg>`;

    btn.addEventListener('click', () => {
        isSat = !isSat;
        btn.classList.toggle('vm-satellite-widget--active', isSat);
        btn.setAttribute('aria-pressed', isSat ? 'true' : 'false');

        if (isSat) {
            map._vmVectorStyle = map._vmBaseStyle;
            vmSetStyleKeepingOwn(map, VM_SATELLITE_STYLE);
        } else {
            // back to the vector style of the current appearance (dark mode may have changed meanwhile)
            const styleName = (el._vmAppearance && el._vmAppearance.style) || map._vmVectorStyle || baseStyleName || 'liberty';
            vmSetStyleKeepingOwn(map, styleName);
            map.once('style.load', () => vmApplyAppearanceTheme(el, map));
        }
    });

    el.appendChild(btn);
}

/**
 * Unterstützt einfache Ausdrücke wie: amenity=charging_station, shop=supermarket,
 * leisure=park, natural=tree sowie composite: amenity=fuel|amenity=charging_station
 * @param {string} filter   Overpass-Filter-Ausdruck
 * @param {number} radius   Suchradius in Metern
 * @param {number} lat
 * @param {number} lng
 * @returns {string} Overpass QL Query
 */
function vmBuildOverpassQuery(filter, radius, lat, lng) {
    const parts = filter.split('|').map(f => f.trim());
    // nwr = node + way + relation damit auch Supermärkte/Ladestationen als Gebäudeflächen gefunden werden.
    // out center liefert für ways/relations den Mittelpunkt als center.lat / center.lon.
    const queries = parts.flatMap(p => {
        const [k, v] = p.split('=');
        const cond = v ? `["${k}"="${v}"]` : `["${k}"]`;
        return [
            `node${cond}(around:${radius},${lat},${lng});`,
            `way${cond}(around:${radius},${lat},${lng});`,
            `relation${cond}(around:${radius},${lat},${lng});`,
        ];
    });
    return `[out:json][timeout:30];\n(\n  ${queries.join('\n  ')}\n);\nout center;`;
}

/**
 * Fragt Overpass ab und rendert Marker mit Popup-Infos auf der Karte.
 * @param {HTMLElement} el
 * @param {maplibregl.Map} map
 * @param {string} filter    Overpass-Filter z.B. "amenity=charging_station"
 * @param {number} radius    Meter
 * @param {string} labelAttr custom Popup-Label (optional)
 * @param {number} lat
 * @param {number} lng
 */
async function vmFetchNearby(el, map, filter, radius, labelAttr, lat, lng) {
    // Ladeanzeige
    const badge = document.createElement('div');
    badge.className = 'vm-nearby-badge vm-nearby-loading';
    badge.setAttribute('role', 'status');
    badge.textContent = vmT('nearby_searching');
    el.appendChild(badge);

    const query = vmBuildOverpassQuery(filter, radius, lat, lng);
    const url = 'https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(query);

    try {
        const resp = await fetch(vmProxyUrl(url));
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const data = await resp.json();
        badge.remove();

        // nodes haben lat/lon direkt; ways/relations mit out center haben center.lat/center.lon
        const elements = (data.elements || []).filter(e =>
            (e.lat != null && e.lon != null) || (e.center?.lat != null)
        );
        if (!elements.length) {
            const noResult = document.createElement('div');
            noResult.className = 'vm-nearby-badge';
            noResult.setAttribute('role', 'status');
            noResult.textContent = vmT('nearby_none');
            el.appendChild(noResult);
            setTimeout(() => noResult.remove(), 4000);
            return;
        }

        // Marker rendern
        const bounds = new maplibregl.LngLatBounds();
        elements.forEach(elem => {
            // nodes: lat/lon direkt; ways/relations: center-Koordinaten aus out center
            const eLat = elem.lat ?? elem.center?.lat;
            const eLon = elem.lon ?? elem.center?.lon;
            if (eLat == null || eLon == null) return;

            const tags    = elem.tags || {};
            const name    = tags.name || labelAttr || filter.split('=')[1] || filter;
            const address = [tags['addr:street'], tags['addr:housenumber'], tags['addr:city']]
                .filter(Boolean).join(' ');
            const phone   = tags.phone || tags['contact:phone'] || '';
            const website = tags.website || tags['contact:website'] || '';
            const operator = tags.operator || '';

            const e = vmEscapeHtml;
            let popupHtml = `<strong class="vm-popup-title">${e(name)}</strong>`;
            if (operator && operator !== name) popupHtml += `<br><small>${e(operator)}</small>`;
            if (address) popupHtml += `<br>${e(address)}`;
            if (phone)   popupHtml += `<br><a href="tel:${e(phone.replace(/\s+/g, ''))}">${e(phone)}</a>`;
            if (/^https?:\/\//i.test(website)) popupHtml += `<br><a href="${e(website)}" target="_blank" rel="noopener">${e(vmT('website'))}</a>`;

            const m = new maplibregl.Marker({ color: vmMarkerPalette(el).accent, scale: 0.85 })
                .setLngLat([eLon, eLat])
                .setPopup(new maplibregl.Popup({ focusAfterOpen: false, offset: 22 }).setHTML(popupHtml))
                .addTo(map);
            vmBindPopupA11y(m, m.getPopup(), el);

            // Marker tracken für späteren Reset
            if (!el._vmNearbyMarkers) el._vmNearbyMarkers = [];
            el._vmNearbyMarkers.push(m);
            bounds.extend([eLon, eLat]);
        });

        // Ergebnis-Badge (Anzahl + Radius)
        const resultBadge = document.createElement('div');
        resultBadge.className = 'vm-nearby-badge';
        resultBadge.setAttribute('role', 'status');
        resultBadge.innerHTML = '<span>' + vmEscapeHtml(vmT('nearby_found', { count: elements.length })) + '</span><span>'
            + vmEscapeHtml(vmT('nearby_radius', { radius: vmFormatNumber(radius / 1000, 1) })) + '</span>';
        el.appendChild(resultBadge);

        // Bounds anpassen
        if (!bounds.isEmpty()) {
            vmFitBounds(map, bounds, { padding: 60, maxZoom: 15, duration: 600 });
        }

        // Standort-Marker (Kreuz)
        const locMarker = new maplibregl.Marker({ color: '#e74c3c' })
            .setLngLat([lng, lat])
            .setPopup(new maplibregl.Popup({ focusAfterOpen: false }).setText(vmT('nearby_center')))
            .addTo(map);
        vmBindPopupA11y(locMarker, locMarker.getPopup(), el);
        if (!el._vmNearbyMarkers) el._vmNearbyMarkers = [];
        el._vmNearbyMarkers.push(locMarker);

        // Suchradius-Kreis als GeoJSON
        const circleId = 'vm-nearby-radius-' + Math.random().toString(36).slice(2, 6);
        const accent = vmMarkerPalette(el).accent;
        const circleGeo = vmCreateCircleGeoJson(lat, lng, radius);
        map.addSource(circleId, { type: 'geojson', data: circleGeo });
        map.addLayer({ id: circleId + '-fill', type: 'fill', source: circleId,
            paint: { 'fill-color': accent, 'fill-opacity': 0.07 } });
        map.addLayer({ id: circleId + '-line', type: 'line', source: circleId,
            paint: { 'line-color': accent, 'line-width': 1.5, 'line-dasharray': [3, 3] } });

    } catch (err) {
        badge.remove();
        console.warn('[maps] nearby search failed:', err);
        const errBadge = document.createElement('div');
        errBadge.className = 'vm-nearby-badge vm-nearby-error';
        errBadge.setAttribute('role', 'status');
        errBadge.textContent = vmT('nearby_failed');
        el.appendChild(errBadge);
        setTimeout(() => errBadge.remove(), 4000);
    }
}

/**
 * Erstellt ein annäherndes Kreis-GeoJSON (64-Eck) um einen Punkt.
 * @param {number} lat @param {number} lng @param {number} radiusM
 * @returns {GeoJSON}
 */
function vmCreateCircleGeoJson(lat, lng, radiusM) {
    const n = 64;
    const coords = [];
    const R = 6371000; // Erdradius in Metern
    for (let i = 0; i <= n; i++) {
        const angle = (i / n) * 2 * Math.PI;
        const dLat  = (radiusM / R) * (180 / Math.PI);
        const dLng  = (radiusM / R) * (180 / Math.PI) / Math.cos(lat * Math.PI / 180);
        coords.push([lng + dLng * Math.sin(angle), lat + dLat * Math.cos(angle)]);
    }
    return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [coords] } };
}

/**
 * Startet vmFetchNearby nach Ermittlung des Nutzerstandorts (Geolocation API).
 * Wenn Geolocation verweigert wird, fällt es auf den Karten-Mittelpunkt zurück.
 * @param {HTMLElement} el
 * @param {maplibregl.Map} map
 * @param {string} filter
 * @param {number} radius
 * @param {string} labelAttr
 */
function vmStartNearbyWithLocate(el, map, filter, radius, labelAttr) {
    const badge = document.createElement('div');
    badge.className = 'vm-nearby-badge vm-nearby-loading';
    badge.setAttribute('role', 'status');
    badge.textContent = vmT('nearby_locating');
    el.appendChild(badge);

    if (!navigator.geolocation) {
        badge.remove();
        const c = map.getCenter();
        vmFetchNearby(el, map, filter, radius, labelAttr, c.lat, c.lng);
        return;
    }

    navigator.geolocation.getCurrentPosition(
        (pos) => {
            badge.remove();
            const { latitude: lat, longitude: lng } = pos.coords;
            // Karte auf Nutzerstandort zentrieren
            map.setCenter([lng, lat]);
            map.setZoom(13);
            vmFetchNearby(el, map, filter, radius, labelAttr, lat, lng);
        },
        () => {
            badge.remove();
            // Fallback: Karten-Mittelpunkt nutzen
            const c = map.getCenter();
            vmFetchNearby(el, map, filter, radius, labelAttr, c.lat, c.lng);
        },
        { timeout: 8000, maximumAge: 60000 }
    );
}

/* ---------- GeoJSON ----------
 * Sources: the attribute geojson (URL or inline JSON, with geojson-color/-opacity/-popup/-map/-filter/-refresh) and
 * the attribute geojson-sources (JSON array, see the doc block at the top). Same-origin URLs (relative, /media/…) are
 * fetched directly, other hosts through the proxy (PHP whitelist). Points join the marker pipeline (clustering,
 * spiderfy, legend, marker list), polygons/lines/region labels become layers of their own source per GeoJSON source.
 */

let vmGeoJsonCounter = 0;
const VM_GEO_MARKER_KEYS = ['category', 'color', 'icon', 'shape', 'stroke', 'icon_color', 'size'];

/** Source configurations of an element */
function vmGeoJsonConfigs(el) {
    const list = [];
    const legacy = el.getAttribute('geojson');
    if (legacy && legacy.trim()) {
        const trimmed = legacy.trim();
        const inline = trimmed.startsWith('{') || trimmed.startsWith('[');
        const cfg = {
            url: inline ? '' : trimmed,
            data: null,
            map: vmParseJsonAttr(el, 'geojson-map', null),
            filter: vmParseJsonAttr(el, 'geojson-filter', null),
            refresh: parseFloat(el.getAttribute('geojson-refresh') || '0') || 0,
            popup: el.getAttribute('geojson-popup') || '',
            color: el.getAttribute('geojson-color') || '',
            opacity: el.hasAttribute('geojson-opacity') ? parseFloat(el.getAttribute('geojson-opacity')) : null,
            marker: null,
        };
        if (inline) {
            try { cfg.data = JSON.parse(trimmed); } catch (err) { console.warn('[maps] geojson: invalid JSON', err); cfg.data = null; }
        }
        // legacy: geojson-color also coloured the points
        if (cfg.color) cfg.marker = { color: cfg.color };
        if (cfg.url || cfg.data) list.push(cfg);
    }
    const extra = vmParseJsonAttr(el, 'geojson-sources', []);
    (Array.isArray(extra) ? extra : []).forEach((s) => {
        if (!s || typeof s !== 'object' || (!s.url && !s.data)) return;
        list.push({
            url: s.url ? String(s.url) : '',
            data: s.data && typeof s.data === 'object' ? s.data : null,
            map: s.map && typeof s.map === 'object' ? s.map : null,
            filter: s.filter && typeof s.filter === 'object' ? s.filter : null,
            refresh: parseFloat(s.refresh || 0) || 0,
            popup: s.popup ? String(s.popup) : '',
            color: s.color ? String(s.color) : '',
            opacity: s.opacity !== undefined ? parseFloat(s.opacity) : null,
            marker: s.marker && typeof s.marker === 'object' ? s.marker : null,
        });
    });
    return list;
}

/** Load all GeoJSON sources of an element (once; after a style switch the layers stay through vmSetStyleKeepingOwn) */
async function vmLoadGeoJson(el, map) {
    if (el._vmGeoSources) return;
    const configs = vmGeoJsonConfigs(el);
    if (!configs.length) return;
    const gen = (el._vmGeoGen = (el._vmGeoGen || 0) + 1);
    el._vmGeoSources = configs.map((cfg, i) => ({
        key: 'geo' + (i + 1),
        id: 'vm-geojson-' + (++vmGeoJsonCounter),
        cfg,
        defaults: Object.fromEntries(Object.entries(cfg.marker || {}).filter(([k]) => VM_GEO_MARKER_KEYS.includes(k))),
        text: '',
        data: null,
        points: [],
        timer: null,
        due: false,
    }));
    await Promise.all(el._vmGeoSources.map((src) => vmFetchGeoSource(src)));
    if (gen !== el._vmGeoGen || el._vmMap !== map) return;
    el._vmGeoSources.forEach((src) => vmApplyGeoSource(el, map, src));
    vmAddMarkers(el, map);
    if (el.getAttribute('fit-bounds') !== 'false') vmFitGeoBounds(el, map);
    vmStartGeoRefresh(el, map);
}

/** Fetch (or take inline) the data of a source; true when it changed */
async function vmFetchGeoSource(src, refresh = false) {
    if (src.cfg.data) {
        if (src.data) return false;
        src.data = src.cfg.data;
        return true;
    }
    const url = vmDataUrl(src.cfg.url);
    if (!url) return false;
    try {
        const res = await fetch(url, refresh ? { cache: 'no-store' } : undefined);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        if (text === src.text) return false;
        const data = JSON.parse(text);
        src.text = text;
        src.data = data;
        return true;
    } catch (err) {
        console.warn('[maps] geojson: URL could not be loaded', src.cfg.url, err);
        return false;
    }
}

/** Points → markers of the source, the rest → its layers */
function vmApplyGeoSource(el, map, src) {
    // circles of the picker (Point + properties.radius) are drawn as areas
    const data = vmExpandCircles(src.data);
    if (!data) return;
    const { cfg } = src;
    src.points = vmGeoJsonToMarkers(data, { mapping: cfg.map, popupProp: cfg.popup, filter: cfg.filter, source: src.key })
        .map((m) => (src.defaults.category && !m.category ? Object.assign(m, { category: String(src.defaults.category) }) : m));
    let features = [];
    if (data.type === 'FeatureCollection' && Array.isArray(data.features)) features = data.features;
    else if (data.type === 'Feature') features = [data];
    const isLabel = (p) => p && (p.vm_label === true || p.vm_label === 1 || p.vm_label === '1');
    const rest = features.filter((f) => f && f.geometry
        && (!['Point', 'MultiPoint'].includes(f.geometry.type) || isLabel(f.properties))
        && (isLabel(f.properties) || vmFeatureMatches(f.properties || {}, cfg.filter)));
    const restData = { type: 'FeatureCollection', features: rest };
    if (map.getSource(src.id)) map.getSource(src.id).setData(restData);
    else vmRenderGeoJson(el, map, src, restData);
}

/** Layers of a source: polygons, lines, region labels; click popups for polygons and lines */
function vmRenderGeoJson(el, map, src, data) {
    const { cfg, id } = src;
    const color = cfg.color || '#2b7095';
    const opacity = Number.isFinite(cfg.opacity) ? cfg.opacity : 0.3;
    map.addSource(id, { type: 'geojson', data });

    // filters as expressions (['geometry-type'], multi variants included); fill ignores other geometries
    // polygons — feature properties (fill, fill_opacity) override the attribute values (e.g. from the region builder)
    map.addLayer({
        id: id + '-fill', type: 'fill', source: id,
        paint: {
            'fill-color': ['coalesce', ['get', 'fill'], color],
            'fill-opacity': ['coalesce', ['get', 'fill_opacity'], opacity],
        },
    });
    map.addLayer({
        id: id + '-fill-outline', type: 'line', source: id,
        filter: ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false],
        paint: { 'line-color': ['coalesce', ['get', 'fill'], color], 'line-width': 2 },
    });
    map.addLayer({
        id: id + '-line', type: 'line', source: id,
        filter: ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
        paint: { 'line-color': ['coalesce', ['get', 'stroke'], color], 'line-width': 3, 'line-opacity': Math.min(opacity * 3, 1) },
        layout: { 'line-join': 'round', 'line-cap': 'round' },
    });
    const labelFilter = ['all', ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false],
        ['any', ['==', ['get', 'vm_label'], true], ['==', ['get', 'vm_label'], 1], ['==', ['get', 'vm_label'], '1']]];
    map.addLayer({
        id: id + '-labels-bg', type: 'circle', source: id,
        filter: [...labelFilter, ['==', ['get', 'label_kind'], 'region']],
        paint: {
            'circle-radius': 16,
            'circle-color': ['coalesce', ['get', 'label_bg'], '#111827'],
            'circle-opacity': 0.92,
        },
    });
    map.addLayer({
        id: id + '-labels', type: 'symbol', source: id,
        filter: labelFilter,
        layout: {
            'text-field': ['coalesce', ['get', 'label'], ['get', 'name'], ''],
            'text-size': ['case', ['==', ['get', 'label_kind'], 'region'], 13, 11],
            'text-font': ['Open Sans Semibold', 'Arial Unicode MS Bold'],
            'text-allow-overlap': true,
            'text-ignore-placement': true,
        },
        paint: {
            'text-color': ['coalesce', ['get', 'label_color'], '#111827'],
            'text-halo-color': '#ffffff',
            'text-halo-width': ['case', ['==', ['get', 'label_kind'], 'region'], 0.2, 1.2],
            'text-halo-blur': 0.4,
        },
    });
    // the marker layers stay on top
    if (map.getLayer('vm-markers-pin')) {
        [id + '-fill', id + '-fill-outline', id + '-line', id + '-labels-bg', id + '-labels']
            .forEach((l) => map.moveLayer(l, map.getLayer('vm-markers-spider') ? 'vm-markers-spider' : 'vm-markers-pin'));
    }

    [id + '-line', id + '-fill'].forEach((layer) => {
        map.on('click', layer, (e) => {
            const props = e.features[0].properties || {};
            const content = cfg.map && cfg.map.popup !== undefined
                ? vmRenderTemplate(cfg.map.popup, props, true)
                : vmGeoJsonPopupHtml(props, cfg.popup, false);
            if (!content) return;
            const featurePopup = new maplibregl.Popup({ focusAfterOpen: false })
                .setLngLat(e.lngLat)
                .setHTML(content)
                .addTo(map);
            vmBindFeaturePopupA11y(map, featurePopup, el);
        });
        map.on('mouseenter', layer, () => map.getCanvasContainer().classList.add('vm-pointer'));
        map.on('mouseleave', layer, () => map.getCanvasContainer().classList.remove('vm-pointer'));
    });
}

/** Fit the view to all GeoJSON features and markers (once after the first load) */
function vmFitGeoBounds(el, map) {
    const coords = [];
    const walk = (arr) => {
        if (!Array.isArray(arr)) return;
        if (typeof arr[0] === 'number') { coords.push(arr); return; }
        arr.forEach(walk);
    };
    (el._vmGeoSources || []).forEach((src) => {
        const d = src.data;
        const features = d && d.type === 'FeatureCollection' ? d.features || [] : d && d.type === 'Feature' ? [d] : [];
        features.forEach((f) => { if (f && f.geometry) walk(f.geometry.coordinates); });
    });
    if (el._vmMarkers) el._vmMarkers.visible.forEach((m) => coords.push([m.lng, m.lat]));
    if (!coords.length) return;
    try {
        const first = [coords[0][0], coords[0][1]];
        const bounds = coords.reduce((b, c) => b.extend([c[0], c[1]]), new maplibregl.LngLatBounds(first, first));
        vmFitBounds(map, bounds, { padding: 50, maxZoom: 16, duration: 500 });
    } catch (_) { /* invalid coordinates */ }
}

/** Reload sources with refresh (seconds, min. 5) – paused while the tab is hidden, caught up when it shows again */
function vmStartGeoRefresh(el, map) {
    const sources = (el._vmGeoSources || []).filter((s) => s.cfg.url && s.cfg.refresh > 0);
    if (!sources.length) return;
    const reload = async (src) => {
        src.due = false;
        const changed = await vmFetchGeoSource(src, true);
        if (!changed || el._vmMap !== map || !el._vmGeoSources) return;
        vmApplyGeoSource(el, map, src);
        // markers: not while a popup, a spider or a focused marker is open – done when it closes
        if (vmMarkersBusy(el)) { if (el._vmMarkers) el._vmMarkers.deferred = true; return; }
        vmAddMarkers(el, map);
    };
    sources.forEach((src) => {
        src.timer = setInterval(() => {
            if (document.hidden) { src.due = true; return; }
            reload(src);
        }, Math.max(5, src.cfg.refresh) * 1000);
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden || !el._vmGeoSources) return;
        el._vmGeoSources.forEach((src) => { if (src.due) reload(src); });
    }, { signal: vmSignal(el) });
}

/** Remove all GeoJSON sources, layers and timers (attribute change, destroy) */
function vmClearGeoJson(el, map) {
    const sources = el._vmGeoSources || [];
    el._vmGeoSources = null;
    el._vmGeoGen = (el._vmGeoGen || 0) + 1;
    sources.forEach((src) => {
        if (src.timer) clearInterval(src.timer);
        if (!map) return;
        try {
            ['-labels', '-labels-bg', '-line', '-fill-outline', '-fill'].forEach((s) => { if (map.getLayer(src.id + s)) map.removeLayer(src.id + s); });
            if (map.getSource(src.id)) map.removeSource(src.id);
        } catch (_) { /* map removed */ }
    });
}

/** GeoJSON attributes changed: load everything again */
function vmReloadGeoJson(el) {
    const map = el._vmMap;
    if (!map || !el.classList.contains('vm-map-ready')) return;
    clearTimeout(el._vmGeoTimer);
    el._vmGeoTimer = setTimeout(() => {
        vmClearGeoJson(el, map);
        vmLoadGeoJson(el, map).then(() => { if (el._vmMarkers) vmQueueMarkerRefresh(el); });
    }, 0);
}

/* ---------- MapLibre GL Controls ---------- */

/* ---------- In Karten-App öffnen ---------- */

const VM_MAP_APPS = {
    google: {
        label: 'Google Maps',
        url: (t) => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(t.text),
    },
    apple: {
        label: null, // lang files: apple_maps
        url: (t) => 'https://maps.apple.com/?daddr=' + encodeURIComponent(t.text),
    },
    osm: {
        label: 'OpenStreetMap',
        url: (t) => t.coords
            ? 'https://www.openstreetmap.org/?mlat=' + t.coords[0] + '&mlon=' + t.coords[1] + '#map=17/' + t.coords[0] + '/' + t.coords[1]
            : 'https://www.openstreetmap.org/search?query=' + encodeURIComponent(t.text),
    },
    waze: {
        label: 'Waze',
        url: (t) => t.coords
            ? 'https://waze.com/ul?ll=' + t.coords[0] + ',' + t.coords[1] + '&navigate=yes'
            : 'https://waze.com/ul?q=' + encodeURIComponent(t.text) + '&navigate=yes',
    },
};

/** Ziel für „In Karten-App öffnen“: map-apps-target, route-to, erster Marker oder Kartenmitte */
function vmMapAppsTarget(el) {
    const explicit = (el.getAttribute('map-apps-target') || el.getAttribute('route-to') || '').trim();
    if (explicit) return explicit;
    try {
        const markers = JSON.parse(el.getAttribute('markers') || '[]');
        if (Array.isArray(markers) && markers[0] && markers[0].lat !== undefined) return markers[0].lat + ',' + markers[0].lng;
    } catch (_) { /* kein gültiges JSON */ }
    if (el._vmMap) {
        const c = el._vmMap.getCenter();
        return c.lat.toFixed(6) + ',' + c.lng.toFixed(6);
    }
    return (el.getAttribute('center') || '').trim();
}

function vmParseMapAppsTarget(text) {
    const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(text);
    return { text: text.trim(), coords: m ? [m[1], m[2]] : null };
}

/**
 * Knopf mit Auswahlliste „In Karten-App öffnen“. getTarget() liefert beim Öffnen das aktuelle Ziel
 * (Adresse oder lat,lng). Links öffnen in neuem Tab bzw. in der App (Universal Links).
 */
function vmMapAppsMenu(el, getTarget) {
    const wanted = String(el.getAttribute('map-apps') || '').toLowerCase().split(/[\s,]+/).filter((k) => VM_MAP_APPS[k]);
    const keys = wanted.length ? wanted : Object.keys(VM_MAP_APPS);
    const label = el.getAttribute('map-apps-label') || vmT('map_apps');

    const wrap = document.createElement('div');
    wrap.className = 'vm-apps';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vm-apps-btn';
    btn.setAttribute('aria-haspopup', 'true');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg><span></span>';
    btn.querySelector('span').textContent = label;
    const menu = document.createElement('ul');
    menu.className = 'vm-apps-menu';
    menu.hidden = true;
    wrap.append(btn, menu);

    const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    const open = () => {
        const target = vmParseMapAppsTarget(getTarget() || '');
        menu.innerHTML = '';
        if (!target.text) {
            const li = document.createElement('li');
            li.className = 'vm-apps-empty';
            li.textContent = vmT('map_apps_empty');
            menu.appendChild(li);
        }
        else keys.forEach((k) => {
            const li = document.createElement('li');
            const a = document.createElement('a');
            a.href = VM_MAP_APPS[k].url(target);
            a.target = '_blank';
            a.rel = 'noopener';
            a.textContent = VM_MAP_APPS[k].label || vmT(k + '_maps');
            a.addEventListener('click', close);
            li.appendChild(a);
            menu.appendChild(li);
        });
        menu.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        menu.querySelector('a')?.focus();
    };
    btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (menu.hidden) open(); else close();
    });
    // schließen: Klick daneben, Esc, Fokus verlässt das Menü
    document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) close(); }, { signal: vmSignal(el) });
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { e.stopPropagation(); close(); btn.focus(); } });
    wrap.addEventListener('focusout', (e) => { if (!wrap.contains(e.relatedTarget)) close(); });

    return wrap;
}

/** „In Karten-App öffnen“ als MapLibre-Control (ohne Route-Panel) */
class VMMapAppsControl {
    constructor(el) { this.el = el; }
    onAdd() {
        const c = document.createElement('div');
        c.className = 'maplibregl-ctrl maplibregl-ctrl-group vm-apps-ctrl';
        c.appendChild(vmMapAppsMenu(this.el, () => vmMapAppsTarget(this.el)));
        this.container = c;
        return c;
    }
    onRemove() { this.container?.remove(); }
}

/**
 * Fullscreen-Control für MapLibre GL
 *
 * Schaltet das ganze <vector-map>-Element in den Vollbildmodus – nicht nur die Karte –, damit Routenplaner,
 * Hinweise und eigene Knöpfe (alle am Element) auch im Vollbild da sind. Wo Element-Vollbild fehlt (iPhone) oder
 * scheitert, füllt das Element per CSS den Bildschirm (Klasse vm-fs-pseudo, Esc beendet).
 */
class VMFullscreenControl {
    onAdd(map) {
        this.map = map;
        const container = document.createElement('div');
        container.className = 'maplibregl-ctrl maplibregl-ctrl-group vm-fs-ctrl';

        const btn = document.createElement('button');
        btn.className = 'maplibregl-ctrl-icon vm-fs-btn';
        btn.type = 'button';
        btn.title = vmT('fullscreen');
        btn.setAttribute('aria-label', vmT('fullscreen'));
        btn.setAttribute('aria-pressed', 'false');
        btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="15" height="15" aria-hidden="true" focusable="false"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';

        btn.addEventListener('click', () => this.toggleFullscreen());
        container.appendChild(btn);

        this.container = container;
        this.fullscreenBtn = btn;
        this._onChange = () => this.updateButton();
        this._onKey = (e) => { if (e.key === 'Escape' && this.target().classList.contains('vm-fs-pseudo')) this.setPseudo(false); };
        document.addEventListener('fullscreenchange', this._onChange);
        document.addEventListener('webkitfullscreenchange', this._onChange);
        document.addEventListener('keydown', this._onKey);

        return container;
    }

    /** Vollbild-Ziel: das <vector-map>-Element samt Panels, sonst der Kartencontainer */
    target() {
        const c = this.map.getContainer();
        return c.closest('vector-map, vectormap') || c;
    }

    isActive() {
        const t = this.target();
        return (document.fullscreenElement || document.webkitFullscreenElement) === t || t.classList.contains('vm-fs-pseudo');
    }

    setPseudo(on) {
        const t = this.target();
        t.classList.toggle('vm-fs-pseudo', on);
        document.documentElement.classList.toggle('vm-fs-lock', on);
        this.updateButton();
    }

    toggleFullscreen() {
        const t = this.target();
        if (this.isActive()) {
            if (t.classList.contains('vm-fs-pseudo')) this.setPseudo(false);
            else (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
            return;
        }
        const req = t.requestFullscreen || t.webkitRequestFullscreen;
        if (!req) { this.setPseudo(true); return; }
        try {
            const p = req.call(t);
            if (p && typeof p.catch === 'function') p.catch(() => this.setPseudo(true));
        } catch (_) {
            this.setPseudo(true);
        }
    }

    updateButton() {
        const on = this.isActive();
        this.fullscreenBtn?.classList.toggle('vm-fs-active', on);
        this.fullscreenBtn?.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (this.fullscreenBtn) {
            this.fullscreenBtn.title = vmT(on ? 'fullscreen_exit' : 'fullscreen');
        }
        // fullscreen: normal gestures, the page cannot scroll anyway
        const el = this.map._vmEl;
        if (el) vmUpdateScrollProtection(el, this.map);
        // Karte an die neue Größe anpassen
        requestAnimationFrame(() => { try { this.map.resize(); } catch (_) { /* Karte entfernt */ } });
    }

    /**
     * Directly below the zoom buttons (same corner), the button moves into their group: one column with one
     * frame instead of a second box.
     */
    joinNavigation() {
        const prev = this.container?.previousElementSibling;
        if (!prev || !prev.querySelector('.maplibregl-ctrl-zoom-in')) return;
        prev.appendChild(this.fullscreenBtn);
        this.container.remove();
    }

    onRemove() {
        this.fullscreenBtn?.remove();
        this.container?.remove();
        document.removeEventListener('fullscreenchange', this._onChange);
        document.removeEventListener('webkitfullscreenchange', this._onChange);
        document.removeEventListener('keydown', this._onKey);
        if (this.target().classList.contains('vm-fs-pseudo')) this.setPseudo(false);
    }
}

/* ---------- Aufräumen ---------- */

/** AbortSignal je Karten-Element: globale Listener (document) damit anmelden, beim Entfernen alles auf einmal lösen */
function vmSignal(el) {
    if (!el._vmAbort) el._vmAbort = new AbortController();
    return el._vmAbort.signal;
}

/** Alle Karten lösen, deren Element nicht mehr im Dokument hängt */
function vmSweepDetachedMaps() {
    VM_ACTIVE_MAPS.slice().forEach((map) => {
        const c = map.getContainer();
        if (c.isConnected) return;
        const host = c.closest('vector-map, vectormap');
        if (host) vmDestroyMap(host);
        else { try { map.remove(); } catch (_) { /* */ } }
    });
}

/** Karte und alles Drumherum lösen (Element aus dem DOM, PJAX-Wechsel) */
function vmDestroyMap(el) {
    vmClearGeoJson(el, null);
    clearTimeout(el._vmMarkerTimer);
    clearTimeout(el._vmGeoTimer);
    if (el._vmMap) { try { el._vmMap.remove(); } catch (_) { /* schon weg */ } }
    if (el._vmLegend) { el._vmLegend.remove(); el._vmLegend = null; }
    if (el._vmResizeObs) { el._vmResizeObs.disconnect(); el._vmResizeObs = null; }
    if (el._vmObserver) { el._vmObserver.disconnect(); el._vmObserver = null; }
    if (el._vmAbort) { el._vmAbort.abort(); el._vmAbort = null; }
    if (el._vmMarkerList) { el._vmMarkerList.remove(); el._vmMarkerList = null; }
    if (el._vmTools) { el._vmTools.remove(); el._vmTools = null; }
    if (el._vmTextAlt) { el._vmTextAlt.remove(); el._vmTextAlt = null; }
    clearTimeout(el._vmSearchTimer);
    clearTimeout(el._vmLiveTimer);
    VM_SCHEME_ELEMENTS.delete(el);
    if (el.classList.contains('vm-fs-pseudo')) {
        el.classList.remove('vm-fs-pseudo');
        document.documentElement.classList.remove('vm-fs-lock');
    }
}

/**
 * Build a map again from its current attributes (e.g. after many attribute changes in an editor): destroys the map,
 * removes the generated DOM, resets the internal state and initializes the element anew. Fallback content stays.
 */
function vmRebuild(el) {
    if (!el) return;
    vmDestroyMap(el);
    if (el._vmFallback) {
        [...el._vmFallback.childNodes].forEach((n) => el.insertBefore(n, el._vmFallback));
        el._vmFallback.remove();
    }
    // generated children (map pane, panels, widgets, info window, badges); author content was moved to vm-fallback
    [...el.children].forEach((c) => {
        if (c.classList.contains('mapinfo')) return;
        if ([...c.classList].some((k) => k.startsWith('vm-') || k.startsWith('maplibregl'))) c.remove();
    });
    const keep = new Set(['_vmApiAttached', '_vmInlineInfoRead']);
    Object.keys(el).forEach((k) => { if (k.startsWith('_vm') && !keep.has(k)) delete el[k]; });
    [...el.classList].forEach((k) => { if (k.startsWith('vm-')) el.classList.remove(k); });
    initVectorMap(el);
}

/* ---------- Custom Element ---------- */
class VectorMapElement extends HTMLElement {
    connectedCallback()    { initVectorMap(this); }
    disconnectedCallback() { vmDestroyMap(this); }
}

if (!customElements.get('vector-map')) {
    customElements.define('vector-map', VectorMapElement);
}

// Auch wenn das Script erst nach dem Seitenaufbau geladen wird (Lazy-Loading, PJAX), initialisieren
const vmStartPicker = () => { if (!vmPickerInstance) vmPickerInstance = new VectorMapPicker(); };
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', vmStartPicker);
} else {
    vmStartPicker();
}


/* ---------- Globale API (Kompatibilität mit Skripten ohne Modul) ---------- */

const VM_PUBLIC = {
    maplibregl,
    initVectorMap,
    vmApplyTheme,
    vmLoadAndApplyTheme,
    vmSetLanguage,
    vmProxyUrl,
    vmProxyStyleUrl,
    vmTransformRequest,
    vmWrapGetWithCoalesce,
    vmWrapAnyGetWithCoalesce,
    vmFixExtrusionLayers,
    vmDestroyMap,
    rebuild: vmRebuild,
    pinIcons: Object.keys(VM_PIN_ICONS),
    pinShapes: Object.keys(VM_PIN_SHAPES),
    VM_BUILT_IN_THEMES,
    VM_OFM_STYLES,
    VM_EXTRA_STYLES,
    VM_THEME_BASES,
    openPicker: vmOpenPicker,
    geocode: vmGeocode,
    parseLatLng: vmParseLatLng,
    proxyUrl: vmProxyUrl,
    deriveThemeColors: vmDeriveThemeColors,
    darkThemeColors: vmDarkThemeColors,
    isDarkPage: vmIsDarkPage,
    THEME_COLOR_KEYS: VM_THEME_COLOR_KEYS,
};
Object.entries(VM_PUBLIC).forEach(([name, value]) => { if (/^(vm|VM_|maplibregl|initVectorMap)/.test(name) && !(name in window)) window[name] = value; });
// window.VectorMaps.ready: vom Lader angelegt (dann hier auflösen), sonst direkt erfüllt
const vmApi = window.VectorMaps = Object.assign(window.VectorMaps || {}, VM_PUBLIC);
if (typeof vmApi.__resolveReady === 'function') { vmApi.__resolveReady(VM_PUBLIC); delete vmApi.__resolveReady; }
else vmApi.ready = Promise.resolve(VM_PUBLIC);
document.dispatchEvent(new CustomEvent('vectormaps:ready', { detail: VM_PUBLIC }));
