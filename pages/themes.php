<?php

/**
 * Themes: editor with live preview (colours, base style, halo, presets), built-in and custom themes with edit, export,
 * delete and import. The work is done by assets/build/theme-editor.js, saving via the api function maps_theme_action.
 */

use Klxm\Maps\Api\ThemeActionApi;
use Klxm\Maps\Backend\Ui;
use Klxm\Maps\Maps;
use Klxm\Maps\ThemeManager;
use Redaxo\Core\Filesystem\Url;

use function Redaxo\Core\View\escape;

$customThemes = ThemeManager::getCustomThemes();
$styles = Maps::styles();

/** Colour fields: key → lang key; the outline group is optional */
$mainColors = ['land', 'water', 'green', 'farmland', 'road_major', 'road_minor', 'rail', 'building', 'label', 'label_halo', 'road_label', 'route_line'];
$outlineColors = ['road_casing', 'outline'];

/** Swatches of the built-in themes (land, water) */
$builtInSwatches = [
    'dark' => ['#16161d', '#0a1520'],
    'redaxo' => ['#f2f5f8', '#8fc6eb'],
    'bright' => ['#f7f4ee', '#86c6ff'],
    'warm' => ['#f4ead6', '#a8c8e0'],
    'mono' => ['#eeeeee', '#c0ccd4'],
];

$jsKeys = ['name_missing', 'saved', 'save_error', 'network_error', 'load_error', 'delete_error', 'export_error', 'no_custom',
    'not_found', 'import_invalid_json', 'import_no_colors', 'imported', 'import_partial', 'import_error', 'usage'];
$i18n = [];
foreach ($jsKeys as $key) {
    $i18n[$key] = Ui::raw('maps_themes_js_' . $key);
}

$colorRow = static function (string $key): string {
    $id = 'vm-te-' . $key;

    return '<div class="vm-te-color-row">'
        . '<input type="color" id="' . escape($id) . '" data-color-key="' . escape($key) . '" value="#cccccc">'
        . '<label for="' . escape($id) . '">' . Ui::t('maps_themes_color_' . $key) . '</label></div>';
};

// base style select with groups per provider
$groups = [
    'maps_themes_group_openfreemap' => ['liberty', 'bright', 'positron', 'fiord', 'dark'],
    'maps_themes_group_versatiles' => ['versatiles-colorful', 'versatiles-gray', 'versatiles-colorful-dark', 'versatiles-gray-dark'],
    'maps_themes_group_basemap' => ['basemap-de', 'basemap-de-gray', 'basemap-de-relief'],
];
$baseSelect = '<select class="rex-input" id="vm-te-base-style">';
foreach ($groups as $groupKey => $keys) {
    $baseSelect .= '<optgroup label="' . Ui::t($groupKey) . '">';
    foreach ($keys as $key) {
        if (in_array($key, ThemeManager::BASE_STYLES, true)) {
            $baseSelect .= '<option value="' . escape($key) . '"' . ('liberty' === $key ? ' selected' : '') . '>' . escape($styles[$key] ?? $key) . '</option>';
        }
    }
    $baseSelect .= '</optgroup>';
}
$baseSelect .= '</select>';

$presets = '<button type="button" class="rex-button vm-te-preset" data-size="xs" data-preset="default">' . Ui::t('maps_themes_preset_default') . '</button>';
foreach (ThemeManager::BUILT_IN_THEME_CHOICES as $key => $label) {
    $presets .= ' <button type="button" class="rex-button vm-te-preset" data-size="xs" data-preset="' . escape($key) . '">' . escape($label) . '</button>';
}

$form = Ui::field(Ui::t('maps_themes_name'), Ui::input('vm_te_name', '', 'vm-te-name', ['placeholder' => 'mein-theme', 'maxlength' => '40', 'pattern' => '[a-z0-9_\-]+', 'autocomplete' => 'off']), 'vm-te-name', Ui::t('maps_themes_name_note'))
    . Ui::field(Ui::t('maps_themes_base_style'), $baseSelect, 'vm-te-base-style', Ui::t('maps_themes_base_style_note'))
    . '<h3 class="vm-te-heading">' . Ui::t('maps_themes_colors') . '</h3>'
    . implode('', array_map($colorRow, $mainColors))
    . '<div class="vm-te-outlines">' . Ui::check('vm_te_customize_outlines', false, Ui::t('maps_themes_customize_outlines'), ['id' => 'vm-te-customize_outlines']) . '</div>'
    . '<div id="vm-te-outline-fields" hidden>' . implode('', array_map($colorRow, $outlineColors)) . '</div>'
    . '<div class="vm-te-color-row vm-te-halo"><input type="range" id="vm-te-halo_width" min="0" max="4" step="0.5" value="1">'
    . '<label for="vm-te-halo_width">' . Ui::t('maps_themes_halo') . ': <strong id="vm-te-halo_width_val">1</strong> <span class="rex-u-text-muted">' . Ui::t('maps_themes_halo_note') . '</span></label></div>'
    . '<div class="vm-te-presets"><span>' . Ui::t('maps_themes_presets') . '</span> ' . $presets . '</div>'
    . '<p><button type="button" class="rex-button" data-variant="primary" id="vm-te-save"><i class="rex-icon fa-solid fa-floppy-disk"></i> ' . Ui::t('maps_themes_save') . '</button></p>'
    . '<div id="vm-te-msg" aria-live="polite"></div>';

// stacked fields: the column of the form is narrow
$form = str_replace('<div class="rex-field">', '<div class="rex-field" data-layout="vertical">', $form);

$preview = '<div class="vm-te-preview-head"><strong>' . Ui::t('maps_themes_preview') . '</strong> <span class="rex-u-text-muted rex-u-small">' . Ui::t('maps_themes_preview_note') . '</span></div>'
    . '<div id="vm-te-preview-map" class="vm-te-preview-map"></div>';

