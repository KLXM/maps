/*
 * maps – playground of the backend page "Spielwiese" (maps/demo).
 * Reads the controls (core form markup, data-pg="…"), updates ONE <vectormap> in place and writes the code for HTML
 * and the PHP builder. Copy buttons are <clipboard-copy> elements of the core. CSP-safe: no inline code, no style
 * attributes in markup (el.style from JS is allowed).
 *
 * In place (same element, same MapLibre instance, same WebGL context):
 *   map-style, theme, theme-colors, dark-mode, markers, cluster, marker-list
 *                       → attributes; the component observes them (setStyle keeping own layers, theme without flash,
 *                         marker refresh)
 *   lat/lng, zoom       → map.easeTo()
 *   height              → element height + map.resize()
 *   3d                  → fill-extrusion layer vm-el-3d added/removed here (again after every style change) + pitch
 *
 * Rebuild (REBUILD_KEYS): the component adds these controls and panels only while building the map and has no public
 * API to add or remove them; MapLibre's stock controls would look and behave differently from what the generated
 * code produces. The new element is built on top of the old one (same size, absolutely positioned) and the old one is
 * removed once the new one reports vectormap:ready – no blank frame, no layout shift; for a moment there are two
 * WebGL contexts, never more.
 */
(function () {
    'use strict';

    const REBUILD_KEYS = ['fullscreen', 'locate', 'show-satellite', 'route-panel', 'route-to', 'route-to-locked', 'map-apps'];
    const DEBOUNCE_MS = 150;
    const LAYER_3D = 'vm-el-3d';
    const PITCH_3D = 50;

    const MARKERS = [
        { lat: 51.4296, lng: 6.7756, popup: '<strong>Duisburg Hbf</strong>' },
        { lat: 51.4344, lng: 6.7623, popup: 'Lehmbruck Museum', color: '#e74c3c' },
        { lat: 51.4378, lng: 6.7469, popup: 'Innenhafen', color: '#2f855a' },
    ];

    function start() {
        const root = document.querySelector('[data-pg-root]');
        if (!root || root.dataset.pgReady) return;
        root.dataset.pgReady = '1';

        const form = root.querySelector('[data-pg-form]');
        const stage = root.querySelector('[data-pg-stage]');
        const codeHtml = document.getElementById('maps-pg-code-html');
        const codePhp = document.getElementById('maps-pg-code-php');
        if (!form || !stage) return;

        const control = (key) => form.querySelector('[data-pg="' + key + '"]');
        const checked = (key) => { const el = control(key); return !!(el && el.checked); };
        const value = (key) => { const el = control(key); return el ? String(el.value || '').trim() : ''; };

        // colour inputs only count while "own colours" is on
        const syncColorInputs = () => {
            const on = checked('colors');
            ['color-land', 'color-water', 'color-accent'].forEach((k) => { const el = control(k); if (el) el.disabled = !on; });
        };

        /** Current state of the controls as attributes of <vectormap> (insertion order = order in the code) */
        function attributes() {
            const attrs = {};
            const center = parseCenter(value('center'));
            if (center) { attrs.lat = center.lat; attrs.lng = center.lng; }
            const zoom = parseFloat(value('zoom'));
            if (Number.isFinite(zoom)) attrs.zoom = Math.max(0, Math.min(22, zoom));
            const style = value('style');
            if (style && style !== 'liberty') attrs['map-style'] = style;
            const theme = value('theme');
            if (theme) attrs.theme = theme;
            if (checked('colors')) {
                const colors = {};
                [['land', 'color-land'], ['water', 'color-water'], ['accent', 'color-accent']].forEach(([key, ctl]) => {
                    const v = value(ctl);
                    if (/^#[0-9a-f]{6}$/i.test(v)) colors[key] = v.toLowerCase();
                });
                if (Object.keys(colors).length) attrs['theme-colors'] = colors;
            }
            const dark = value('dark-mode');
            if (dark === 'on' || dark === 'off') attrs['dark-mode'] = dark;
            attrs.height = value('height') || '480';
            if (checked('3d')) { attrs['3d'] = true; attrs.pitch = PITCH_3D; }
            if (checked('fullscreen')) attrs.fullscreen = true;
            if (checked('locate')) attrs.locate = true;
            if (checked('show-satellite')) attrs['show-satellite'] = true;
            if (checked('markers')) {
                attrs.markers = MARKERS;
                if (checked('cluster')) attrs.cluster = true;
                if (checked('marker-list')) attrs['marker-list'] = true;
            }
            const routeTo = value('route-to');
            if (checked('route-panel')) {
                attrs['route-panel'] = true;
                if (routeTo) attrs['route-to'] = routeTo;
                if (checked('route-to-locked')) attrs['route-to-locked'] = true;
            }
            if (checked('map-apps')) attrs['map-apps'] = true;
            return attrs;
        }

        function parseCenter(text) {
            const parts = String(text || '').split(/[,;]/);
            if (parts.length !== 2) return null;
            const lat = parseFloat(parts[0]);
            const lng = parseFloat(parts[1]);
            if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
            return { lat: round(lat), lng: round(lng) };
        }

        function round(n) {
            return Math.round(n * 1e6) / 1e6;
        }

        function attrValue(v) {
            return typeof v === 'object' ? JSON.stringify(v) : String(v);
        }

        /** Readable HTML: one attribute per line, JSON in single quotes */
        function htmlCode(attrs) {
            const lines = Object.entries(attrs).map(([k, v]) => {
                if (v === true) return k;
                const text = attrValue(v);
                if (typeof v === 'object' && text.indexOf("'") === -1) return k + "='" + text + "'";
                return k + '="' + text.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"';
            });
            return '<vectormap\n    ' + lines.join('\n    ') + '>\n</vectormap>';
        }

        function phpString(s) {
            return "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
        }

        function phpArray(obj) {
            return '[' + Object.entries(obj).map(([k, v]) => phpString(k) + ' => ' + phpString(v)).join(', ') + ']';
        }

        /** Code of the fluent builder (Klxm\Maps\MapBuilder) */
        function phpCode(attrs) {
            const calls = [];
            if ('lat' in attrs) calls.push('center(' + attrs.lat + ', ' + attrs.lng + ')');
            if ('zoom' in attrs) calls.push('zoom(' + attrs.zoom + ')');
            if (attrs['map-style']) calls.push('style(' + phpString(attrs['map-style']) + ')');
            if (attrs.theme) calls.push('theme(' + phpString(attrs.theme) + ')');
            if (attrs['theme-colors']) calls.push('themeColors(' + phpArray(attrs['theme-colors']) + ')');
            if (attrs['dark-mode']) calls.push("attr('dark-mode', " + phpString(attrs['dark-mode']) + ')');
            if (attrs.height) calls.push('height(' + (/^\d+$/.test(attrs.height) ? attrs.height : phpString(attrs.height)) + ')');
            if (attrs['3d']) calls.push('buildings3d()');
            if (attrs.pitch) calls.push('pitch(' + attrs.pitch + ')');
            if (attrs.fullscreen) calls.push('fullscreen()');
            if (attrs.locate) calls.push('locate()');
            if (attrs['show-satellite']) calls.push('satellite()');
            (attrs.markers || []).forEach((m) => {
                calls.push('marker(' + m.lat + ', ' + m.lng + ', ' + phpString(m.popup) + (m.color ? ', ' + phpString(m.color) : '') + ')');
            });
            if (attrs.cluster) calls.push('cluster()');
            if (attrs['marker-list']) calls.push('markerList()');
            if (attrs['route-panel']) {
                const args = [];
                if (attrs['route-to']) args.push('to: ' + phpString(attrs['route-to']));
                args.push('panel: true');
                if (attrs['route-to-locked']) args.push('toLocked: true');
                calls.push('route(' + args.join(', ') + ')');
            }
            if (attrs['map-apps']) calls.push('mapApps()');
            return 'echo \\Klxm\\Maps\\Maps::map()\n    ->' + calls.concat(['render();']).join('\n    ->');
        }

        const current = () => stage.querySelector('vectormap:not(.maps-pg-next), vector-map:not(.maps-pg-next)');
        const mapOf = (el) => (el && (el.map || el._vmMap)) || null;

        function setAttr(el, key, v) {
            if (v === undefined || v === null || v === false) {
                if (el.hasAttribute(key)) el.removeAttribute(key);
                return;
            }
            const text = v === true ? '' : attrValue(v);
            if (el.getAttribute(key) !== text) el.setAttribute(key, text);
        }

        /* ---------- 3D buildings (same layer as the component's 3d attribute) ---------- */

        function add3d(map) {
            // no isStyleLoaded() check: at style.load the tiles are not there yet and it still reports false
            if (!map || !map.style || map.getLayer(LAYER_3D)) return;
            const style = map.getStyle();
            const sources = (style && style.sources) || {};
            const source = Object.keys(sources).find((k) => sources[k].type === 'vector');
            if (!source) return; // raster style (satellite, basemap.de raster): nothing to extrude
            map.addLayer({
                id: LAYER_3D,
                source,
                'source-layer': 'building',
                filter: ['!=', ['get', 'hide_3d'], true],
                type: 'fill-extrusion',
                minzoom: 15,
                paint: {
                    'fill-extrusion-color': '#aaa',
                    'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.05, ['coalesce', ['get', 'render_height'], ['get', 'height'], 0]],
                    'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.05, ['coalesce', ['get', 'render_min_height'], ['get', 'min_height'], 0]],
                    'fill-extrusion-opacity': 0.85,
                },
            });
        }

        function apply3d(el, on) {
            const map = mapOf(el);
            if (!map) return;
            if (!map._pgStyleHook) {
                // a new style drops the layer (its source is not a vm-* source): add it again
                map._pgStyleHook = () => { if (el.hasAttribute('3d')) add3d(map); };
                map.on('style.load', map._pgStyleHook);
            }
            if (on) add3d(map); else if (map.getLayer(LAYER_3D)) map.removeLayer(LAYER_3D);
        }

        /* ---------- in place ---------- */

        const IN_PLACE_ATTRS = ['map-style', 'theme', 'theme-colors', 'dark-mode', 'markers', 'cluster', 'marker-list', 'lat', 'lng', 'zoom', 'pitch', '3d'];

        function applyInPlace(el, attrs, prev) {
            IN_PLACE_ATTRS.forEach((k) => setAttr(el, k, attrs[k]));

            if (attrs.height !== prev.height) {
                setAttr(el, 'height', attrs.height);
                const h = /^\d+$/.test(attrs.height) ? attrs.height + 'px' : attrs.height;
                el.style.height = h;
                el.style.setProperty('--vm-map-h', h);
                stage.dataset.height = attrs.height;
                const map = mapOf(el);
                if (map) map.resize();
            }

            const map = mapOf(el);
            if (!map) return; // not built yet: the component reads the attributes when it builds the map
            const camera = {};
            if ('lat' in attrs && (attrs.lat !== prev.lat || attrs.lng !== prev.lng)) camera.center = [attrs.lng, attrs.lat];
            if ('zoom' in attrs && attrs.zoom !== prev.zoom) camera.zoom = attrs.zoom;
            if (!!attrs['3d'] !== !!prev['3d']) {
                apply3d(el, !!attrs['3d']);
                camera.pitch = attrs['3d'] ? PITCH_3D : 0;
            }
            if (Object.keys(camera).length) map.easeTo(Object.assign({ duration: 400 }, camera));
        }

        /* ---------- rebuild ---------- */

        let pending = null;

        function rebuild(attrs) {
            if (pending) { // a rebuild that has not finished yet is replaced
                if (window.VectorMaps && window.VectorMaps.vmDestroyMap) window.VectorMaps.vmDestroyMap(pending);
                pending.remove();
                pending = null;
            }
            const old = current();
            const el = document.createElement('vectormap');
            Object.entries(attrs).forEach(([k, v]) => setAttr(el, k, v));
            el.setAttribute('aria-label', stage.dataset.label || '');
            el.classList.add('maps-pg-next');
            stage.dataset.height = attrs.height;
            pending = el;

            const swap = () => {
                if (pending !== el) return;
                pending = null;
                // keep the view of the old map (the component would fit the markers again)
                const from = mapOf(old);
                const to = mapOf(el);
                if (from && to) to.jumpTo({ center: from.getCenter(), zoom: from.getZoom(), pitch: from.getPitch(), bearing: from.getBearing() });
                el.classList.remove('maps-pg-next');
                if (old) {
                    if (window.VectorMaps && window.VectorMaps.vmDestroyMap) window.VectorMaps.vmDestroyMap(old);
                    old.remove();
                }
            };
            el.addEventListener('vectormap:ready', swap, { once: true });
            setTimeout(swap, 15000); // never keep two maps for long, even if a tile server hangs

            stage.appendChild(el);
            if (window.VectorMaps && typeof window.VectorMaps.initVectorMap === 'function') window.VectorMaps.initVectorMap(el);
        }

        /* ---------- loop ---------- */

        let timer = null;
        let last = attributes();

        function update() {
            const attrs = attributes();
            if (codeHtml) codeHtml.textContent = htmlCode(attrs);
            if (codePhp) codePhp.textContent = phpCode(attrs);
            if (JSON.stringify(attrs) === JSON.stringify(last)) return;

            const needsRebuild = !current() || REBUILD_KEYS.some((k) => JSON.stringify(attrs[k]) !== JSON.stringify(last[k]));
            if (needsRebuild) rebuild(attrs); else applyInPlace(current(), attrs, last);
            last = attrs;
        }

        const schedule = () => { clearTimeout(timer); timer = setTimeout(update, DEBOUNCE_MS); };
        form.addEventListener('input', schedule);
        form.addEventListener('change', (e) => {
            if (e.target && e.target.matches('[data-pg="colors"]')) syncColorInputs();
            schedule();
        });
        form.addEventListener('submit', (e) => { e.preventDefault(); update(); });

        // first run: only the code (the server rendered the same map), then follow the controls
        syncColorInputs();
        const first = current();
        if (first) stage.dataset.label = first.getAttribute('aria-label') || '';
        stage.dataset.height = last.height;
        if (codeHtml) codeHtml.textContent = htmlCode(last);
        if (codePhp) codePhp.textContent = phpCode(last);
    }

    const ready = (window.VectorMaps && window.VectorMaps.ready) || Promise.resolve();
    const go = () => ready.then(start, start);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', go);
    } else {
        go();
    }
    document.addEventListener('rex:ready', go);
})();
