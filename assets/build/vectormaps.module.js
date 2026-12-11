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
 *   markers='[{lat,lng,title,popup,color,icon,html,url,address,anchor,size}]'
 *   cluster                    cluster always; cluster="off" never; cluster="100" from 100 markers on
 *                              (default: from 50 markers on)
 *   marker-list                accessible list of all markers below the map, kept in sync (click → map + popup)
 *
 * Element methods (available once the element is initialized):
 *   el.setMarkers(markers)              replace the markers (array as in the markers attribute)
 *   el.getMarkers()                     normalized markers [{index,lat,lng,title,popup,color,…}]
 *   el.openMarker(index)                show a marker (zoom in, open its popup); returns a Promise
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
 * Global API (window.VectorMaps, resolved with VectorMaps.ready / event "vectormaps:ready"):
 *   openPicker(input, options) → Promise<{lat,lng}|null>, geocode(query, limit), parseLatLng(value), proxyUrl(url),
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

/** Address search: own endpoint (logged-in users), otherwise Nominatim through the proxy → [{label, lat, lng}] */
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
        return (Array.isArray(data) ? data : []).map((r) => ({ label: String(r.display_name || ''), lat: parseFloat(r.lat), lng: parseFloat(r.lon) }))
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
const VM_LAND_DARK = '#1b1d22';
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

