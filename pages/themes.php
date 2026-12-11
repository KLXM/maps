<?php

/**
 * Themes: editor with live preview (colour groups, base style, halo, presets, dark counterpart, contrast hints, undo),
 * built-in and custom themes with edit, duplicate, export, delete and import. The work is done by
 * assets/build/theme-editor.js, saving via the api function maps_theme_action.
 */

use Klxm\Maps\Api\ThemeActionApi;
use Klxm\Maps\Backend\Ui;
use Klxm\Maps\Maps;
use Klxm\Maps\ThemeManager;
use Redaxo\Core\Filesystem\Url;

use function Redaxo\Core\View\escape;

$customThemes = ThemeManager::getCustomThemes();
$styles = Maps::styles();

/** Colour fields grouped by meaning: lang key of the group → colour keys */
$colorGroups = [
    'maps_themes_group_area' => ['land', 'water', 'green', 'farmland'],
    'maps_themes_group_roads' => ['road_major', 'road_minor', 'road_casing', 'rail'],
    'maps_themes_group_buildings' => ['building', 'outline', 'boundary'],
    'maps_themes_group_text' => ['label', 'label_halo', 'road_label'],
    'maps_themes_group_accents' => ['route_line', 'accent'],
];
/** Only used when "customize outlines" is checked */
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
    'not_found', 'import_invalid_json', 'import_no_colors', 'imported', 'import_partial', 'import_error', 'usage',
    'loaded', 'duplicated', 'copy_suffix', 'undone', 'reset_done', 'ratio', 'dark_auto', 'dark_theme', 'light_mode'];
$i18n = [];
foreach ($jsKeys as $key) {
    $i18n[$key] = Ui::raw('maps_themes_js_' . $key);
}
$i18n['contrast_pass'] = Ui::raw('maps_themes_contrast_pass');
$i18n['contrast_fail'] = Ui::raw('maps_themes_contrast_fail');

$colorRow = static function (string $key) use ($outlineColors): string {
    $id = 'vm-te-' . $key;

    return '<div class="vm-te-color-row">'
        . '<input type="color" id="' . escape($id) . '" data-color-key="' . escape($key) . '" value="#cccccc"'
        . (in_array($key, $outlineColors, true) ? ' data-outline disabled' : '') . '>'
        . '<label for="' . escape($id) . '">' . Ui::t('maps_themes_color_' . $key) . '</label></div>';
};

// base style select with groups per provider
$providers = [
    'maps_themes_group_openfreemap' => ['liberty', 'bright', 'positron', 'fiord', 'dark'],
    'maps_themes_group_versatiles' => ['versatiles-colorful', 'versatiles-gray', 'versatiles-colorful-dark', 'versatiles-gray-dark'],
    'maps_themes_group_basemap' => ['basemap-de', 'basemap-de-gray', 'basemap-de-relief'],
];
$baseSelect = '<select class="rex-input" id="vm-te-base-style">';
foreach ($providers as $groupKey => $keys) {
    $baseSelect .= '<optgroup label="' . Ui::t($groupKey) . '">';
    foreach ($keys as $key) {
        if (in_array($key, ThemeManager::BASE_STYLES, true)) {
            $baseSelect .= '<option value="' . escape($key) . '"' . ('liberty' === $key ? ' selected' : '') . '>' . escape($styles[$key] ?? $key) . '</option>';
        }
    }
    $baseSelect .= '</optgroup>';
}
$baseSelect .= '</select>';

// dark counterpart: built-in or another custom theme (the current one is hidden by the script)
$darkSelect = '<select class="rex-input" id="vm-te-dark"><option value="">' . Ui::t('maps_themes_dark_none') . '</option>'
    . '<optgroup label="' . Ui::t('maps_themes_builtin') . '">';
