/*
 * maps – loader (classic script).
 *
 * The component itself is an ES module (vectormaps.module.js, imports MapLibre GL JS 6). This loader fetches it via
 * dynamic import(), so every kind of embedding works: <script src>, <script defer>, type="module", injected later
 * (lazy loaders, PJAX, optimizers rewriting script tags). vectormaps.min.js loads vectormaps.module.min.js (same
 * folder, same ?v= version).
 *
 * Configuration (CSP-safe, no inline script): data attributes on this script tag, written by Klxm\Maps\Maps::assets()
 *   data-maps-proxy      endpoint of the tile/style proxy (path or absolute URL)
 *   data-maps-theme      endpoint serving custom themes
 *   data-maps-geocode    endpoint for address search (optional, falls back to Nominatim through the proxy)
 *   data-maps-profile    endpoint serving map profiles (for <vectormap profile="…"> created by script)
 *   data-maps-bases      JSON: custom theme name → base style
 *   data-maps-i18n       JSON: texts of the picker
 *   data-maps-lang       language of map labels and picker (de, en …)
 *   data-maps-style      default map style of the site, data-maps-theme-default its default theme
 *   data-maps-scroll-protection  "off": maps zoom with the mouse wheel without Ctrl/⌘ (default of the site)
 *   data-maps-pmtiles    endpoint serving the local PMTiles archives, data-maps-pmtiles-v JSON: archive → version
 * Relative paths are resolved against the page address, so the site may live in a subfolder.
 *
 * Ready as soon as window.VectorMaps.ready is fulfilled or the event "vectormaps:ready" was dispatched.
 */
(function () {
    'use strict';

    var api = window.VectorMaps = window.VectorMaps || {};
    if (!api.ready) {
        api.ready = new Promise(function (resolve) { api.__resolveReady = resolve; });
    }

    // own script tag: currentScript (classic) or search for it (as module or injected)
    var script = document.currentScript;
    if (!script || !script.src) {
        script = null;
        var scripts = document.getElementsByTagName('script');
        for (var i = scripts.length - 1; i >= 0; i--) {
            if (/\/vectormaps(\.min)?\.js(\?|$)/.test(scripts[i].src)) { script = scripts[i]; break; }
        }
    }
    if (!script) {
        console.error('[maps] loader: own script tag not found.');
        return;
    }

    // configuration from the data attributes (a later loader tag may add to it, e.g. after Maps::assets())
    var parseJson = function (value) {
        if (!value) return null;
        try { return JSON.parse(value); } catch (e) { return null; }
    };
    var abs = function (value) { return value ? new URL(value, location.href).href : ''; };
    var config = api.config = api.config || {};
    // REDAXO backend: configuration as JS property of the core (rex.maps)
    if (window.rex && window.rex.maps && typeof window.rex.maps === 'object') {
        Object.keys(window.rex.maps).forEach(function (k) { if (!(k in config)) config[k] = window.rex.maps[k]; });
        ['proxy', 'theme', 'geocode', 'profile', 'pmtiles'].forEach(function (k) { if (config[k]) config[k] = abs(config[k]); });
    }
    var d = script.dataset;
    if (d.mapsProxy) config.proxy = abs(d.mapsProxy);
    if (d.mapsTheme) config.theme = abs(d.mapsTheme);
    if (d.mapsGeocode) config.geocode = abs(d.mapsGeocode);
    if (d.mapsProfile) config.profile = abs(d.mapsProfile);
    if (d.mapsPmtiles) config.pmtiles = abs(d.mapsPmtiles);
    var pmtilesV = parseJson(d.mapsPmtilesV);
    if (pmtilesV) config.pmtiles_v = Object.assign({}, config.pmtiles_v || {}, pmtilesV);
    if (d.mapsLang) config.lang = d.mapsLang;
    if (d.mapsStyle) config.style = d.mapsStyle;
    if (d.mapsThemeDefault) config.theme_default = d.mapsThemeDefault;
    if (d.mapsThemesV) config.themes_v = d.mapsThemesV;
    if (d.mapsScrollProtection) config.scroll_protection = d.mapsScrollProtection;
    var bases = parseJson(d.mapsBases);
    if (bases) config.bases = Object.assign({}, config.bases || {}, bases);
    var i18n = parseJson(d.mapsI18n);
    if (i18n) config.i18n = Object.assign({}, config.i18n || {}, i18n);

    if (window.__vectorMapsLoader) return;
    window.__vectorMapsLoader = true;

    var url = new URL(script.src, location.href);
    url.pathname = url.pathname.replace(/vectormaps(\.min)?\.js$/, function (m, min) { return 'vectormaps.module' + (min || '') + '.js'; });

    import(url.href).catch(function (err) {
        console.error('[maps] module could not be loaded (MapLibre 6 needs a browser with ES modules and WebGL2):', err);
    });
})();
