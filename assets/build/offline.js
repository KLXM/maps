/*
 * maps – assistant of the backend page maps/offline: area (bounding box) on a map, size check and download of an
 * extract in steps (endpoint maps_offline). Texts and endpoint come from the data attributes of #maps-offline-assistant;
 * no inline styles (CSP), layout in offline.css.
 */
(function vmOfflineAssistant() {
    'use strict';

    var RUNNING = ['plan', 'fetch', 'write'];

    function init() {
        var form = document.getElementById('maps-offline-assistant');
        if (!form || form.dataset.vmReady) return;
        form.dataset.vmReady = '1';

        var i18n = {};
        try { i18n = JSON.parse(form.dataset.i18n || '{}'); } catch (e) { i18n = {}; }
        var T = function (key, vars) {
            var text = String(i18n[key] || key);
            Object.keys(vars || {}).forEach(function (k) { text = text.split('{' + k + '}').join(String(vars[k])); });
            return text;
        };
        var q = function (sel) { return form.querySelector(sel); };
        var input = function (name) { return q('[data-offline-bbox="' + name + '"]'); };
        var panel = q('[data-offline-panel]');
        var progress = q('[data-offline-progress]');
        var statusText = q('[data-offline-text]');
        var btnStart = q('[data-offline-start]');
        var btnConfirm = q('[data-offline-confirm]');
        var btnCancel = q('[data-offline-cancel]');
        var source = form.querySelector('#maps-offline-source');
        var custom = q('[data-offline-custom]');
        var mapEl = form.querySelector('.maps-offline-map');
        var map = null;
        var polling = false;
        var lang = document.documentElement.lang || 'de';
        var nf = function (v, digits) { return new Intl.NumberFormat(lang, { maximumFractionDigits: digits || 0 }).format(v); };
        var mb = function (bytes) { return nf(bytes / 1048576, bytes < 10485760 ? 1 : 0) + ' MB'; };

        function bbox() {
            var b = ['west', 'south', 'east', 'north'].map(function (k) { return parseFloat(input(k).value); });
            return b.every(Number.isFinite) && b[0] < b[2] && b[1] < b[3] && Math.abs(b[0]) <= 180 && Math.abs(b[2]) <= 180
                && Math.abs(b[1]) <= 85.0511 && Math.abs(b[3]) <= 85.0511 ? b : null;
        }

        function setBbox(b, fit) {
            ['west', 'south', 'east', 'north'].forEach(function (k, i) { input(k).value = Number(b[i]).toFixed(4); });
            drawBbox();
            if (fit && map) map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 30, duration: 0 });
        }

        function bboxGeoJson(b) {
            return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]] } };
        }

        function drawBbox() {
            var b = bbox();
            if (!map || !map.isStyleLoaded()) return;
            var data = b ? bboxGeoJson(b) : { type: 'FeatureCollection', features: [] };
            if (map.getSource('vm-offline-bbox')) {
                map.getSource('vm-offline-bbox').setData(data);
                return;
            }
            map.addSource('vm-offline-bbox', { type: 'geojson', data: data });
            map.addLayer({ id: 'vm-offline-bbox-fill', type: 'fill', source: 'vm-offline-bbox', paint: { 'fill-color': '#d9534f', 'fill-opacity': 0.12 } });
            map.addLayer({ id: 'vm-offline-bbox-line', type: 'line', source: 'vm-offline-bbox', paint: { 'line-color': '#d9534f', 'line-width': 2 } });
        }

        function attachMap() {
            if (!mapEl || !mapEl.map) return;
            map = mapEl.map;
            var ready = function () { drawBbox(); var b = bbox(); if (b) map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 30, duration: 0 }); };
            if (map.isStyleLoaded()) ready(); else map.once('load', ready);
            map.on('style.load', drawBbox);
        }
        if (mapEl) {
            mapEl.addEventListener('vectormap:ready', attachMap);
            attachMap();
        }

        ['west', 'south', 'east', 'north'].forEach(function (k) { input(k).addEventListener('change', drawBbox); });

        q('[data-offline-from-map]').addEventListener('click', function () {
            if (!map) return;
            var b = map.getBounds();
            setBbox([Math.max(-180, b.getWest()), Math.max(-85.0511, b.getSouth()), Math.min(180, b.getEast()), Math.min(85.0511, b.getNorth())], false);
        });

        var search = form.querySelector('#maps-offline-search');
        var doSearch = function () {
            var query = search.value.trim();
            if (!query || !window.VectorMaps || !window.VectorMaps.geocode) return;
            window.VectorMaps.geocode(query, 1).then(function (results) {
                var r = results && results[0];
                if (!r) { status(T('search_none'), null); return; }
                var b = r.bounds;
                setBbox(b ? [b.west, b.south, b.east, b.north] : [r.lng - 0.05, r.lat - 0.03, r.lng + 0.05, r.lat + 0.03], true);
            });
        };
        q('[data-offline-search]').addEventListener('click', doSearch);
        search.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } });

        var toggleCustom = function () { custom.hidden = source.value !== 'custom'; };
        source.addEventListener('change', toggleCustom);
        toggleCustom();

        function status(text, value) {
            panel.hidden = false;
            statusText.textContent = text;
            if (value === null) progress.removeAttribute('value'); else progress.value = value;
        }

        function render(s) {
            var phase = s.phase || 'none';
            var running = RUNNING.indexOf(phase) >= 0;
            btnStart.disabled = running;
            btnConfirm.hidden = !(phase === 'review' && !s.too_large);
            btnCancel.hidden = !(running || phase === 'review');
            if (phase === 'none') { panel.hidden = true; return; }
            var vars = { name: s.name, tiles: nf(s.tiles), size: mb(s.bytes), fetched: mb(s.fetched), max: mb(s.max_bytes),
                percent: nf((s.progress || 0) * 100), directories: mb(s.directory_bytes || 0), message: s.message || '',
                min: s.min_zoom, max_zoom: s.max_zoom };
            var key = phase === 'review' && s.too_large ? 'review_too_large' : phase;
            status(T(key, vars), phase === 'review' || phase === 'done' ? 1 : (s.progress || 0));
        }

        function call(action, data) {
            var body = new FormData();
            body.append('action', action);
            Object.keys(data || {}).forEach(function (k) { body.append(k, data[k]); });
            return fetch(form.dataset.actionUrl, { method: 'POST', body: body, credentials: 'same-origin' })
                .then(function (r) { return r.json().catch(function () { return { error: T('request_failed') }; }); });
        }

        function handle(s) {
            render(s);
            if (s.error) statusText.textContent = s.error;
            if (s.phase === 'done') {
                setTimeout(function () { location.href = form.dataset.reloadUrl; }, 1500);
                return;
            }
            if (RUNNING.indexOf(s.phase) >= 0 || s.busy) poll();
        }

        function poll() {
            if (polling) return;
            polling = true;
            setTimeout(function () {
                call('step').then(function (s) { polling = false; handle(s); }, function () {
                    polling = false;
                    status(T('request_failed'), null);
                    setTimeout(poll, 5000);
                });
            }, 300);
        }

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var name = form.querySelector('#maps-offline-name');
            if (!/^[a-z0-9][a-z0-9_-]{0,59}$/.test(name.value)) { status(T('name_invalid'), null); name.focus(); return; }
            var b = bbox();
            if (!b) { status(T('bbox_invalid'), null); input('west').focus(); return; }
            var src = source.value === 'custom' ? form.querySelector('#maps-offline-source-url').value.trim() : source.value;
            status(T('plan', { percent: 0 }), null);
            call('start', {
                name: name.value, source: src, west: b[0], south: b[1], east: b[2], north: b[3],
                min_zoom: form.querySelector('#maps-offline-min-zoom').value, max_zoom: form.querySelector('#maps-offline-max-zoom').value,
            }).then(handle, function () { status(T('request_failed'), null); });
        });
        btnConfirm.addEventListener('click', function () { btnConfirm.hidden = true; call('confirm').then(handle); });
        btnCancel.addEventListener('click', function () { call('cancel').then(handle); });

        var initial = {};
        try { initial = JSON.parse(form.dataset.status || '{}'); } catch (e) { initial = {}; }
        render(initial);
        if (RUNNING.indexOf(initial.phase) >= 0) poll();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
    document.addEventListener('rex:ready', init);
})();