foreach (ThemeManager::BUILT_IN_THEME_CHOICES as $key => $label) {
    $darkSelect .= '<option value="' . escape($key) . '">' . escape($label) . '</option>';
}
$darkSelect .= '</optgroup>';
if ([] !== $customThemes) {
    $darkSelect .= '<optgroup label="' . Ui::t('maps_themes_custom') . '">';
    foreach (array_keys($customThemes) as $name) {
        $darkSelect .= '<option value="' . escape((string) $name) . '">' . escape((string) $name) . '</option>';
    }
    $darkSelect .= '</optgroup>';
}
$darkSelect .= '</select>';

$presets = '<button type="button" class="rex-button vm-te-preset" data-preset="default">' . Ui::t('maps_themes_preset_default') . '</button>';
foreach (ThemeManager::BUILT_IN_THEME_CHOICES as $key => $label) {
    $presets .= '<button type="button" class="rex-button vm-te-preset" data-preset="' . escape($key) . '">' . escape($label) . '</button>';
}

$groupsHtml = '';
foreach ($colorGroups as $groupKey => $keys) {
    $extra = '';
    if ('maps_themes_group_buildings' === $groupKey) {
        $extra = '<div class="vm-te-outlines">' . Ui::check('vm_te_customize_outlines', false, Ui::t('maps_themes_customize_outlines'), ['id' => 'vm-te-customize_outlines']) . '</div>';
    }
    if ('maps_themes_group_text' === $groupKey) {
        $extra = '<div class="vm-te-color-row vm-te-halo"><input type="range" id="vm-te-halo_width" min="0" max="4" step="0.5" value="1" aria-describedby="vm-te-halo-note">'
            . '<label for="vm-te-halo_width">' . Ui::t('maps_themes_halo') . ': <output id="vm-te-halo_width_val" for="vm-te-halo_width">1</output></label></div>'
            . '<p class="rex-field-note" id="vm-te-halo-note">' . Ui::t('maps_themes_halo_note') . '</p>'
            . '<div class="vm-te-contrast" id="vm-te-contrast" aria-describedby="vm-te-contrast-note">'
            . '<p class="vm-te-contrast-row"><span>' . Ui::t('maps_themes_contrast_label_land') . '</span> <strong data-ratio="land"></strong> <span class="rex-badge" data-badge="land"></span></p>'
            . '<p class="vm-te-contrast-row"><span>' . Ui::t('maps_themes_contrast_label_halo') . '</span> <strong data-ratio="halo"></strong> <span class="rex-badge" data-badge="halo"></span></p>'
            . '<p class="rex-field-note" id="vm-te-contrast-note">' . Ui::t('maps_themes_contrast_note') . '</p></div>';
    }
    $groupsHtml .= '<fieldset class="vm-te-group"><legend>' . Ui::t($groupKey) . '</legend>'
        . implode('', array_map($colorRow, $keys)) . $extra . '</fieldset>';
}

$form = Ui::field(Ui::t('maps_themes_name'), Ui::input('vm_te_name', '', 'vm-te-name', ['placeholder' => 'mein-theme', 'maxlength' => '40', 'pattern' => '[a-z0-9_\-]+', 'autocomplete' => 'off']), 'vm-te-name', Ui::t('maps_themes_name_note'))
    . '<div class="vm-te-presets" role="group" aria-labelledby="vm-te-presets-label"><span id="vm-te-presets-label">' . Ui::t('maps_themes_presets') . '</span> '
    . '<div class="rex-button-group" data-size="xs">' . $presets . '</div></div>'
    . Ui::field(Ui::t('maps_themes_base_style'), $baseSelect, 'vm-te-base-style', Ui::t('maps_themes_base_style_note'))
    . Ui::field(Ui::t('maps_themes_dark'), $darkSelect, 'vm-te-dark', Ui::t('maps_themes_dark_note'))
    . $groupsHtml
    . '<div class="vm-te-actions">'
    . '<button type="button" class="rex-button" data-variant="primary" id="vm-te-save"><i class="rex-icon fa-solid fa-floppy-disk" aria-hidden="true"></i> ' . Ui::t('maps_themes_save') . '</button>'
    . '<button type="button" class="rex-button" id="vm-te-undo" disabled><i class="rex-icon fa-solid fa-rotate-left" aria-hidden="true"></i> ' . Ui::t('maps_themes_undo') . '</button>'
    . '<button type="button" class="rex-button" data-variant="quiet" id="vm-te-reset"><i class="rex-icon fa-solid fa-arrows-rotate" aria-hidden="true"></i> ' . Ui::t('maps_themes_reset') . '</button>'
    . '</div>'
    . '<div id="vm-te-msg" aria-live="polite"></div>';

