/**
 * maps – theme editor (backend page maps/themes only).
 *
 * Configuration via data attributes of #vm-te (pages/themes.php): data-action-url (api function maps_theme_action,
 * POST action=save|delete|import|list), data-theme-url (maps_theme, GET name=…), data-themes (custom themes),
 * data-i18n (texts). Map helpers come from the module (window.VectorMaps) – CSP-safe: no inline scripts, colours of
 * the swatches are set via CSSOM.
 *
 * The preview is one map: colour changes are applied in place (vmApplyTheme → setPaintProperty, debounced), only a
 * change of the base style loads a new style.
 */
(function () {
    'use strict';

    const COLOR_KEYS = [
        'land', 'water', 'green', 'farmland', 'road_major', 'road_minor', 'road_casing', 'rail',
        'building', 'outline', 'label', 'label_halo', 'road_label', 'route_line', 'boundary', 'accent',
    ];

    /** Default colours (approximation of OpenFreeMap Liberty) */
    const PRESET_DEFAULT = {
        land: '#f0ede8', water: '#9bc4d4', green: '#a8c87c', farmland: '#c8ddb0',
        road_major: '#ffd966', road_minor: '#ffffff', road_casing: '#cfcdca', rail: '#bbbbbb',
        building: '#ccc8bc', outline: '#aaaaaa', label: '#333333', label_halo: '#ffffff',
        road_label: '#333333', route_line: '#2b7095', boundary: '#8a7f8f', accent: '#2b7095',
    };

    const BASE_STYLES = [
        'liberty', 'bright', 'positron', 'fiord', 'dark',
        'versatiles-colorful', 'versatiles-gray', 'versatiles-colorful-dark', 'versatiles-gray-dark',
        'basemap-de', 'basemap-de-gray', 'basemap-de-relief',
    ];

    const CENTER = [13.405, 52.52];
    const APPLY_DELAY = 100;   // ms between colour input and repaint
    const BURST_DELAY = 600;   // ms of quiet that close one undo step
    const UNDO_LIMIT = 50;
    const FLASH_KEY = 'maps-theme-editor-flash';

    let root = null;
    let api = {};
    let i18n = {};
    let customThemes = {};
    let previewMap = null;
    let previewMode = 'light';
    let mapBase = 'liberty';   // base style currently loaded in the preview

    // undo: snapshots before each burst of changes; origin is the state "reset" returns to
    const undoStack = [];
    let committed = null;
    let origin = null;
    let burstTimer = 0;
    let applyTimer = 0;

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
        customThemes = parseJson(root.dataset.themes, {});

        paintSwatches();
        bindForm();
        bindPreviewTools();
        bindThemeCards();
        bindExportButtons();
        bindImportButton();

        setState({ colors: PRESET_DEFAULT, base: 'liberty', dark: '' });
        origin = committed = snapshot();
        initPreviewMap();
        restoreFlash();
    }

    /* ---------- colours ---------- */

    function normalizeHex(value) {
        if (typeof value !== 'string' || !/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value.trim())) return null;
        const v = value.trim().toLowerCase();
        // the colour input expects #rrggbb without alpha
        return v.length === 4 ? '#' + [...v.slice(1)].map((c) => c + c).join('') : v.slice(0, 7);
    }

    /** Relative luminance (WCAG 2.x) */
    function luminance(hex) {
        const h = normalizeHex(hex);
        if (!h) return 1;
        const c = [1, 3, 5].map((i) => {
            const s = parseInt(h.slice(i, i + 2), 16) / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    }

    function contrast(a, b) {
        const la = luminance(a);
        const lb = luminance(b);
        return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    }

    /** Complete a partial theme (older themes have no boundary/accent) with the rules of the component */
    function complete(colors) {
        const c = Object.assign({}, colors || {});
        return typeof api.deriveThemeColors === 'function' ? api.deriveThemeColors(c) : Object.assign({}, PRESET_DEFAULT, c);
    }

    /** Dark counterpart of a map style, as the component picks it */
    function darkStyleFor(style) {
        return ({
            liberty: 'dark', bright: 'dark', positron: 'dark',
            'versatiles-colorful': 'versatiles-colorful-dark', 'versatiles-gray': 'versatiles-gray-dark',
        })[style] || style;
    }

    /* ---------- form state ---------- */

    function getSelectedBaseStyle() {
        const select = $('vm-te-base-style');
        const value = select ? String(select.value || '').toLowerCase() : 'liberty';
        return BASE_STYLES.includes(value) ? value : 'liberty';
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

    function snapshot() {
        return { colors: getCurrentColors(), base: getSelectedBaseStyle(), dark: ($('vm-te-dark') || {}).value || '' };
    }

    function sameState(a, b) {
        return !!a && !!b && JSON.stringify(a) === JSON.stringify(b);
    }

    /** Fill the form; the preview follows via refresh() */
    function setState(state) {
        const colors = complete(state.colors);
        COLOR_KEYS.forEach((key) => {
            const input = $('vm-te-' + key);
            const value = normalizeHex(colors[key]);
            if (input && value) input.value = value;
        });
        const halo = $('vm-te-halo_width');
        if (halo) {
            const hw = parseFloat(colors.halo_width);
            halo.value = isNaN(hw) ? 1 : hw;
            updateHaloOutput();
        }
        const cb = $('vm-te-customize_outlines');
        if (cb) cb.checked = colors.customize_outlines === true;
        toggleOutlineFields();
        const base = $('vm-te-base-style');
        if (base) base.value = BASE_STYLES.includes(state.base) ? state.base : 'liberty';
        const dark = $('vm-te-dark');
        if (dark) {
            dark.value = state.dark || '';
            if (dark.value !== (state.dark || '')) dark.value = '';
        }
        updateContrast();
    }

    function updateHaloOutput() {
        const halo = $('vm-te-halo_width');
        const out = $('vm-te-halo_width_val');
        if (halo && out) out.textContent = halo.value;
    }

    function toggleOutlineFields() {
        const cb = $('vm-te-customize_outlines');
        root.querySelectorAll('[data-outline]').forEach((input) => { input.disabled = !(cb && cb.checked); });
    }

    /** Contrast of the labels against land and halo, WCAG AA for text: 4.5 : 1 */
    function updateContrast() {
        const box = $('vm-te-contrast');
        if (!box) return;
        const c = getCurrentColors();
        const pairs = { land: contrast(c.label, c.land), halo: contrast(c.label, c.label_halo) };
        const lang = document.documentElement.lang || undefined;
        Object.entries(pairs).forEach(([key, ratio]) => {
            const value = box.querySelector('[data-ratio="' + key + '"]');
            const badge = box.querySelector('[data-badge="' + key + '"]');
            const pass = ratio >= 4.5;
            if (value) value.textContent = T('ratio', ratio.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
            if (badge) {
                badge.dataset.variant = pass ? 'success' : 'danger';
                badge.textContent = pass ? T('contrast_pass') : T('contrast_fail');
            }
        });
    }

    /** One undo step per burst of changes (dragging in the colour picker fires many input events) */
    function beginChange() {
        if (!burstTimer) {
            undoStack.push(committed);
            if (undoStack.length > UNDO_LIMIT) undoStack.shift();
        }
        clearTimeout(burstTimer);
        burstTimer = setTimeout(endChange, BURST_DELAY);
        updateUndoButton();
    }

    function endChange() {
        clearTimeout(burstTimer);
        burstTimer = 0;
        const now = snapshot();
        // nothing changed in the end: drop the step
        if (sameState(undoStack[undoStack.length - 1], now)) undoStack.pop();
        committed = now;
        updateUndoButton();
    }

    /** A whole new state (preset, loaded theme, duplicate, reset): one undo step */
    function replaceState(state, newOrigin) {
        if (burstTimer) endChange();
        undoStack.push(committed);
        if (undoStack.length > UNDO_LIMIT) undoStack.shift();
        setState(state);
        committed = snapshot();
        if (sameState(undoStack[undoStack.length - 1], committed)) undoStack.pop();
        if (newOrigin) origin = committed;
        updateUndoButton();
        refresh(true);
    }

    function undo() {
        if (burstTimer) endChange();
        const prev = undoStack.pop();
        if (!prev) return;
        setState(prev);
        committed = snapshot();
        updateUndoButton();
        refresh(true);
        showMsg($('vm-te-msg'), 'info', T('undone'));
    }

    function updateUndoButton() {
        const btn = $('vm-te-undo');
        if (!btn) return;
        const disabled = undoStack.length === 0;
        // keep the focus on the page when the focused button gets disabled
        if (disabled && document.activeElement === btn) $('vm-te-reset')?.focus();
        btn.disabled = disabled;
    }

    /* ---------- preview ---------- */

    function initPreviewMap() {
        const container = $('vm-te-preview-map');
        if (!container || previewMap || !api.maplibregl) return;
        mapBase = getSelectedBaseStyle();
        previewMap = new api.maplibregl.Map({
            container,
            style: api.vmProxyStyleUrl(mapBase),
            validateStyle: false,
            center: CENTER,
            zoom: 12,
            transformRequest: (url) => api.vmTransformRequest(url),
        });
        previewMap.addControl(new api.maplibregl.NavigationControl({ showCompass: false }));
        // every (re)load of a style: language, then the colours of the theme
        previewMap.on('style.load', () => {
            const lang = ((api.config && api.config.lang) || document.documentElement.lang || 'de').slice(0, 2);
            if (typeof api.vmSetLanguage === 'function') api.vmSetLanguage(previewMap, lang);
            applyPreview();
        });
    }

    /** Colours and base style the preview shows: the form (light) or its dark counterpart */
    function previewTheme() {
        const colors = getCurrentColors();
        const base = getSelectedBaseStyle();
        if (previewMode !== 'dark') return { colors, base, note: '' };
        const dark = ($('vm-te-dark') || {}).value || '';
        const builtIn = api.VM_BUILT_IN_THEMES || {};
        if (dark && builtIn[dark]) return { colors: builtIn[dark].colors, base, note: T('dark_theme', dark) };
        if (dark && customThemes[dark]) {
            const t = customThemes[dark];
            const b = typeof t.base_style === 'string' && BASE_STYLES.includes(t.base_style) ? t.base_style : base;
            return { colors: t.colors || {}, base: b, note: T('dark_theme', dark) };
        }
        const derived = typeof api.darkThemeColors === 'function' ? api.darkThemeColors(colors) : colors;
        return { colors: derived, base: darkStyleFor(base), note: T('dark_auto') };
    }

    /** Apply the theme in place; a different base style loads the style (colours follow on style.load) */
    function refresh(immediate) {
        clearTimeout(applyTimer);
        if (immediate) applyPreview();
        else applyTimer = setTimeout(applyPreview, APPLY_DELAY);
    }

    function applyPreview() {
        if (!previewMap) return;
        const theme = previewTheme();
        if (theme.base !== mapBase) {
            mapBase = theme.base;
            previewMap.setStyle(api.vmProxyStyleUrl(mapBase));
            return;
        }
        if (!previewMap.getStyle || !previewMap.getStyle() || typeof api.vmApplyTheme !== 'function') return;
        api.vmApplyTheme(previewMap, complete(theme.colors));
    }

    function setPreviewMode(mode, announce) {
        previewMode = mode === 'dark' ? 'dark' : 'light';
        root.querySelectorAll('.vm-te-mode').forEach((btn) => {
            btn.setAttribute('aria-pressed', btn.dataset.mode === previewMode ? 'true' : 'false');
        });
        const status = $('vm-te-preview-status');
        if (status && announce) status.textContent = previewMode === 'dark' ? previewTheme().note : T('light_mode');
        refresh(true);
    }

    function bindPreviewTools() {
        root.querySelectorAll('.vm-te-mode').forEach((btn) => {
            btn.addEventListener('click', () => setPreviewMode(btn.dataset.mode, true));
        });
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
        root.querySelectorAll('.vm-te-zoom').forEach((btn) => {
            btn.addEventListener('click', () => {
                root.querySelectorAll('.vm-te-zoom').forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
                if (!previewMap) return;
                const target = { center: CENTER, zoom: parseFloat(btn.dataset.zoom) || 12 };
                if (reduced && reduced.matches) previewMap.jumpTo(target);
                else previewMap.easeTo(Object.assign({ duration: 600 }, target));
            });
        });
    }

    /* ---------- form events ---------- */

    function bindForm() {
        // editing always edits the light theme: leave the dark preview
        const onEdit = () => {
            if (previewMode === 'dark') setPreviewMode('light', true);
            beginChange();
            updateContrast();
            refresh(false);
        };
        COLOR_KEYS.forEach((key) => {
            const input = $('vm-te-' + key);
            if (input) input.addEventListener('input', onEdit);
        });
        const halo = $('vm-te-halo_width');
        if (halo) halo.addEventListener('input', () => { updateHaloOutput(); onEdit(); });
        const cb = $('vm-te-customize_outlines');
        if (cb) cb.addEventListener('change', () => { toggleOutlineFields(); onEdit(); });

        const base = $('vm-te-base-style');
        if (base) base.addEventListener('change', () => { beginChange(); endChange(); refresh(true); });
        const dark = $('vm-te-dark');
        if (dark) {
            dark.addEventListener('change', () => {
                beginChange();
                endChange();
                if (previewMode === 'dark') setPreviewMode('dark', true);
            });
        }

        const name = $('vm-te-name');
        if (name) name.addEventListener('input', hideSelfAsDark);

        root.querySelectorAll('.vm-te-preset').forEach((btn) => {
            btn.addEventListener('click', () => {
                const preset = btn.dataset.preset;
                const builtIn = api.VM_BUILT_IN_THEMES || {};
                const colors = preset === 'default' ? PRESET_DEFAULT : builtIn[preset] && builtIn[preset].colors;
                if (!colors) return;
                replaceState({ colors, base: getSelectedBaseStyle(), dark: ($('vm-te-dark') || {}).value || '' }, true);
                showMsg($('vm-te-msg'), 'info', T('loaded', btn.textContent.trim()));
            });
        });

        $('vm-te-undo')?.addEventListener('click', undo);
        $('vm-te-reset')?.addEventListener('click', () => {
            if (!origin) return;
            replaceState(origin, false);
            showMsg($('vm-te-msg'), 'info', T('reset_done'));
        });
        $('vm-te-save')?.addEventListener('click', save);
    }

    /** A theme cannot be its own dark counterpart */
    function hideSelfAsDark() {
        const name = sanitize(($('vm-te-name') || {}).value || '');
        const dark = $('vm-te-dark');
        if (!dark) return;
        [...dark.options].forEach((opt) => {
            const self = opt.value !== '' && opt.value === name && !(api.VM_BUILT_IN_THEMES || {})[name];
            opt.hidden = self;
            opt.disabled = self;
        });
        if (dark.selectedOptions[0] && dark.selectedOptions[0].disabled) dark.value = '';
    }

    function sanitize(name) {
        return String(name).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    }

    /* ---------- server ---------- */

    /** POST to the api function maps_theme_action */
    async function post(action, fields) {
        const body = new FormData();
        body.append('action', action);
        Object.entries(fields).forEach(([k, v]) => body.append(k, v));
        const resp = await fetch(root.dataset.actionUrl, { method: 'POST', body, credentials: 'same-origin' });
        return resp.json();
    }

    async function fetchTheme(name) {
        if (customThemes[name]) return customThemes[name];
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

    /** Message after a reload (saving and importing reload the page to refresh the cards) */
    function reloadWith(variant, text, edit) {
        try { sessionStorage.setItem(FLASH_KEY, JSON.stringify({ variant, text, edit: edit || '' })); } catch (_) { /* private mode */ }
        window.location.reload();
    }

    function restoreFlash() {
        let flash = null;
        try {
            flash = parseJson(sessionStorage.getItem(FLASH_KEY), null);
            sessionStorage.removeItem(FLASH_KEY);
        } catch (_) { return; }
        if (!flash) return;
        if (flash.edit && customThemes[flash.edit]) {
            loadIntoEditor(flash.edit, customThemes[flash.edit], false);
            undoStack.length = 0;
            updateUndoButton();
            showMsg($('vm-te-msg'), flash.variant, flash.text);
        } else {
            showMsg($('vm-te-import-msg'), flash.variant, flash.text);
        }
    }

    async function save() {
        const btn = $('vm-te-save');
        const msg = $('vm-te-msg');
        const nameInput = $('vm-te-name');
        const name = nameInput ? nameInput.value.trim() : '';
        if (!name) {
            showMsg(msg, 'danger', T('name_missing'));
            if (nameInput) {
                nameInput.setAttribute('aria-invalid', 'true');
                nameInput.focus();
            }
            return;
        }
        if (nameInput) nameInput.removeAttribute('aria-invalid');
        const colors = getCurrentColors();
        const baseStyle = getSelectedBaseStyle();
        const dark = ($('vm-te-dark') || {}).value || '';
        // the dark counterpart travels with the colours (ThemeManager::saveTheme reads colors[dark])
        const fields = { name, base_style: baseStyle, dark, 'colors[dark]': dark };
        Object.entries(colors).forEach(([k, v]) => { fields['colors[' + k + ']'] = String(v); });
        btn.disabled = true;
        try {
            const data = await post('save', fields);
            if (data.success) {
                // previews with map-style=<name> find the base style without reload
                if (api.config) api.config.bases = Object.assign({}, api.config.bases || {}, { [data.name]: baseStyle });
                reloadWith('success', T('saved', data.name) + ' ' + usage(data.name, baseStyle), data.name);
                return;
            }
            showMsg(msg, 'danger', T('save_error'));
        } catch (e) {
            showMsg(msg, 'danger', T('network_error', String(e)));
        }
        btn.disabled = false;
    }

    /* ---------- cards ---------- */

    function loadIntoEditor(name, theme, asCopy) {
        const raw = typeof theme.base_style === 'string' ? theme.base_style.toLowerCase() : getSelectedBaseStyle();
        replaceState({
            colors: theme.colors || {},
            base: BASE_STYLES.includes(raw) ? raw : 'liberty',
            dark: typeof theme.dark === 'string' ? theme.dark : '',
        }, true);
        const nameInput = $('vm-te-name');
        if (nameInput) {
            nameInput.value = asCopy ? name + '-' + T('copy_suffix') : name;
            hideSelfAsDark();
        }
    }

    function focusEditor() {
        const nameInput = $('vm-te-name');
        if (!nameInput) return;
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        nameInput.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
        nameInput.focus({ preventScroll: true });
    }

    function bindThemeCards() {
        root.querySelectorAll('.vm-te-load-theme').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const name = btn.dataset.theme;
                btn.disabled = true;
                try {
                    const theme = await fetchTheme(name);
                    if (theme && theme.colors) {
                        loadIntoEditor(name, theme, false);
                        showMsg($('vm-te-msg'), 'info', T('loaded', name));
                        focusEditor();
                    }
                } catch (e) {
                    showMsg($('vm-te-import-msg'), 'danger', T('load_error', String(e)));
                }
                btn.disabled = false;
            });
        });

        root.querySelectorAll('.vm-te-duplicate').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const name = btn.dataset.theme;
                try {
                    const builtIn = api.VM_BUILT_IN_THEMES || {};
                    const theme = btn.dataset.builtin
                        ? (builtIn[name] ? { colors: builtIn[name].colors, base_style: 'liberty' } : null)
                        : await fetchTheme(name);
                    if (!theme || !theme.colors) {
                        showMsg($('vm-te-import-msg'), 'danger', T('not_found'));
                        return;
                    }
                    loadIntoEditor(name, theme, true);
                    showMsg($('vm-te-msg'), 'info', T('duplicated', name));
                    focusEditor();
                } catch (e) {
                    showMsg($('vm-te-import-msg'), 'danger', T('load_error', String(e)));
                }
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

    /* ---------- export / import ---------- */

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
        const out = {
            name,
            base_style: BASE_STYLES.includes(raw) ? raw : 'liberty',
            colors: themeData.colors || themeData,
        };
        if (typeof themeData.dark === 'string' && themeData.dark !== '') out.dark = themeData.dark;
        out.exported = new Date().toISOString().slice(0, 19).replace('T', ' ');
        download(name + '.theme.json', out);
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
                if (!Object.keys(customThemes).length) {
                    showMsg($('vm-te-import-msg'), 'warning', T('no_custom'));
                    return;
                }
                // key "vector_maps_themes" stays: bundles of the REDAXO 5 addon can be imported and vice versa
                download('maps-themes.json', { vector_maps_themes: customThemes, exported: new Date().toISOString().slice(0, 19).replace('T', ' ') });
            });
        }
    }

    /** Import: single theme ({name, base_style, colors, dark?}) or bundle ({vector_maps_themes: {name: {…}}}) */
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
            fileInput.value = '';

            const bundle = parsed && (parsed.vector_maps_themes || parsed.maps_themes);
            if (bundle && typeof bundle === 'object') {
                // themes without a dark counterpart first, so that the counterparts exist when they are referenced
                const entries = Object.entries(bundle).sort(([, a], [, b]) => (a && a.dark ? 1 : 0) - (b && b.dark ? 1 : 0));
                let ok = 0;
                let fail = 0;
                for (const [name, data] of entries) {
                    try {
                        const result = await post('import', { name, json: JSON.stringify(data) });
                        if (result.success) ok++; else fail++;
                    } catch (_) {
                        fail++;
                    }
                }
                if (ok === 0) {
                    showMsg(msg, 'danger', T('import_error'));
                    return;
                }
                reloadWith(fail === 0 ? 'success' : 'warning', fail === 0 ? T('imported', ok) : T('import_partial', ok, fail));
                return;
            }

            if (!parsed || !parsed.colors || typeof parsed.colors !== 'object') {
                showMsg(msg, 'danger', T('import_no_colors'));
                return;
            }
            const defaultName = file.name.replace(/\.theme\.json$|\.json$/, '');
            const name = sanitize(parsed.name || defaultName);
            try {
                const result = await post('import', { name, json: JSON.stringify(parsed) });
                if (result.success) {
                    const raw = typeof parsed.base_style === 'string' ? parsed.base_style.toLowerCase() : 'liberty';
                    reloadWith('success', T('imported', 1) + ' ' + usage(result.name, BASE_STYLES.includes(raw) ? raw : 'liberty'));
                } else {
                    showMsg(msg, 'danger', T('import_error'));
                }
            } catch (e) {
                showMsg(msg, 'danger', T('network_error', String(e)));
            }
        });
    }

    /* ---------- helpers ---------- */

    /** Swatches: colour from data-color (no style attributes in the markup) */
    function paintSwatches() {
        root.querySelectorAll('[data-color]').forEach((el) => {
            const color = el.dataset.color || '';
            if (/^#[0-9a-f]{3,8}$/i.test(color)) el.style.backgroundColor = color;
        });
    }

    /** Message of the core (.rex-alert, as Redaxo\Core\View\Message renders it); text only, no HTML from data */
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
