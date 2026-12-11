/**
 * maps – theme editor (backend page maps/themes only).
 *
 * Configuration via data attributes of #vm-te (pages/themes.php): data-action-url (api function maps_theme_action,
 * POST action=save|delete|import|list), data-theme-url (maps_theme, GET name=…), data-themes (custom themes),
 * data-i18n (texts). Map helpers come from the module (window.VectorMaps) – CSP-safe: no inline scripts, colours of
 * the swatches are set via CSSOM.
 */
(function () {
    'use strict';

    const COLOR_KEYS = [
        'land', 'water', 'green', 'farmland', 'road_major', 'road_minor', 'road_casing', 'rail',
        'building', 'outline', 'label', 'label_halo', 'road_label', 'route_line',
    ];

    /** Default colours (approximation of OpenFreeMap Liberty) */
    const PRESET_DEFAULT = {
        land: '#f0ede8', water: '#9bc4d4', green: '#a8c87c', farmland: '#c8ddb0',
        road_major: '#ffd966', road_minor: '#ffffff', road_casing: '#cfcdca', rail: '#bbbbbb',
        building: '#ccc8bc', outline: '#aaaaaa', label: '#333333', label_halo: '#ffffff',
        road_label: '#333333', route_line: '#2b7095',
    };

    const BASE_STYLES = [
        'liberty', 'bright', 'positron', 'fiord', 'dark',
        'versatiles-colorful', 'versatiles-gray', 'versatiles-colorful-dark', 'versatiles-gray-dark',
        'basemap-de', 'basemap-de-gray', 'basemap-de-relief',
    ];

    let root = null;
    let api = {};
    let i18n = {};
    let previewMap = null;

    const $ = (id) => document.getElementById(id);

    function T(key, ...args) {
        let text = i18n[key] || key;
        args.forEach((a, i) => { text = text.split('{' + i + '}').join(String(a)); });
        return text;
    }

    function parseJson(value, fallback) {
        try { return JSON.parse(value || '') || fallback; } catch (_) { return fallback; }
    }

    function init() {
        root = $('vm-te');
        if (!root || root.dataset.vmTeReady) return;
        root.dataset.vmTeReady = '1';
        api = window.VectorMaps || {};
        i18n = parseJson(root.dataset.i18n, {});

        paintSwatches();
        initPreviewMap();
        bindBaseStyleSelect();
        bindColorInputs();
        bindPresetButtons();
        bindSaveButton();
        bindThemeCards();
        bindExportButtons();
        bindImportButton();
        setColors(PRESET_DEFAULT);
    }

    /** Swatches: colour from data-color (no style attributes in the markup) */
    function paintSwatches() {
        root.querySelectorAll('[data-color]').forEach((el) => {
            const color = el.dataset.color || '';
            if (/^#[0-9a-f]{3,8}$/i.test(color)) el.style.backgroundColor = color;
        });
    }

    function initPreviewMap() {
        const container = $('vm-te-preview-map');
        if (!container || previewMap || !api.maplibregl) return;
        previewMap = new api.maplibregl.Map({
            container,
            style: api.vmProxyStyleUrl(getSelectedBaseStyle()),
            validateStyle: false,
            center: [13.405, 52.520],
            zoom: 12,
            transformRequest: (url) => api.vmTransformRequest(url),
        });
        previewMap.addControl(new api.maplibregl.NavigationControl({ showCompass: false }));
        previewMap.on('load', () => {
            const lang = ((api.config && api.config.lang) || document.documentElement.lang || 'de').slice(0, 2);
            if (typeof api.vmSetLanguage === 'function') api.vmSetLanguage(previewMap, lang);
            applyCurrentColors();
        });
        // colour again after a style change
        previewMap.on('styledata', () => {
            if (previewMap.isStyleLoaded()) applyCurrentColors();
        });
    }

    function getSelectedBaseStyle() {
        const select = $('vm-te-base-style');
        const value = select ? String(select.value || '').toLowerCase() : 'liberty';
        return BASE_STYLES.includes(value) ? value : 'liberty';
    }

    function setSelectedBaseStyle(baseStyle) {
        const select = $('vm-te-base-style');
        if (!select) return;
        select.value = BASE_STYLES.includes(baseStyle) ? baseStyle : 'liberty';
        switchStyle(select.value);
    }

    /** Change the base style of the preview, colour it again once the new style is ready */
    function switchStyle(name) {
        if (!previewMap) return;
        previewMap.setStyle(api.vmProxyStyleUrl(name));
        previewMap.once('idle', applyCurrentColors);
    }

    function bindBaseStyleSelect() {
        const select = $('vm-te-base-style');
        if (!select) return;
        select.addEventListener('change', () => switchStyle(getSelectedBaseStyle()));
    }

    /** Current colours and settings of the form */
    function getCurrentColors() {
        const colors = {};
        COLOR_KEYS.forEach((key) => {
            const input = $('vm-te-' + key);
            if (input) colors[key] = input.value;
        });
        const halo = $('vm-te-halo_width');
        if (halo) colors.halo_width = parseFloat(halo.value);
        const cb = $('vm-te-customize_outlines');
        colors.customize_outlines = cb ? cb.checked : false;
        return colors;
    }

    function toggleOutlineFields() {
        const cb = $('vm-te-customize_outlines');
        const fields = $('vm-te-outline-fields');
        if (cb && fields) fields.hidden = !cb.checked;
    }

    function setColors(colors) {
        COLOR_KEYS.forEach((key) => {
            const input = $('vm-te-' + key);
            const value = colors[key];
            if (input && typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value)) {
                // the colour input expects #rrggbb without alpha
                input.value = value.length === 4 ? '#' + [...value.slice(1)].map((c) => c + c).join('') : value.slice(0, 7);
            }
        });
        const halo = $('vm-te-halo_width');
        if (halo) {
            const hw = parseFloat(colors.halo_width);
            halo.value = isNaN(hw) ? 1 : hw;
            const label = $('vm-te-halo_width_val');
            if (label) label.textContent = halo.value;
        }
        const cb = $('vm-te-customize_outlines');
        if (cb) {
            cb.checked = colors.customize_outlines === true;
            toggleOutlineFields();
        }
    }

    function applyCurrentColors() {
        if (!previewMap || !previewMap.isStyleLoaded() || typeof api.vmApplyTheme !== 'function') return;
        api.vmApplyTheme(previewMap, getCurrentColors());
    }

    function bindColorInputs() {
        COLOR_KEYS.forEach((key) => {
            const input = $('vm-te-' + key);
            if (input) input.addEventListener('input', applyCurrentColors);
        });
        const halo = $('vm-te-halo_width');
        if (halo) {
            halo.addEventListener('input', () => {
                const label = $('vm-te-halo_width_val');
                if (label) label.textContent = halo.value;
                applyCurrentColors();
            });
        }
        const cb = $('vm-te-customize_outlines');
        if (cb) {
            cb.addEventListener('change', () => {
                toggleOutlineFields();
                applyCurrentColors();
            });
        }
    }

    function bindPresetButtons() {
        root.querySelectorAll('.vm-te-preset').forEach((btn) => {
            btn.addEventListener('click', () => {
                const preset = btn.dataset.preset;
                const builtIn = api.VM_BUILT_IN_THEMES || {};
                if (preset === 'default') setColors(PRESET_DEFAULT);
                else if (builtIn[preset]) setColors(builtIn[preset].colors);
                applyCurrentColors();
            });
        });
    }

    /** POST to the api function maps_theme_action */
    async function post(action, fields) {
        const body = new FormData();
        body.append('action', action);
        Object.entries(fields).forEach(([k, v]) => body.append(k, v));
        const resp = await fetch(root.dataset.actionUrl, { method: 'POST', body, credentials: 'same-origin' });
        return resp.json();
    }

    async function fetchTheme(name) {
        const url = new URL(root.dataset.themeUrl, location.href);
        url.searchParams.set('name', name);
        const resp = await fetch(url.href, { cache: 'no-store' });
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.json();
    }

    function usage(name, baseStyle) {
        const code = baseStyle === 'liberty'
            ? 'map-style="' + name + '"'
            : 'map-style="' + baseStyle + '" theme="' + name + '"';
        return T('usage', code);
    }

    function bindSaveButton() {
        const btn = $('vm-te-save');
        const msg = $('vm-te-msg');
        if (!btn) return;
        btn.addEventListener('click', async () => {
            const nameInput = $('vm-te-name');
            const name = nameInput ? nameInput.value.trim() : '';
            if (!name) {
                showMsg(msg, 'danger', T('name_missing'));
                nameInput && nameInput.focus();
                return;
            }
            const colors = getCurrentColors();
            const baseStyle = getSelectedBaseStyle();
            const fields = { name, base_style: baseStyle };
            Object.entries(colors).forEach(([k, v]) => { fields['colors[' + k + ']'] = String(v); });
            btn.disabled = true;
            try {
                const data = await post('save', fields);
                if (data.success) {
                    // previews with map-style=<name> find the base style without reload
                    if (api.config) api.config.bases = Object.assign({}, api.config.bases || {}, { [data.name]: baseStyle });
                    showMsg(msg, 'success', T('saved', data.name) + ' ' + usage(data.name, baseStyle));
                    setTimeout(() => window.location.reload(), 1800);
                } else {
                    showMsg(msg, 'danger', T('save_error'));
                }
            } catch (e) {
                showMsg(msg, 'danger', T('network_error', String(e)));
            }
            btn.disabled = false;
        });
    }

    function bindThemeCards() {
        root.querySelectorAll('.vm-te-load-theme').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const name = btn.dataset.theme;
                btn.disabled = true;
                try {
                    const theme = await fetchTheme(name);
                    if (theme && theme.colors) {
                        setColors(theme.colors);
                        setSelectedBaseStyle(theme.base_style || 'liberty');
                        const nameInput = $('vm-te-name');
                        if (nameInput) nameInput.value = name;
                        applyCurrentColors();
                        const editor = $('vm-te-name');
                        if (editor) {
                            editor.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            editor.focus({ preventScroll: true });
                        }
                    }
                } catch (e) {
                    showMsg($('vm-te-import-msg'), 'danger', T('load_error', String(e)));
                }
                btn.disabled = false;
            });
        });

        // the confirmation comes from the core (data-confirm), the confirmed click arrives here
        root.querySelectorAll('.vm-te-delete-theme').forEach((btn) => {
            btn.addEventListener('click', async () => {
                try {
                    const data = await post('delete', { name: btn.dataset.theme });
                    if (data.success) window.location.reload();
                    else showMsg($('vm-te-import-msg'), 'danger', T('delete_error'));
                } catch (e) {
                    showMsg($('vm-te-import-msg'), 'danger', T('network_error', String(e)));
                }
            });
        });
    }

    function download(filename, data) {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function exportTheme(name, themeData) {
        const raw = themeData && typeof themeData.base_style === 'string' ? themeData.base_style.toLowerCase() : 'liberty';
        download(name + '.theme.json', {
            name,
            base_style: BASE_STYLES.includes(raw) ? raw : 'liberty',
            colors: themeData.colors || themeData,
            exported: new Date().toISOString().slice(0, 19).replace('T', ' '),
        });
    }

    function bindExportButtons() {
        root.querySelectorAll('.vm-te-export-theme').forEach((btn) => {
            btn.addEventListener('click', async () => {
                try {
                    exportTheme(btn.dataset.theme, await fetchTheme(btn.dataset.theme));
                } catch (e) {
                    showMsg($('vm-te-import-msg'), 'danger', T('export_error', String(e)));
                }
            });
        });
        root.querySelectorAll('.vm-te-export-builtin').forEach((btn) => {
            btn.addEventListener('click', () => {
                const builtIn = api.VM_BUILT_IN_THEMES || {};
                if (builtIn[btn.dataset.theme]) exportTheme(btn.dataset.theme, builtIn[btn.dataset.theme]);
                else showMsg($('vm-te-import-msg'), 'danger', T('not_found'));
            });
        });
        const all = $('vm-te-export-all-btn');
        if (all) {
            all.addEventListener('click', () => {
                const themes = parseJson(root.dataset.themes, {});
                if (!Object.keys(themes).length) {
                    showMsg($('vm-te-import-msg'), 'warning', T('no_custom'));
                    return;
                }
                // key "vector_maps_themes" stays: bundles of the REDAXO 5 addon can be imported and vice versa
                download('maps-themes.json', { vector_maps_themes: themes, exported: new Date().toISOString().slice(0, 19).replace('T', ' ') });
            });
        }
    }

    /** Import: single theme ({name, base_style, colors}) or bundle ({vector_maps_themes: {name: {…}}}) */
    function bindImportButton() {
        const btn = $('vm-te-import-btn');
        const fileInput = $('vm-te-import-file');
        const msg = $('vm-te-import-msg');
        if (!btn || !fileInput) return;
        btn.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', async () => {
            const file = fileInput.files[0];
            if (!file) return;
            let parsed;
            try {
                parsed = JSON.parse(await file.text());
            } catch (e) {
                showMsg(msg, 'danger', T('import_invalid_json', String(e)));
                fileInput.value = '';
                return;
            }

            const bundle = parsed && (parsed.vector_maps_themes || parsed.maps_themes);
            if (bundle && typeof bundle === 'object') {
                let ok = 0;
                let fail = 0;
                for (const [name, data] of Object.entries(bundle)) {
                    try {
                        const result = await post('import', { name, json: JSON.stringify(data) });
                        if (result.success) ok++; else fail++;
                    } catch (_) {
                        fail++;
                    }
                }
                fileInput.value = '';
                showMsg(msg, fail === 0 ? 'success' : 'warning', fail === 0 ? T('imported', ok) : T('import_partial', ok, fail));
                setTimeout(() => window.location.reload(), 1800);
                return;
            }

            if (!parsed || !parsed.colors || typeof parsed.colors !== 'object') {
                showMsg(msg, 'danger', T('import_no_colors'));
                fileInput.value = '';
                return;
            }
            const defaultName = file.name.replace(/\.theme\.json$|\.json$/, '');
            const name = String(parsed.name || defaultName).toLowerCase().replace(/[^a-z0-9_-]/g, '-');
            try {
                const result = await post('import', { name, json: JSON.stringify(parsed) });
                if (result.success) {
                    const raw = typeof parsed.base_style === 'string' ? parsed.base_style.toLowerCase() : 'liberty';
                    showMsg(msg, 'success', T('imported', 1) + ' ' + usage(result.name, BASE_STYLES.includes(raw) ? raw : 'liberty'));
                    setTimeout(() => window.location.reload(), 1800);
                } else {
                    showMsg(msg, 'danger', T('import_error'));
                }
            } catch (e) {
                showMsg(msg, 'danger', T('network_error', String(e)));
            }
            fileInput.value = '';
        });
    }

    /** Message of the core (.rex-alert); text only, no HTML from data */
    function showMsg(el, variant, text) {
        if (!el) return;
        el.replaceChildren();
        const alert = document.createElement('div');
        alert.className = 'rex-alert vm-te-msg';
        alert.dataset.variant = variant;
        alert.setAttribute('role', variant === 'danger' || variant === 'warning' ? 'alert' : 'status');
        alert.textContent = text;
        el.appendChild(alert);
    }

    function start() {
        (window.VectorMaps && window.VectorMaps.ready || Promise.resolve()).then(init);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
    document.addEventListener('rex:ready', start);
})();
