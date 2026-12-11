/*
 * maps – profile builder of the backend page "Profile" (maps/profiles).
 * Reads the form (inputs with data-attr / data-kind, written by pages/profiles.php from Klxm\Maps\Profile\ProfileForm)
 * and updates ONE <vectormap> in place:
 *   attributes the component observes (map-style, theme, theme-colors, dark-mode, markers, cluster, marker-list,
 *   info-*, *-position …)  → set on the element, the component follows
 *   lat/lng, zoom, pitch, bearing  → map.easeTo()
 *   height                          → element height + map.resize()
 *   everything else                 → the same element is rebuilt (controls and panels exist only while building)
 * CSP-safe: no inline code, no style attributes in markup (el.style from JS is allowed).
 */
(function () {
    'use strict';

    const DEBOUNCE_MS = 300;
    const DEFAULTS = { lat: 51.4332, lng: 6.7625, zoom: 12 };
    // kept in sync with vmObserveDynamicAttributes() of the component
    const LIVE = new Set([
        'controls-position', 'controls-cluster', 'fullscreen-position', 'buttons-position', 'locate-position',
        'satellite-position', 'buttons-offset', 'buttons-gap', 'controls-style', 'route-panel-position',
        'route-panel-offset', 'route-panel-style', 'info-html', 'info-position', 'info-offset', 'info-class',
        'info-visible', 'info-closable', 'dark-mode', 'theme-colors', 'theme-colors-dark', 'theme', 'map-style',
        'markers', 'cluster', 'marker-list',
    ]);
    const CAMERA = new Set(['lat', 'lng', 'zoom', 'pitch', 'bearing']);
    // attributes of the preview element that are not part of the profile
    const KEEP = new Set(['class', 'data-maps-pb-preview', 'aria-labelledby']);

    /** 60 places around the centre (sample markers for clustering and the marker list) */
    function sampleMarkers(lat, lng) {
        const out = [];
        for (let i = 0; i < 60; i++) {
            const a = i * 2.399963; // golden angle: evenly spread, the same every time
            const r = 0.004 + 0.045 * Math.sqrt(i / 60);
            out.push({ lat: +(lat + r * Math.sin(a) * 0.65).toFixed(5), lng: +(lng + r * Math.cos(a)).toFixed(5), title: '#' + (i + 1) });
        }
        return out;
    }

    function value(v) {
        return typeof v === 'object' ? JSON.stringify(v) : String(v);
    }

    function start(form) {
        if (form._mapsPb) return;
        form._mapsPb = true;
        const preview = form.querySelector('[data-maps-pb-preview]');
        const output = form.querySelector('[data-maps-pb-output]');
        const sample = form.querySelector('[data-sample-markers]');
        const extra = form.querySelector('[data-kind="extra"]');
        if (!preview) return;
        const VM = window.VectorMaps || {};

        function invalid(el, on) {
            if (on) el.setAttribute('aria-invalid', 'true');
            else el.removeAttribute('aria-invalid');
        }

        /** The profile's attributes as the form describes them (same rules as ProfileForm::parse()) */
        function collect() {
            const attrs = {};
            if (extra && extra.value.trim() !== '') {
                try {
                    const o = JSON.parse(extra.value);
                    const ok = o && typeof o === 'object' && !Array.isArray(o);
                    if (ok) Object.assign(attrs, o);
                    invalid(extra, !ok);
                } catch (e) {
                    invalid(extra, true);
                }
            } else if (extra) {
                invalid(extra, false);
            }
            form.querySelectorAll('[data-attr]').forEach((el) => {
                const name = el.dataset.attr;
                const kind = el.dataset.kind;
                if (kind === 'flag' || kind === 'value') {
                    if (el.checked) attrs[name] = kind === 'flag' ? true : el.dataset.value;
                    return;
                }
                const v = el.value.trim();
                if (v === '') return;
                if (kind === 'center') {
                    const m = v.match(/^\s*(-?\d{1,3}(?:\.\d+)?)\s*(?:[,;]\s*|\s+)(-?\d{1,3}(?:\.\d+)?)\s*$/);
                    if (m) { attrs.lat = +m[1]; attrs.lng = +m[2]; }
                    invalid(el, !m);
                } else if (kind === 'number') {
                    const n = parseFloat(v);
                    if (!Number.isNaN(n)) attrs[name] = n;
                } else if (kind === 'json') {
                    try {
                        attrs[name] = JSON.parse(v);
                        invalid(el, false);
                    } catch (e) {
                        invalid(el, true);
                    }
                } else if (name === 'cluster' && (v === 'on' || v === 'true')) {
                    attrs[name] = true;
                } else {
                    attrs[name] = v;
                }
            });
            Object.keys(attrs).forEach((k) => { if (attrs[k] === false || attrs[k] === null) delete attrs[k]; });
            return attrs;
        }

        /** What the preview shows: the profile plus a place and (optionally) sample markers */
        function shown(attrs) {
            const out = Object.assign({}, DEFAULTS, attrs);
            if (sample && sample.checked && !('markers' in attrs)) out.markers = sampleMarkers(+out.lat, +out.lng);
            return out;
        }

        function html(attrs) {
            const parts = Object.entries(attrs).map(([k, v]) => (v === true ? k : k + '="' + value(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"'));
            return '<vectormap' + (parts.length ? '\n    ' + parts.join('\n    ') : '') + '>\n</vectormap>';
        }

        function setAll(el, attrs) {
            Array.from(el.attributes).forEach((a) => {
                if (!KEEP.has(a.name) && !(a.name in attrs) && a.name !== 'role' && a.name !== 'style') el.removeAttribute(a.name);
            });
            Object.entries(attrs).forEach(([k, v]) => {
                const s = v === true ? '' : value(v);
                if (el.getAttribute(k) !== s) el.setAttribute(k, s);
            });
        }

        function rebuild(attrs) {
            if (VM.vmDestroyMap) VM.vmDestroyMap(preview);
            Array.from(preview.attributes).forEach((a) => { if (!KEEP.has(a.name)) preview.removeAttribute(a.name); });
            preview.replaceChildren();
            // forget the state of the old build (_vmInitialized, _vmMapBuilt, _vmMap …), so the element builds anew
            Object.keys(preview).forEach((k) => { if (k.startsWith('_vm')) delete preview[k]; });
            setAll(preview, attrs);
            if (VM.initVectorMap) VM.initVectorMap(preview);
        }

        let last = null;

        function update(force) {
            const attrs = collect();
            if (output) output.textContent = html(attrs);
            const next = shown(attrs);
            const prev = last;
            last = next;
            const map = preview._vmMap;
            if (force || !prev || !map) {
                rebuild(next);
                return;
            }
            const keys = new Set(Object.keys(prev).concat(Object.keys(next)));
            const changed = Array.from(keys).filter((k) => value(prev[k]) !== value(next[k]));
            if (!changed.length) return;
            if (!changed.every((k) => LIVE.has(k) || CAMERA.has(k) || k === 'height')) {
                rebuild(next);
                return;
            }
            setAll(preview, next);
            if (changed.includes('height')) {
                const h = String(next.height || '400');
                preview.style.height = /^\d+$/.test(h) ? h + 'px' : h;
                preview.style.setProperty('--vm-map-h', preview.style.height);
                map.resize();
            }
            if (changed.some((k) => CAMERA.has(k))) {
                const camera = { center: [+next.lng, +next.lat], duration: 400 };
                if ('zoom' in next) camera.zoom = +next.zoom;
                camera.pitch = 'pitch' in next ? +next.pitch : 0;
                camera.bearing = 'bearing' in next ? +next.bearing : 0;
                map.easeTo(camera);
            }
        }

        let timer = null;
        const schedule = () => {
            clearTimeout(timer);
            timer = setTimeout(() => update(false), DEBOUNCE_MS);
        };
        form.addEventListener('input', schedule);
        form.addEventListener('change', schedule);
        // the picker writes the value without an input event in some browsers
        form.addEventListener('vectormap:pick', schedule);
        update(true);
    }

    function go() {
        const forms = document.querySelectorAll('[data-maps-profile-builder]');
        if (!forms.length) return;
        const ready = (window.VectorMaps && window.VectorMaps.ready) || Promise.resolve();
        ready.then(() => forms.forEach(start), () => forms.forEach(start));
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', go);
    } else {
        go();
    }
    document.addEventListener('rex:ready', go);
})();