// stacked fields: the column of the form is narrow
$form = str_replace('<div class="rex-field">', '<div class="rex-field" data-layout="vertical">', $form);

$preview = '<div class="vm-te-preview-head">'
    . '<h3 class="vm-te-heading" id="vm-te-preview-title">' . Ui::t('maps_themes_preview') . '</h3>'
    . '<div class="vm-te-preview-tools">'
    . '<div class="rex-button-group" data-size="xs" role="group" aria-label="' . Ui::t('maps_themes_preview_mode') . '">'
    . '<button type="button" class="rex-button vm-te-mode" data-mode="light" aria-pressed="true">' . Ui::t('maps_themes_preview_light') . '</button>'
    . '<button type="button" class="rex-button vm-te-mode" data-mode="dark" aria-pressed="false">' . Ui::t('maps_themes_preview_dark') . '</button>'
    . '</div>'
    . '<div class="rex-button-group" data-size="xs" role="group" aria-label="' . Ui::t('maps_themes_preview_zoom') . '">'
    . '<button type="button" class="rex-button vm-te-zoom" data-zoom="8">' . Ui::t('maps_themes_zoom_region') . '</button>'
    . '<button type="button" class="rex-button vm-te-zoom" data-zoom="12" aria-pressed="true">' . Ui::t('maps_themes_zoom_city') . '</button>'
    . '<button type="button" class="rex-button vm-te-zoom" data-zoom="16">' . Ui::t('maps_themes_zoom_street') . '</button>'
    . '</div></div></div>'
    . '<p class="rex-u-text-muted rex-u-small" id="vm-te-preview-status" aria-live="polite">' . Ui::t('maps_themes_preview_note') . '</p>'
    . '<div id="vm-te-preview-map" class="vm-te-preview-map" role="region" aria-labelledby="vm-te-preview-title"></div>';

$editor = '<div class="rex-grid">'
    . '<div data-span="12 lg:4">' . $form . '</div>'
    . '<div data-span="12 lg:8"><div class="vm-te-preview">' . $preview . '</div></div>'
    . '</div>';

$swatch = static fn (string $land, string $water): string => '<div class="vm-te-card-swatch" aria-hidden="true"><span data-color="' . escape($land) . '"></span><span data-color="' . escape($water) . '"></span></div>';
$button = static fn (string $class, string $theme, string $icon, string $label, array $attrs = []): string => '<button type="button" class="rex-button ' . $class . '" data-size="xs"'
    . Ui::attrs(['data-theme' => $theme] + $attrs) . '><i class="rex-icon ' . $icon . '" aria-hidden="true"></i> ' . $label . '</button>';

