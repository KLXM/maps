/*
 * maps – playground of the backend page "Spielwiese" (maps/demo).
 * Reads the controls (core form markup, data-pg="…"), rebuilds the <vectormap> on every change and writes the code
 * for HTML and the PHP builder. Copy buttons are <clipboard-copy> elements of the core. CSP-safe: no inline code.
 */
(function () {
    'use strict';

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
            attrs.height = value('height') || '480';
            if (checked('3d')) attrs['3d'] = true;
            if (checked('fullscreen')) attrs.fullscreen = true;
            if (checked('locate')) attrs.locate = true;
            if (checked('show-satellite')) attrs['show-satellite'] = true;
            if (checked('markers')) {
                attrs.markers = MARKERS;
                if (checked('cluster')) attrs.cluster = true;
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

        /** Code of the fluent builder (Klxm\Maps\MapBuilder) */
        function phpCode(attrs) {
            const calls = [];
            if ('lat' in attrs) calls.push('center(' + attrs.lat + ', ' + attrs.lng + ')');
            if ('zoom' in attrs) calls.push('zoom(' + attrs.zoom + ')');
            if (attrs['map-style']) calls.push('style(' + phpString(attrs['map-style']) + ')');
            if (attrs.theme) calls.push('theme(' + phpString(attrs.theme) + ')');
            if (attrs.height) calls.push('height(' + (/^\d+$/.test(attrs.height) ? attrs.height : phpString(attrs.height)) + ')');
            if (attrs['3d']) calls.push('buildings3d()');
            if (attrs.fullscreen) calls.push('fullscreen()');
            if (attrs.locate) calls.push('locate()');
            if (attrs['show-satellite']) calls.push('satellite()');
            (attrs.markers || []).forEach((m) => {
                calls.push('marker(' + m.lat + ', ' + m.lng + ', ' + phpString(m.popup) + (m.color ? ', ' + phpString(m.color) : '') + ')');
            });
            if (attrs.cluster) calls.push('cluster()');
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

        let timer = null;
        let lastKey = '';

        function update() {
            const attrs = attributes();
            if (codeHtml) codeHtml.textContent = htmlCode(attrs);
            if (codePhp) codePhp.textContent = phpCode(attrs);

            const key = JSON.stringify(attrs);
            if (key === lastKey) return;
            lastKey = key;

            // new element: the module builds it (MutationObserver / initVectorMap), the old one cleans up on removal
            const old = stage.querySelector('vectormap, vector-map');
            const el = document.createElement('vectormap');
            Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v === true ? '' : attrValue(v)));
            if (old) {
                if (window.VectorMaps && typeof window.VectorMaps.vmDestroyMap === 'function') window.VectorMaps.vmDestroyMap(old);
                old.remove();
            }
            stage.appendChild(el);
            if (window.VectorMaps && typeof window.VectorMaps.initVectorMap === 'function') window.VectorMaps.initVectorMap(el);
        }

        const schedule = () => { clearTimeout(timer); timer = setTimeout(update, 250); };
        form.addEventListener('input', schedule);
        form.addEventListener('change', schedule);
        form.addEventListener('submit', (e) => { e.preventDefault(); update(); });

        // first run: only the code (the server rendered the same map), then follow the controls
        lastKey = JSON.stringify(attributes());
        if (codeHtml) codeHtml.textContent = htmlCode(attributes());
        if (codePhp) codePhp.textContent = phpCode(attributes());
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