$editor = '<div class="rex-grid">'
    . '<div data-span="12 lg:4">' . $form . '</div>'
    . '<div data-span="12 lg:8">' . $preview . '</div>'
    . '</div>';

// cards of the built-in themes
$cards = '';
foreach (ThemeManager::BUILT_IN_THEME_CHOICES as $key => $label) {
    [$land, $water] = $builtInSwatches[$key] ?? ['#cccccc', '#aaaaaa'];
    $cards .= '<div class="vm-te-card">'
        . '<div class="vm-te-card-swatch"><span data-color="' . escape($land) . '"></span><span data-color="' . escape($water) . '"></span></div>'
        . '<div class="vm-te-card-body"><strong>' . escape($label) . '</strong>'
        . '<span class="rex-u-text-muted rex-u-small">' . Ui::t('maps_themes_builtin_' . $key) . '</span>'
        . '<code>map-style="' . escape($key) . '"</code>'
        . '<div class="vm-te-card-actions"><button type="button" class="rex-button vm-te-export-builtin" data-size="xs" data-theme="' . escape($key) . '"><i class="rex-icon rex-icon-download"></i> ' . Ui::t('maps_themes_export') . '</button></div>'
        . '</div></div>';
}
$themesBody = '<div id="vm-te-import-msg" aria-live="polite"></div>'
    . '<h3 class="vm-te-heading">' . Ui::t('maps_themes_builtin') . ' <small class="rex-u-text-muted">' . Ui::t('maps_themes_readonly') . '</small></h3>'
    . '<div class="vm-te-card-grid">' . $cards . '</div>';

// cards of the custom themes
if ([] !== $customThemes) {
    $cards = '';
    foreach ($customThemes as $name => $theme) {
        $colors = (array) ($theme['colors'] ?? []);
        $base = (string) ($theme['base_style'] ?? 'liberty');
        $base = in_array($base, ThemeManager::BASE_STYLES, true) ? $base : 'liberty';
        $name = (string) $name;
        $cards .= '<div class="vm-te-card" data-theme="' . escape($name) . '">'
            . '<div class="vm-te-card-swatch"><span data-color="' . escape((string) ($colors['land'] ?? '#cccccc')) . '"></span><span data-color="' . escape((string) ($colors['water'] ?? '#aaaaaa')) . '"></span></div>'
            . '<div class="vm-te-card-body"><strong>' . escape($name) . '</strong>'
            . '<span class="rex-u-text-muted rex-u-small">' . Ui::t('maps_themes_base_style') . ': <strong>' . escape($styles[$base] ?? $base) . '</strong></span>'
            . '<code>map-style="' . escape($name) . '"</code>'
            . '<div class="vm-te-card-actions">'
            . '<button type="button" class="rex-button vm-te-load-theme" data-size="xs" data-theme="' . escape($name) . '"><i class="rex-icon rex-icon-edit"></i> ' . Ui::t('maps_themes_edit') . '</button>'
            . '<button type="button" class="rex-button vm-te-export-theme" data-size="xs" data-theme="' . escape($name) . '"><i class="rex-icon rex-icon-download"></i> ' . Ui::t('maps_themes_export') . '</button>'
            . '<button type="button" class="rex-button vm-te-delete-theme" data-size="xs" data-variant="danger" data-theme="' . escape($name) . '" data-confirm="' . Ui::t('maps_themes_delete_confirm', $name) . '"><i class="rex-icon rex-icon-delete"></i> ' . Ui::t('maps_themes_delete') . '</button>'
            . '</div></div></div>';
    }
    $themesBody .= '<h3 class="vm-te-heading">' . Ui::t('maps_themes_custom') . '</h3><div class="vm-te-card-grid" id="vm-te-custom-cards">' . $cards . '</div>';
} else {
    $themesBody .= '<p class="rex-u-text-muted">' . Ui::t('maps_themes_none') . '</p>';
}

$themesBody .= '<div class="rex-alert" data-variant="info" role="status"><p><strong>' . Ui::t('maps_themes_usage') . '</strong></p>'
    . '<p>' . Ui::t('maps_themes_usage_1') . '<br><code>&lt;vectormap map-style="mein-theme" center="52.52,13.40" zoom="12"&gt;&lt;/vectormap&gt;</code></p>'
    . '<p>' . Ui::t('maps_themes_usage_2') . '<br><code>&lt;vectormap map-style="bright" theme="mein-theme" center="52.52,13.40" zoom="12"&gt;&lt;/vectormap&gt;</code></p></div>';

$options = ([] !== $customThemes ? '<button type="button" class="rex-button" data-size="sm" id="vm-te-export-all-btn"><i class="rex-icon rex-icon-download"></i> ' . Ui::t('maps_themes_export_all') . '</button> ' : '')
    . '<button type="button" class="rex-button" data-size="sm" id="vm-te-import-btn"><i class="rex-icon fa-solid fa-upload"></i> ' . Ui::t('maps_themes_import') . '</button>'
    . '<input type="file" id="vm-te-import-file" class="rex-u-hidden" accept=".json,application/json" hidden>';

echo '<div id="vm-te"' . Ui::attrs([
    'data-action-url' => Url::backendController(ThemeActionApi::getUrlParams()),
    'data-theme-url' => Maps::endpoint('maps_theme'),
    'data-themes' => (string) json_encode((object) $customThemes, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    'data-i18n' => (string) json_encode($i18n, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
]) . '>';
echo Ui::section(Ui::raw('maps_themes_editor'), $editor);
echo Ui::section(Ui::raw('maps_themes_available'), $themesBody, options: $options);
echo '</div>';