// cards of the built-in themes
$cards = '';
foreach (ThemeManager::BUILT_IN_THEME_CHOICES as $key => $label) {
    [$land, $water] = $builtInSwatches[$key] ?? ['#cccccc', '#aaaaaa'];
    $cards .= '<div class="vm-te-card">' . $swatch($land, $water)
        . '<div class="vm-te-card-body"><strong>' . escape($label) . '</strong>'
        . '<span class="rex-u-text-muted rex-u-small">' . Ui::t('maps_themes_builtin_' . $key) . '</span>'
        . '<code>map-style="' . escape($key) . '"</code>'
        . '<div class="vm-te-card-actions">'
        . $button('vm-te-duplicate', $key, 'fa-solid fa-copy', Ui::t('maps_themes_duplicate'), ['data-builtin' => '1', 'aria-label' => Ui::raw('maps_themes_duplicate_named', $label)])
        . $button('vm-te-export-builtin', $key, 'rex-icon-download', Ui::t('maps_themes_export'), ['aria-label' => Ui::raw('maps_themes_export_named', $label)])
        . '</div></div></div>';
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
        $dark = is_string($theme['dark'] ?? null) ? $theme['dark'] : '';
        $name = (string) $name;
        $cards .= '<div class="vm-te-card" data-theme="' . escape($name) . '">'
            . $swatch((string) ($colors['land'] ?? '#cccccc'), (string) ($colors['water'] ?? '#aaaaaa'))
            . '<div class="vm-te-card-body"><strong>' . escape($name) . '</strong>'
            . '<span class="rex-u-text-muted rex-u-small">' . Ui::t('maps_themes_base_style') . ': <strong>' . escape($styles[$base] ?? $base) . '</strong></span>'
            . ('' !== $dark ? '<span class="rex-u-text-muted rex-u-small">' . Ui::t('maps_themes_dark') . ': <strong>' . escape($dark) . '</strong></span>' : '')
            . '<code>map-style="' . escape($name) . '"</code>'
            . '<div class="vm-te-card-actions">'
            . $button('vm-te-load-theme', $name, 'rex-icon-edit', Ui::t('maps_themes_edit'), ['aria-label' => Ui::raw('maps_themes_edit_named', $name)])
            . $button('vm-te-duplicate', $name, 'fa-solid fa-copy', Ui::t('maps_themes_duplicate'), ['aria-label' => Ui::raw('maps_themes_duplicate_named', $name)])
            . $button('vm-te-export-theme', $name, 'rex-icon-download', Ui::t('maps_themes_export'), ['aria-label' => Ui::raw('maps_themes_export_named', $name)])
            . $button('vm-te-delete-theme', $name, 'rex-icon-delete', Ui::t('maps_themes_delete'), ['data-variant' => 'danger', 'data-confirm' => Ui::raw('maps_themes_delete_confirm', $name), 'aria-label' => Ui::raw('maps_themes_delete_named', $name)])
            . '</div></div></div>';
    }
    $themesBody .= '<h3 class="vm-te-heading">' . Ui::t('maps_themes_custom') . '</h3><div class="vm-te-card-grid" id="vm-te-custom-cards">' . $cards . '</div>';
} else {
    $themesBody .= '<p class="rex-u-text-muted">' . Ui::t('maps_themes_none') . '</p>';
}

$themesBody .= '<div class="rex-alert" data-variant="info" role="note"><p><strong>' . Ui::t('maps_themes_usage') . '</strong></p>'
    . '<p>' . Ui::t('maps_themes_usage_1') . '<br><code>&lt;vectormap map-style="mein-theme" center="52.52,13.40" zoom="12"&gt;&lt;/vectormap&gt;</code></p>'
    . '<p>' . Ui::t('maps_themes_usage_2') . '<br><code>&lt;vectormap map-style="bright" theme="mein-theme" center="52.52,13.40" zoom="12"&gt;&lt;/vectormap&gt;</code></p></div>';

$options = ([] !== $customThemes ? '<button type="button" class="rex-button" data-size="sm" id="vm-te-export-all-btn"><i class="rex-icon rex-icon-download" aria-hidden="true"></i> ' . Ui::t('maps_themes_export_all') . '</button> ' : '')
    . '<button type="button" class="rex-button" data-size="sm" id="vm-te-import-btn"><i class="rex-icon fa-solid fa-upload" aria-hidden="true"></i> ' . Ui::t('maps_themes_import') . '</button>'
    . '<input type="file" id="vm-te-import-file" class="rex-u-hidden" accept=".json,application/json" hidden aria-label="' . Ui::t('maps_themes_import') . '">';

echo '<div id="vm-te"' . Ui::attrs([
    'data-action-url' => Url::backendController(ThemeActionApi::getUrlParams()),
    'data-theme-url' => Maps::endpoint('maps_theme'),
    'data-themes' => (string) json_encode((object) $customThemes, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    'data-i18n' => (string) json_encode($i18n, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
]) . '>';
echo Ui::section(Ui::raw('maps_themes_editor'), $editor);
echo Ui::section(Ui::raw('maps_themes_available'), $themesBody, options: $options);
echo '</div>';