/**
 * Complete a partial theme. Every key of VM_THEME_COLOR_KEYS is returned; given values are kept as they are
 * (trimmed), missing ones are derived from land (background) and accent (falls back to route_line):
 *   dark = luminance(land) < 0.2
 *   water/green from fixed hues mixed into land, farmland = land→green 45 %, roads lighter than land,
 *   casing/building/outline darker (lighter on dark land), label = land→ink, rail/boundary = land→label,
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
    const land = hex('land') || VM_LAND_LIGHT;
    const dark = vmLuminance(land) < 0.2;
    const ink = dark ? '#ffffff' : '#000000';
    const accent = hex('accent') || hex('route_line') || (dark ? VM_ACCENT_DARK : VM_ACCENT_LIGHT);
    const label = hex('label') || vmMixColor(land, ink, dark ? 0.82 : 0.78);
    const green = hex('green') || vmMixColor(land, dark ? '#2e5a3a' : '#b5d29a', dark ? 0.55 : 0.6);
    const derived = {
        land,
        water: vmMixColor(land, dark ? '#24507a' : '#8fc1e8', dark ? 0.55 : 0.7),
        green,
        farmland: vmMixColor(land, green, 0.45),
        road_major: vmMixColor(land, '#ffffff', dark ? 0.24 : 0.85),
        road_minor: vmMixColor(land, '#ffffff', dark ? 0.12 : 0.55),
        road_casing: vmMixColor(land, '#000000', dark ? 0.35 : 0.16),
        rail: vmMixColor(land, label, 0.4),
        building: vmMixColor(land, ink, dark ? 0.1 : 0.09),
        outline: vmMixColor(land, ink, dark ? 0.2 : 0.18),
        label,
        label_halo: land,
        road_label: vmMixColor(label, land, 0.15),
        route_line: accent,
        boundary: vmMixColor(land, label, 0.45),
        accent,
    };
    const out = {};
    for (const key of VM_THEME_COLOR_KEYS) out[key] = given(key) ?? derived[key];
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
    const map = {
        liberty: 'dark',
        bright: 'dark',
        positron: 'dark',
        'versatiles-colorful': 'versatiles-colorful-dark',
        'versatiles-gray': 'versatiles-gray-dark',
    };
    return map[style] || style;
}

/** Dark counterpart of a built-in theme (all built-in light themes → dark) */
function vmDarkBuiltInTheme(name, builtIns) {
    if (!builtIns || !builtIns[name] || name === 'dark') return name;
    return builtIns.dark ? 'dark' : name;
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
        url: str(m.url),
        address: str(m.address),
        anchor: ['bottom', 'center', 'top', 'left', 'right'].includes(m.anchor) ? m.anchor : 'bottom',
        size: Array.isArray(m.size) && m.size.length >= 2 ? [parseFloat(m.size[0]) || 32, parseFloat(m.size[1]) || 32] : null,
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
        vmApplySchemeClass(this.dialog, vmIsDarkPage());
        vmWatchScheme();
        this.dialog.showModal();
        const promise = new Promise((resolve) => { this.resolve = resolve; });
        requestAnimationFrame(() => this.initPickerMap(input));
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
        if (this._pickerStyleName === styleName) {
            this.applyCurrentPickerTheme();
            return;
        }
        this._pickerStyleName = styleName;
        this.map.setStyle(vmProxyStyleUrl(styleName));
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
        if (el && this.marker) {
            const ll = this.marker.getLngLat();
            el.textContent = vmFormatLatLng(ll.lat, ll.lng);
        }
    }

    initPickerMap(input) {
        // start: centre of Germany, or the value of the input
        let start = { lat: 51.1656, lng: 10.4515 };
        let zoom = 5.5;
        const current = vmParseLatLng(input.value);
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
                style: vmProxyStyleUrl(this._pickerStyleName),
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
            this.map.on('style.load', () => vmFixStyleFilters(this.map));
            vmIgnoreMissingImages(this.map);
            this.map.addControl(new maplibregl.NavigationControl());
            this.marker = new maplibregl.Marker({ draggable: true, color: '#d9534f' }).setLngLat([start.lng, start.lat]).addTo(this.map);
            this.marker.on('dragend', () => this.updateCoords());
            this.map.on('click', (e) => { this.marker.setLngLat(e.lngLat); this.updateCoords(); });
            this.map.on('load', () => {
                this.map.resize();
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
        }
        this.updateCoords();
    }

    moveTo(lat, lng) {
        if (this.map) this.map.flyTo({ center: [lng, lat], zoom: 15 });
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
                                satellite, a theme name or a full style URL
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
     markers='[{lat,lng,title,popup,color,icon,html,url,address,anchor,size}]'
       – title   plain text: accessible name, list entry, popup heading
       – popup   HTML of the popup (otherwise title + address + url)
       – color   pin colour (#hex)
       – icon    image URL → custom pin <img>;  html → custom pin from HTML
       – anchor  anchor of a custom pin: bottom (default) | center | top | left | right
       – size    [width, height] px of an icon pin
     cluster | cluster="off" | cluster="100"   clustering (default: from 50 markers on)
     marker-list                list of all markers below the map
     fit-bounds="false"         keep center/zoom instead of fitting markers/GeoJSON
     show-satellite             satellite toggle (ESRI World Imagery)
     route-from / route-to      route start/destination (coordinates or address)
     route-mode="driving"       driving | walking | cycling
     route-panel                route planner with address search
     route-to-locked            fixed destination in the route planner
     route-no-steps             no turn-by-turn list
     map-apps                   "open in a map app" (google,apple,osm,waze), map-apps-target, -label, -position
     nearby="amenity=charging_station"  Overpass search around the centre, nearby-radius, nearby-label, nearby-locate
     geojson="URL or JSON"      GeoJSON overlay, geojson-color, geojson-opacity, geojson-popup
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
            land:              '#16161d',
            water:             '#0a1520',
            green:             '#1a2a18',
            farmland:          '#1e2b1a',
            road_major:        '#2a3850',
            road_minor:        '#1e1e2a',
            road_casing:       '#1a1a2a',
            rail:              '#252538',
            building:          '#1e1e2e',
            outline:           '#2a2a3a',
            label:             '#b8c8d8',
            label_halo:        '#16161d',
            road_label:        '#c8d8e8',
            route_line:        '#4a9cc8',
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
    return proxy ? vmWithParam(proxy, 'target_url', url) : url;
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
    if (VM_THEME_BASES.includes(name)) return name;
    const known = vmThemeBaseStyleMap()[name];
    return VM_THEME_BASES.includes(known) ? known : 'liberty';
}

function vmProxyStyleUrl(nameOrUrl) {
    if (nameOrUrl === 'satellite') return VM_SATELLITE_STYLE;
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

/** Fonts, die OpenFreeMap tatsächlich hostet */
const VM_OFM_KNOWN_FONTS = ['Noto Sans Regular', 'Noto Sans Bold', 'Noto Sans Italic', 'Noto Sans Bold Italic'];

function vmTransformRequest(url) {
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

function vmApplyTheme(map, colors) {
    if (!colors) return;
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
                if (type === 'fill') {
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
    if (typeof style === 'string') {
        map._vmBaseStyle = style.startsWith('http') ? style : vmResolveBaseStyle(style);
        map._vmNoLanguage = map._vmBaseStyle.startsWith('basemap-de');
    }
    map.setStyle(typeof style === 'string' ? vmProxyStyleUrl(style) : style, {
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
 *   vmDarkThemeColors(); named theme → built-in light themes become "dark", custom themes load their "dark"
 *   counterpart (vmLoadAndApplyTheme); plain style → its dark counterpart (vmDarkStyleFor).
 */
function vmResolveAppearance(el, dark) {
    const cfg = vmConfig();
    const mapStyle = el.getAttribute('map-style') || cfg.style || 'liberty';
    const isRaster = VM_RASTER_STYLES.includes(mapStyle);
    const isUrl = mapStyle.startsWith('http');
    const isThemeStyle = !isRaster && !isUrl && !VM_OFM_STYLES.includes(mapStyle) && !VM_EXTRA_STYLES[mapStyle];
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
        if (dark) theme = vmDarkBuiltInTheme(theme, VM_BUILT_IN_THEMES);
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

function initVectorMap(el) {
    if (el._vmInitialized) return;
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
        'dark-mode', 'theme-colors', 'theme-colors-dark', 'theme', 'map-style',
        'markers', 'cluster', 'marker-list',
    ]);
    const appearanceAttrs = new Set(['dark-mode', 'theme-colors', 'theme-colors-dark', 'theme', 'map-style']);
    const markerAttrs = new Set(['markers', 'cluster', 'marker-list']);

    const observer = new MutationObserver((mutations) => {
        mutations.forEach((m) => {
            if (m.type !== 'attributes') return;
            if (!dynamicAttrs.has(m.attributeName)) return;
            if (appearanceAttrs.has(m.attributeName)) {
                vmUpdateAppearance(el);
                return;
            }
            if (markerAttrs.has(m.attributeName)) {
                if (el._vmMap) vmQueueMarkerRefresh(el);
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
    const blank = (id) => {
        if (map.hasImage(id)) return;
        // own pin and cluster images are drawn on demand (vmDrawMarkerImage), everything else becomes a blank pixel
        if ((id.startsWith('vm-pin|') || id.startsWith('vm-cl|')) && vmDrawMarkerImage(map, id)) return;
        map.addImage(id, { width: 1, height: 1, data: new Uint8ClampedArray(4) });
    };
    if (typeof map.setMissingStyleImageResolver === 'function') map.setMissingStyleImageResolver(blank);
    else map.on('styleimagemissing', (e) => blank(e.id));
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
        style: vmProxyStyleUrl(mapStyle),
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
        },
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
        map.addControl(new VMFullscreenControl(), fsPos);
    }

    if (el.hasAttribute('locate')) {
        vmAddLocateButton(el, map);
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

/**
 * Erstellt ein DOM-Element für einen benutzerdefinierten Marker (icon / html).
 * @param {{icon?: string, html?: string, size?: number[], anchor?: string}} m
 * @returns {HTMLElement|null}
 */
function vmCreateMarkerEl(m) {
    if (m.html) {
        const div = document.createElement('div');
        div.className = 'vm-custom-marker';
        div.innerHTML = m.html;
        return div;
    }
    if (m.icon) {
        const img = document.createElement('img');
        img.src = m.icon;
        img.className = 'vm-icon-marker';
        img.alt = '';
        if (m.size && m.size.length >= 2) {
            img.style.width  = m.size[0] + 'px';
            img.style.height = m.size[1] + 'px';
        } else {
            img.style.width  = '32px';
            img.style.height = '32px';
        }
        return img;
    }
    return null;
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

        popupEl.setAttribute('role', 'dialog');
        popupEl.setAttribute('aria-modal', 'false');
        if (el) el._vmLastPopup = popup;

        const closeBtn = popupEl.querySelector('.maplibregl-popup-close-button');
        if (closeBtn) {
            closeBtn.setAttribute('aria-label', vmT('popup_close'));
            if (openedViaKeyboard) {
                requestAnimationFrame(() => closeBtn.focus());
            }
        }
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

        popupEl.setAttribute('role', 'dialog');
        popupEl.setAttribute('aria-modal', 'false');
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
 * by symbol layers with generated pin/cluster images – fast for thousands of points. DOM elements exist only for
 *   – focus proxies: invisible buttons over the visible pins/clusters (keyboard, screen readers), capped,
 *   – custom pins (icon / html), only while visible and not clustered,
 *   – spiderfied markers (inseparable markers fanned out with leader lines).
 * Markers at the same address (< 1 m) become one stacked pin with a combined popup.
 * ---------------------------------------------------------------------------------------------------------------- */

const VM_CLUSTER_THRESHOLD = 50;
const VM_PROXY_LIMIT = 150;
const VM_STACK_METERS = 1;
const VM_SPIDER_METERS = 5;
const VM_PIN_W = 26;
const VM_PIN_H = 36;

/** Colours of pins and clusters from the current theme (dark-aware) */
function vmMarkerPalette(el) {
    const colors = (el._vmMap && el._vmMap._vmThemeColors) || null;
    const dark = !!el._vmDark;
    const accentRaw = (colors && vmParseHex(colors.accent) && colors.accent) || (dark ? VM_ACCENT_DARK : VM_ACCENT_LIGHT);
    const accent = vmToHex(vmParseHex(accentRaw));
    const ring = dark ? '#111318' : '#ffffff';
    return { accent, onAccent: vmReadableOn(accent), ring };
}

/** Draw pin and cluster images on demand (MapLibre asks through the missing image resolver) */
function vmDrawMarkerImage(map, id) {
    const parts = id.split('|');
    const ratio = 2;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    if (parts[0] === 'vm-pin') {
        // vm-pin|color|ring|count
        const [, color, ring, count] = parts;
        const w = VM_PIN_W;
        const h = VM_PIN_H;
        canvas.width = w * ratio;
        canvas.height = h * ratio;
        ctx.scale(ratio, ratio);
        const cx = w / 2;
        const r = w / 2 - 2;
        ctx.beginPath();
        ctx.moveTo(cx, h - 1);
        ctx.bezierCurveTo(cx - 3, h - 9, 2, r + 9, 2, r + 2);
        ctx.arc(cx, r + 2, r, Math.PI, 0);
        ctx.bezierCurveTo(w - 2, r + 9, cx + 3, h - 9, cx, h - 1);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = ring;
        ctx.stroke();
        if (count) {
            ctx.fillStyle = vmReadableOn(vmParseHex(color) ? color : '#2b7095');
            ctx.font = 'bold ' + (count.length > 2 ? 9 : 11) + 'px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(count, cx, r + 2.5);
        } else {
            ctx.beginPath();
            ctx.arc(cx, r + 2, 4, 0, Math.PI * 2);
            ctx.fillStyle = ring;
            ctx.fill();
        }
    } else if (parts[0] === 'vm-cl') {
        // vm-cl|accent|onAccent|ring|label
        const [, accent, onAccent, ring, label] = parts;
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
    } else {
        return false;
    }
    if (!map.hasImage(id)) map.addImage(id, ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: ratio });
    return true;
}

/** icon-image expressions for the current palette */
function vmPinImageExpr(pal) {
    return ['concat', 'vm-pin|',
        ['case', ['==', ['get', 'color'], ''], pal.accent, ['get', 'color']],
        '|', pal.ring, '|',
        ['case', ['>', ['get', 'n'], 1], ['to-string', ['get', 'n']], '']];
}
function vmClusterImageExpr(pal) {
    return ['concat', 'vm-cl|', pal.accent, '|', pal.onAccent, '|', pal.ring, '|', ['to-string', ['get', 'point_count_abbreviated']]];
}

function vmParseMarkersAttr(el) {
    const raw = el.getAttribute('markers');
    if (!raw) return [];
    try {
        const list = JSON.parse(raw);
        return Array.isArray(list) ? list : [];
    } catch (e) {
        console.warn('[maps] markers: invalid JSON', e);
        return [];
    }
}

/** Build the marker state, the source, the layers and the handlers (once per map), then the data */
function vmAddMarkers(el, map) {
    // no source/layers for maps without markers (created later when the attribute appears)
    if (!el._vmMarkers && !el.hasAttribute('markers')) return;
    if (!el._vmMarkers) el._vmMarkers = ({
        src: 'vm-markers', items: [], groups: [], proxies: new Map(), spider: null, popup: null, cluster: null, clusterMaxZoom: 16,
    });
    vmSetMarkerData(el, map, true);
}

/** Debounced re-render after attribute changes */
function vmQueueMarkerRefresh(el) {
    clearTimeout(el._vmMarkerTimer);
    el._vmMarkerTimer = setTimeout(() => {
        if (!el._vmMap || !el.classList.contains('vm-map-ready')) return; // the load handler adds them
        if (el._vmMarkers) vmSetMarkerData(el, el._vmMap, false); else vmAddMarkers(el, el._vmMap);
    }, 0);
}

function vmSetMarkerData(el, map, initial) {
    const state = el._vmMarkers;
    const items = vmParseMarkersAttr(el).map((m, i) => vmNormalizeMarker(m, i)).filter(Boolean);
    items.forEach((m, i) => { m.index = i; });
    state.items = items;
    state.groups = vmGroupMarkers(items, VM_STACK_METERS);
    vmCollapseSpider(el, false);
    vmCloseMarkerPopup(el, false);
    // markers changed: proxies are rebuilt
    state.proxies.forEach((m) => m.remove());
    state.proxies.clear();

    const features = state.groups.map((g, gi) => {
        const first = items[g[0]];
        const custom = g.length === 1 && (first.html || first.icon) ? 1 : 0;
        return {
            type: 'Feature',
            properties: { g: gi, n: g.length, color: g.length === 1 ? first.color : '', custom, lat: first.lat },
            geometry: { type: 'Point', coordinates: [first.lng, first.lat] },
        };
    });
    const data = { type: 'FeatureCollection', features };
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
    vmRenderMarkerList(el);

    if (initial && items.length > 1 && el.getAttribute('fit-bounds') !== 'false') vmFitMarkerBounds(map, items);
    vmQueueMarkerDomSync(el);
}

function vmAddMarkerLayers(el, map) {
    const pal = vmMarkerPalette(el);
    map.addLayer({
        id: 'vm-markers-pin',
        type: 'symbol',
        source: 'vm-markers',
        filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'custom'], 0]],
        layout: {
            'icon-image': vmPinImageExpr(pal),
            'icon-anchor': 'bottom',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            // southern pins in front
            'symbol-sort-key': ['-', 0, ['get', 'lat']],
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
            'icon-ignore-placement': true,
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

/** Click/Enter on a pin: overlapping pins → spiderfy, otherwise the popup (combined for stacked markers) */
function vmActivateGroup(el, g, viaKeyboard, trigger = null) {
    const map = el._vmMap;
    const state = el._vmMarkers;
    const first = state.items[state.groups[g][0]];
    const p = map.project([first.lng, first.lat]);
    const box = [[p.x - 10, p.y - VM_PIN_H], [p.x + 10, p.y]];
    const near = map.queryRenderedFeatures(box, { layers: ['vm-markers-pin'] });
    const groups = [...new Set(near.map((f) => f.properties.g))];
    if (groups.length > 1 && !(state.spider && state.spider.groups.includes(g))) {
        vmSpiderfy(el, [first.lng, first.lat], groups, viaKeyboard);
        return;
    }
    vmOpenGroupPopup(el, g, [first.lng, first.lat], { focus: viaKeyboard, trigger });
}

/** Popup for a group of markers (one marker or a stack at one address) */
function vmOpenGroupPopup(el, g, lngLat, { focus = false, trigger = null, offset = VM_PIN_H } = {}) {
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
                return '<li><h3 class="vm-popup-title">' + vmEscapeHtml(name) + '</h3>' + (m.popup ? '<div>' + body + '</div>' : body) + '</li>';
            }).join('')
            + '</ol>';
    }
    const half = Math.round(offset / 2);
    const popupOffset = {
        center: [0, -half], top: [0, 0], 'top-left': [0, 0], 'top-right': [0, 0],
        bottom: [0, -offset], 'bottom-left': [0, -offset], 'bottom-right': [0, -offset], left: [12, -half], right: [-12, -half],
    };
    const popup = new maplibregl.Popup({ focusAfterOpen: false, offset: popupOffset, maxWidth: '320px', className: 'vm-marker-popup' })
        .setLngLat(lngLat)
        .setDOMContent(wrap)
        .addTo(map);
    const popupEl = popup.getElement();
    popupEl.setAttribute('role', 'dialog');
    popupEl.setAttribute('aria-label', label);
    const closeBtn = popupEl.querySelector('.maplibregl-popup-close-button');
    if (closeBtn) closeBtn.setAttribute('aria-label', t.popup_close);
    const restore = trigger || (document.activeElement && el.contains(document.activeElement) ? document.activeElement : null);
    state.popup = popup;
    state.popupGroup = g;
    vmMarkListActive(el, members.map((m) => m.index));
    popup.on('close', () => {
        if (state.popup === popup || state.popup === null) { state.popup = null; state.popupGroup = null; vmMarkListActive(el, []); }
        const mode = vmGetPopupFocusMode(el, 'restore');
        if (mode !== 'none' && restore && restore.isConnected && popup._vmRestoreFocus !== false) restore.focus({ preventScroll: true });
    });
    if (focus) requestAnimationFrame(() => (closeBtn || popupEl).focus({ preventScroll: true }));
    el.dispatchEvent(new CustomEvent('vectormap:markeropen', {
        bubbles: true,
        detail: { marker: members.length === 1 ? Object.assign({}, members[0]) : null, markers: members.map((m) => Object.assign({}, m)) },
    }));
    return popup;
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

/** Fan out markers around a centre: leader lines (layer), focusable pins (DOM) */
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
    groups.forEach((g, i) => {
        const pos = map.unproject([origin.x + offsets[i].x, origin.y + offsets[i].y]);
        legs.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [center, [pos.lng, pos.lat]] } });
        const members = state.groups[g].map((idx) => state.items[idx]);
        const first = members[0];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vm-spider-pin';
        const name = members.length > 1 ? vmT('stack_label', { count: members.length }) : vmMarkerName(first, vmT('marker_fallback', { n: first.index + 1 }));
        btn.setAttribute('aria-label', name);
        if (first.html || first.icon) {
            btn.classList.add('vm-spider-pin--custom');
            const custom = vmCreateMarkerEl(first);
            if (custom) btn.appendChild(custom);
        } else {
            btn.innerHTML = '<svg class="vm-spider-pin-shape" viewBox="0 0 26 36" width="26" height="36" aria-hidden="true" focusable="false">'
                + '<path d="M13 35C10 27 2 22 2 13a11 11 0 0 1 22 0c0 9-8 14-11 22z"/></svg>'
                + (members.length > 1
                    ? '<span class="vm-spider-pin-count" aria-hidden="true">' + members.length + '</span>'
                    : '<span class="vm-spider-pin-dot" aria-hidden="true"></span>');
            if (members.length === 1 && first.color) btn.style.setProperty('--vm-pin-color', first.color);
        }
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const popup = vmOpenGroupPopup(el, g, [pos.lng, pos.lat], { focus: e.detail === 0, trigger: btn, offset: first.html || first.icon ? 30 : 34 });
            popup._vmFromSpider = true;
        });
        const marker = new maplibregl.Marker({ element: btn, anchor: first.html || first.icon ? (first.anchor || 'bottom') : 'bottom' })
            .setLngLat(pos)
            .addTo(map);
        markers.push(marker);
        container.appendChild(btn);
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
    // MapLibre markers are positioned children of the canvas container – move them into the labelled group
    host.appendChild(container);
    markers.forEach((m) => container.appendChild(m.getElement()));
    state.spider = { groups, markers, container, trigger: document.activeElement && el.contains(document.activeElement) ? document.activeElement : null };
    if (viaKeyboard && markers[0]) requestAnimationFrame(() => markers[0].getElement().focus({ preventScroll: true }));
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
    if (restoreFocus && trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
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
            btn.className = 'vm-marker-proxy';
        }
        btn.addEventListener('click', (e) => { e.stopPropagation(); vmActivateGroup(el, p.g, e.detail === 0, btn); });
    }
    return new maplibregl.Marker({ element: btn, anchor }).setLngLat([item.lng, item.lat]).addTo(map);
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
        el.after(wrap);
        el._vmMarkerList = wrap;
        wrap.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-vm-index]');
            if (btn) vmShowMarker(el, parseInt(btn.dataset.vmIndex, 10), { focus: true, trigger: btn });
        });
    }
    vmApplySchemeClass(wrap, !!el._vmDark);
    wrap.querySelector('.vm-marker-list-heading').textContent = vmT('marker_list') + ' (' + vmT('marker_list_count', { count: state.items.length }) + ')';
    const ol = wrap.querySelector('.vm-marker-list-items');
    const fallback = (m) => vmT('marker_fallback', { n: m.index + 1 });
    ol.innerHTML = state.items.map((m) => '<li><button type="button" class="vm-marker-list-item" data-vm-index="' + m.index + '">'
        + '<span class="vm-marker-list-title">' + vmEscapeHtml(vmMarkerName(m, fallback(m))) + '</span>'
        + (m.address && m.title ? '<span class="vm-marker-list-address">' + vmEscapeHtml(m.address) + '</span>' : '')
        + '</button></li>').join('');
}

function vmMarkListActive(el, indices) {
    const wrap = el._vmMarkerList;
    if (!wrap) return;
    wrap.querySelectorAll('[aria-current]').forEach((b) => b.removeAttribute('aria-current'));
    indices.forEach((i) => wrap.querySelector('button[data-vm-index="' + i + '"]')?.setAttribute('aria-current', 'true'));
}

/** Bring one marker into view (unclustered) and open its popup */
function vmShowMarker(el, index, { focus = false, trigger = null } = {}) {
    const map = el._vmMap;
    const state = el._vmMarkers;
    if (!map || !state || !state.items[index]) return Promise.resolve(false);
    const g = state.groups.findIndex((grp) => grp.includes(index));
    const m = state.items[index];
    vmCollapseSpider(el, false);
    vmCloseMarkerPopup(el, false);
    const minZoom = state.cluster ? state.clusterMaxZoom + 1 : 14;
    const zoom = Math.min(map.getMaxZoom(), Math.max(map.getZoom(), minZoom));
    return new Promise((resolve) => {
        const open = () => {
            // still hidden by a nearby marker (< 5 m)? → fan out, otherwise the popup
            const near = [];
            state.groups.forEach((grp, gi) => {
                if (gi !== g && vmDistanceMeters(state.items[grp[0]], m) <= VM_SPIDER_METERS) near.push(gi);
            });
            if (near.length) {
                vmSpiderfy(el, [m.lng, m.lat], [g, ...near], focus);
                if (state.spider) state.spider.trigger = trigger;
            } else {
                vmOpenGroupPopup(el, g, [m.lng, m.lat], { focus, trigger });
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
                // ein Standort-Marker je Karte – bei erneutem Klick nur verschieben
                if (el._vmUserMarker) {
                    el._vmUserMarker.setLngLat([longitude, latitude]);
                } else {
                    const userMarker = new maplibregl.Marker({ color: '#2b7095' })
                        .setLngLat([longitude, latitude])
                        .setPopup(new maplibregl.Popup({ focusAfterOpen: false }).setText(vmT('your_location')))
                        .addTo(map);
                    vmBindPopupA11y(userMarker, userMarker.getPopup(), el);
                    el._vmUserMarker = userMarker;
                }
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

/* ---------- GeoJSON-Support ---------- */

/**
 * Lädt und rendert externes oder inline GeoJSON auf der Karte.
 * Relative URLs werden direkt gefetcht, absolute URLs laufen über den REDAXO-Proxy.
 * @param {HTMLElement} el
 * @param {maplibregl.Map} map
 */
let vmGeoJsonCounter = 0;

async function vmLoadGeoJson(el, map) {
    const geojsonAttr = el.getAttribute('geojson');
    if (!geojsonAttr) return;
    // schon geladen (z. B. zurück vom Satellitenbild): nicht neu abrufen
    if (el._vmGeoJsonData) {
        vmRenderGeoJson(el, map, el._vmGeoJsonData);
        return;
    }

    let data;
    const trimmed = geojsonAttr.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        // Inline-JSON
        try { data = JSON.parse(trimmed); } catch (err) {
            console.warn('[maps] geojson: invalid JSON', err); return;
        }
    } else {
        // URL: relativ → direkt, absolut → via Proxy
        const url = trimmed.startsWith('http') ? vmProxyUrl(trimmed) : trimmed;
        try {
            const res = await fetch(url);
            if (!res.ok) throw new Error('HTTP ' + res.status);
            data = await res.json();
        } catch (err) {
            console.warn('[maps] geojson: URL could not be loaded', err); return;
        }
    }

    el._vmGeoJsonData = data;
    vmRenderGeoJson(el, map, data);
}

/**
 * Popup of a GeoJSON feature: the property named by geojson-popup (HTML of the editor), otherwise all properties as
 * a table (escaped – the data may come from elsewhere).
 */
function vmGeoJsonPopupHtml(props, popupProp, skipMarkerProps) {
    if (popupProp && props[popupProp] !== undefined) return String(props[popupProp]);
    const rows = Object.entries(props)
        .filter(([k, v]) => v !== null && v !== '' && typeof v !== 'object' && !(skipMarkerProps && k.startsWith('marker-')))
        .map(([k, v]) => '<tr><th scope="row">' + vmEscapeHtml(k) + '</th><td>' + vmEscapeHtml(String(v)) + '</td></tr>');
    return rows.length ? '<table class="vm-popup-table">' + rows.join('') + '</table>' : '';
}

/**
 * Rendert GeoJSON-Daten als Map-Layer (Flächen, Linien, Punkte).
 * @param {HTMLElement} el
 * @param {maplibregl.Map} map
 * @param {object} data - GeoJSON Feature oder FeatureCollection
 */
function vmRenderGeoJson(el, map, data) {
    const color     = el.getAttribute('geojson-color')   || '#2b7095';
    const opacity   = parseFloat(el.getAttribute('geojson-opacity') || '0.3');
    const popupProp = el.getAttribute('geojson-popup') || '';

    // Auf FeatureCollection normalisieren
    if (data.type === 'Feature')  data = { type: 'FeatureCollection', features: [data] };
    if (!data.features)           data = { type: 'FeatureCollection', features: [] };

    // feste ID je Element: nach einem Stilwechsel (Satellit ↔ Vektor) werden nur Quelle und Ebenen neu angelegt –
    // Marker (überleben setStyle), Klick-Handler und das Einpassen nicht noch einmal
    const firstRender = !el._vmGeoJsonId;
    const id = el._vmGeoJsonId || (el._vmGeoJsonId = 'vm-geojson-' + (++vmGeoJsonCounter));
    if (map.getSource(id)) return;
    map.addSource(id, { type: 'geojson', data });

    // Filter als Ausdrücke (['geometry-type'], Multi-Varianten eingeschlossen) – die alte $type-Syntax gemischt mit
    // Ausdrücken ist ungültig (MapLibre verwirft den Filter, ab v6 ein Fehler)
    // fill- und circle-Layer brauchen keinen Filter (MapLibre ignoriert inkompatible Geometrien)

    // Flächen (Polygon / MultiPolygon) — Feature-Properties (fill, fill_opacity)
    // überschreiben die globalen Attribut-Werte (z. B. aus dem Regionen-Builder)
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

    // Linien (LineString / MultiLineString)
    map.addLayer({
        id: id + '-line', type: 'line', source: id,
        filter: ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
        paint: { 'line-color': color, 'line-width': 3, 'line-opacity': Math.min(opacity * 3, 1) },
        layout: { 'line-join': 'round', 'line-cap': 'round' },
    });

    // Punkte (Point / MultiPoint) → echte maplibregl.Marker-Pins (Simplestyle-kompatibel)
    // Unterstützte GeoJSON-Properties: marker-color, marker-symbol
    const isLabelFeature = (feature) => {
        const props = feature && feature.properties ? feature.properties : {};
        return props.vm_label === true || props.vm_label === 1 || props.vm_label === '1';
    };

    const pointFeatures = data.features.filter(
        f => f.geometry && (f.geometry.type === 'Point' || f.geometry.type === 'MultiPoint') && !isLabelFeature(f)
    );
    if (firstRender) pointFeatures.forEach(f => {
        const props     = f.properties || {};
        const mColor    = props['marker-color'] || color;
        const mSymbol   = props['marker-symbol'] || '';
        const coords    = f.geometry.type === 'Point'
            ? [f.geometry.coordinates]
            : f.geometry.coordinates;

        const buildPopup = () => vmGeoJsonPopupHtml(props, popupProp, true);

        coords.forEach(coord => {
            let markerEl = null;
            if (mSymbol) {
                markerEl = document.createElement('div');
                markerEl.className = 'vm-custom-marker vm-geojson-pin';
                markerEl.style.setProperty('--vm-pin-color', mColor);
                markerEl.textContent = mSymbol;
            }
            const markerOpts = markerEl ? { element: markerEl } : { color: mColor };
            const m = new maplibregl.Marker(markerOpts).setLngLat([coord[0], coord[1]]);
            const popupHtml = buildPopup();
            if (popupHtml) {
                const popup = new maplibregl.Popup({ focusAfterOpen: false, offset: 25 }).setHTML(popupHtml);
                m.setPopup(popup);
                vmBindPopupA11y(m, popup, el);
            }
            m.addTo(map);
        });
    });

    map.addLayer({
        id: id + '-labels-bg',
        type: 'circle',
        source: id,
        filter: ['all', ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false], ['any', ['==', ['get', 'vm_label'], true], ['==', ['get', 'vm_label'], 1], ['==', ['get', 'vm_label'], '1']], ['==', ['get', 'label_kind'], 'region']],
        paint: {
            'circle-radius': 16,
            'circle-color': ['coalesce', ['get', 'label_bg'], '#111827'],
            'circle-opacity': 0.92,
        },
    });

    map.addLayer({
        id: id + '-labels',
        type: 'symbol',
        source: id,
        filter: ['all', ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false], ['any', ['==', ['get', 'vm_label'], true], ['==', ['get', 'vm_label'], 1], ['==', ['get', 'vm_label'], '1']]],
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

    // Auto-Bounds: Karte auf alle GeoJSON-Features ausrichten (wenn kein fit-bounds="false")
    if (firstRender && el.getAttribute('fit-bounds') !== 'false') {
        try {
            const coords = [];
            data.features.forEach(f => {
                const g = f.geometry;
                if (!g) return;
                const flat = (arr) => {
                    if (typeof arr[0] === 'number') { coords.push(arr); return; }
                    arr.forEach(flat);
                };
                if (g.type === 'Point') coords.push(g.coordinates);
                else if (g.coordinates) flat(g.coordinates);
            });
            if (coords.length > 0) {
                const first = [coords[0][0], coords[0][1]];
                const bounds = coords.reduce(
                    (b, c) => b.extend([c[0], c[1]]),
                    new maplibregl.LngLatBounds(first, first)
                );
                // Nur wenn kein markers-Attribut sitzt (sonst vmFitMarkerBounds kümmert sich)
                if (!el.getAttribute('markers')) {
                    vmFitBounds(map, bounds, { padding: 50, maxZoom: 16, duration: 500 });
                }
            }
        } catch (_) { /* Bounds-Fehler ignorieren */ }
    }

    // Klick-Popups für Linien + Flächen (Punkte nutzen Marker-Popup)
    const clickLayers = [id + '-line', id + '-fill'];
    if (firstRender) clickLayers.forEach(layer => {
        map.on('click', layer, (e) => {
            const props = e.features[0].properties || {};
            const content = vmGeoJsonPopupHtml(props, popupProp, false);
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
        container.className = 'maplibregl-ctrl maplibregl-ctrl-group';

        const btn = document.createElement('button');
        btn.className = 'maplibregl-ctrl-icon vm-fs-btn';
        btn.type = 'button';
        btn.title = vmT('fullscreen');
        btn.setAttribute('aria-label', vmT('fullscreen'));
        btn.setAttribute('aria-pressed', 'false');
        btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true" focusable="false"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';

        btn.addEventListener('click', () => this.toggleFullscreen());
        container.appendChild(btn);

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
        // Karte an die neue Größe anpassen
        requestAnimationFrame(() => { try { this.map.resize(); } catch (_) { /* Karte entfernt */ } });
    }

    onRemove() {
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
    if (el._vmMap) { try { el._vmMap.remove(); } catch (_) { /* schon weg */ } }
    if (el._vmResizeObs) { el._vmResizeObs.disconnect(); el._vmResizeObs = null; }
    if (el._vmObserver) { el._vmObserver.disconnect(); el._vmObserver = null; }
    if (el._vmAbort) { el._vmAbort.abort(); el._vmAbort = null; }
    if (el._vmMarkerList) { el._vmMarkerList.remove(); el._vmMarkerList = null; }
    VM_SCHEME_ELEMENTS.delete(el);
    if (el.classList.contains('vm-fs-pseudo')) {
        el.classList.remove('vm-fs-pseudo');
        document.documentElement.classList.remove('vm-fs-lock');
    }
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
