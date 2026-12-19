<?php

/**
 * Regions: groups of regions made of boundaries (cities, counties, states, countries) – list and editor. The editor
 * (assets/build/regions-editor.js) gets its data via data attributes of #vm-region-group-builder.
 */

use Klxm\Maps\Backend\Ui;
use Klxm\Maps\Maps;
use Klxm\Maps\MapsAddon;
use Klxm\Maps\MapsProxySource;
use Klxm\Maps\RegionGroupManager;
use Redaxo\Core\Core;
use Redaxo\Core\Filesystem\Url;
use Redaxo\Core\Http\Request;
use Redaxo\Core\Security\CsrfToken;
use Redaxo\Core\Translation\I18n;
use Redaxo\Core\View\Message;

use function Redaxo\Core\View\escape;

$csrf = CsrfToken::factory('maps_regions');
$func = Request::request('func', 'string', '');
$mayEdit = Core::requireUser()->hasPerm(MapsAddon::PERM);

if ('save' === $func && $mayEdit) {
    if (!$csrf->isValid()) {
        echo Message::error(Ui::t('maps_csrf'));
    } else {
        $groupKey = RegionGroupManager::sanitizeKey(Request::post('group_key', 'string', ''));
        $payload = json_decode(trim(Request::post('payload_json', 'string', '')), true);
        if ('' === $groupKey) {
            echo Message::error(Ui::t('maps_regions_missing_key'));
        } elseif (RegionGroupManager::save($groupKey, trim(Request::post('group_name', 'string', '')), is_array($payload) ? $payload : ['regions' => []])) {
            echo Message::success(Ui::t('maps_regions_saved'));
        } else {
            echo Message::error(Ui::t('maps_regions_error'));
        }
    }
}

if ('delete' === $func && $mayEdit) {
    $key = RegionGroupManager::sanitizeKey(Request::request('key', 'string', ''));
    if (!$csrf->isValid()) {
        echo Message::error(Ui::t('maps_csrf'));
    } elseif ('' !== $key && RegionGroupManager::delete($key)) {
        echo Message::success(Ui::t('maps_regions_deleted'));
    } else {
        echo Message::error(Ui::t('maps_regions_error'));
    }
}

$editKey = RegionGroupManager::sanitizeKey(Request::request('edit', 'string', ''));
$editGroup = '' !== $editKey ? RegionGroupManager::get($editKey) : null;
$showForm = null !== $editGroup || 1 === Request::request('add', 'int', 0);

/** Texts of the editor (regions-editor.js) */
$jsKeys = ['region', 'region_area', 'region_delete', 'name', 'name_placeholder', 'label', 'label_placeholder', 'key', 'key_placeholder',
    'color', 'color_placeholder', 'color_pick', 'url', 'url_placeholder', 'info', 'info_placeholder', 'search', 'search_placeholder',
    'countrycodes', 'countrycodes_placeholder', 'search_start', 'search_hint', 'searching', 'add_boundary', 'large_area', 'place',
    'col_area', 'col_label', 'col_style', 'col_size', 'col_active', 'col_link', 'col_info', 'city_label_placeholder', 'city_active',
    'city_url_placeholder', 'city_info_placeholder', 'remove', 'no_cities', 'rows_limited', 'show_all', 'no_regions', 'level_country',
    'level_state', 'level_county', 'level_city', 'stat_regions', 'stat_cities', 'preview_paused', 'preview_paused_large', 'preview_enable',
    'preview_geojson_paused', 'preview_truncated', 'loading', 'loading_group', 'load_failed', 'area', 'region_prefix', 'open_link',
    'too_large', 'boundary_failed', 'no_polygon', 'copied', 'copy_failed', 'for_item', 'col_actions', 'cities_label', 'results_label',
    'search_none', 'search_too_short', 'boundary_loading', 'boundary_added', 'already_added', 'region_added', 'region_removed',
    'city_removed', 'loaded'];
$i18n = [];
foreach ($jsKeys as $k) {
    $i18n[$k] = I18n::rawMsg('maps_regions_js_' . $k);
}

if ($showForm) {
    $currentKey = (string) ($editGroup['key'] ?? '');
    $currentName = (string) ($editGroup['name'] ?? '');
    $initialPayload = [
        // geometries of an existing group are loaded by the editor (endpoint maps_regions, action=get), the page stays small
        'description' => '',
        'colors' => $editGroup['payload']['colors'] ?? null,
        'optimize' => $editGroup['payload']['optimize'] ?? null,
        'regions' => [],
    ];

    // one colour: picker, free text (hex, rgba, hsl) and opacity in percent, grouped under the visible label
    $color = static fn (string $id, string $label, string $value, int $opacity): string => '<div class="vm-rg-color" role="group" aria-labelledby="vm-color-' . $id . '-label">'
        . '<label class="vm-rg-color-label" id="vm-color-' . $id . '-label" for="vm-color-' . $id . '">' . escape($label) . '</label>'
        . '<div class="vm-rg-color-controls">'
        . '<input type="color" class="vm-rg-swatch" id="vm-color-' . $id . '-picker" value="' . escape($value) . '" aria-label="' . Ui::t('maps_regions_js_for_item', I18n::rawMsg('maps_regions_js_color_pick'), $label) . '">'
        . '<input type="text" class="rex-input" id="vm-color-' . $id . '" value="' . escape($value) . '" spellcheck="false" autocomplete="off">'
        . '<input type="number" class="rex-input vm-rg-opacity" id="vm-opacity-' . $id . '" min="0" max="100" step="1" value="' . $opacity . '" aria-label="' . Ui::t('maps_regions_js_for_item', I18n::rawMsg('maps_regions_opacity'), $label) . '">'
        . '<span class="rex-u-text-muted" aria-hidden="true">%</span>'
        . '</div></div>';

    $group = '<p><a class="rex-button" href="' . Url::currentBackendPage() . '"><i class="rex-icon fa-solid fa-arrow-left" aria-hidden="true"></i> ' . Ui::t('maps_regions_back') . '</a></p>'
        . Ui::field(Ui::t('maps_regions_group_key'), Ui::input('group_key', $currentKey, 'vm-group-key', ['required' => true, 'placeholder' => 'regionen-deutschland', 'pattern' => '[a-z0-9_\-]+']), 'vm-group-key', Ui::t('maps_regions_group_key_note'))
        . Ui::field(Ui::t('maps_regions_group_name'), Ui::input('group_name', $currentName, 'vm-group-name', ['required' => true, 'placeholder' => I18n::rawMsg('maps_regions_group_name_placeholder')]), 'vm-group-name')
        . Ui::field(Ui::t('maps_regions_description'), '<textarea class="rex-input" id="vm-group-description" rows="3" placeholder="' . Ui::t('maps_regions_description_placeholder') . '"></textarea>', 'vm-group-description')
        . Ui::field(Ui::t('maps_regions_colors'),
            '<div class="vm-rg-colors">' . $color('active', I18n::rawMsg('maps_regions_color_active'), '#2f855a', 42) . $color('inactive', I18n::rawMsg('maps_regions_color_inactive'), '#9ca3af', 15) . '</div>'
            . '<div class="vm-rg-colors">' . $color('country', I18n::rawMsg('maps_regions_js_level_country'), '#0f766e', 42) . $color('state', I18n::rawMsg('maps_regions_js_level_state'), '#2563eb', 42)
            . $color('county', I18n::rawMsg('maps_regions_js_level_county'), '#f59e0b', 42) . $color('city', I18n::rawMsg('maps_regions_js_level_city'), '#2f855a', 42) . '</div>',
            '', Ui::t('maps_regions_colors_note'))
        . Ui::field(Ui::t('maps_regions_optimize'),
            '<div class="rex-check"><label><input type="checkbox" id="vm-optimize-enabled"> ' . Ui::t('maps_regions_optimize_option') . '</label></div>'
            . '<div class="vm-rg-precision"><label for="vm-optimize-precision">' . Ui::t('maps_regions_precision') . '</label>'
            . '<input type="number" class="rex-input" id="vm-optimize-precision" min="4" max="7" step="1" value="6"></div>',
            '', Ui::t('maps_regions_optimize_note'));

    $builder = '<div id="vm-region-group-builder"' . Ui::attrs([
        'data-initial-payload' => (string) json_encode($initialPayload, JSON_UNESCAPED_UNICODE),
        'data-initial-group-key' => $currentKey,
        'data-proxy-url' => Maps::endpoint('proxy', ['source' => MapsProxySource::NAME]),
        'data-regions-api-url' => Maps::endpoint('maps_regions'),
        'data-i18n' => (string) json_encode($i18n, JSON_UNESCAPED_UNICODE),
    ]) . '>'
        . '<div class="rex-grid">'
        . '<div data-span="lg:7"><div id="vm-region-list"></div>'
        . '<p><button type="button" class="rex-button" id="vm-add-region"><i class="rex-icon fa-solid fa-plus" aria-hidden="true"></i> ' . Ui::t('maps_regions_add_region') . '</button></p></div>'
        . '<div data-span="lg:5"><div class="vm-rg-preview">'
        . '<div id="vm-builder-map" class="vm-rg-map" role="region" aria-label="' . Ui::t('maps_regions_preview_label') . '"></div>'
        . '<p class="vm-rg-stats"><span class="rex-badge" id="vm-stat-regions"></span> <span class="rex-badge" id="vm-stat-cities"></span> <span class="rex-badge" id="vm-stat-area"></span></p>'
        . '</div></div>'
        . '</div>'
        // status messages of the editor for screen readers (search, loading, added/removed)
        . '<p class="rex-u-visually-hidden" id="vm-rg-status" role="status" aria-live="polite" aria-atomic="true"></p>'
        . '<details class="vm-rg-geojson-details" id="vm-rg-geojson-details">'
        . '<summary>' . Ui::t('maps_regions_geojson_summary') . '</summary>'
        . '<label class="rex-u-visually-hidden" for="vm-generated-geojson">' . Ui::t('maps_regions_geojson_label') . '</label>'
        . '<textarea class="rex-input vm-rg-geojson" id="vm-generated-geojson" rows="12" readonly spellcheck="false" aria-describedby="vm-rg-geojson-note"></textarea>'
        . '<p class="rex-u-text-muted rex-u-small" id="vm-rg-geojson-note">' . Ui::t('maps_regions_geojson_note') . '</p>'
        . '</details>'
        . '</div>';

    $title = '' !== $currentKey ? Ui::raw('maps_regions_edit', '' !== $currentName ? $currentName : $currentKey) : Ui::raw('maps_regions_new');
    echo '<form method="post" id="vm-region-group-form" action="' . Url::currentBackendPage(['func' => 'save']) . '">'
        . $csrf->getHiddenField()
        . '<input type="hidden" name="payload_json" id="vm-group-payload" value="">'
        . Ui::section($title, $group)
        . Ui::section(Ui::raw('maps_regions_builder'), $builder)
        . '<p>' . Ui::button('<i class="rex-icon fa-solid fa-floppy-disk" aria-hidden="true"></i> ' . Ui::t('maps_regions_save'), 'primary') . '</p>'
        . '</form>';

    return;
}

$rows = '';
foreach (RegionGroupManager::all() as $group) {
    $key = (string) ($group['key'] ?? '');
    if ('' === $key) {
        continue;
    }
    $name = (string) ($group['name'] ?? $key);
    $geojsonUrl = Maps::endpoint('maps_regions', ['action' => 'geojson', 'key' => $key]);
    $usageHtml = '<vectormap center="51.2,7.3" zoom="8" height="520" geojson="' . $geojsonUrl . '"></vectormap>';
    $usagePhp = "<?= \\Klxm\\Maps\\Maps::map()->center(51.2, 7.3)->zoom(8)->height(520)->regions('" . $key . "') ?>";
    $copy = static fn (string $text, string $label): string => '<div class="vm-rg-usage"><code>' . escape($text) . '</code>'
        . '<button type="button" class="rex-button" data-size="xs" data-maps-copy="' . escape($text) . '" title="' . escape($label) . '" aria-label="' . escape($label) . '"><i class="rex-icon fa-regular fa-copy" aria-hidden="true"></i></button></div>';

    $rows .= '<tr>'
        . '<td><strong>' . escape($name) . '</strong><br><code>' . escape($key) . '</code></td>'
        . '<td>' . (int) ($group['region_count'] ?? 0) . '</td>'
        . '<td>' . (int) ($group['city_count'] ?? 0) . '</td>'
        . '<td class="rex-u-nowrap">' . escape(number_format((float) ($group['area_total_km2'] ?? 0), 2, ',', '.')) . ' km²</td>'
        . '<td>' . escape((string) ($group['updated_at'] ?? '')) . '</td>'
        . '<td class="vm-rg-usage-cell">' . $copy($usageHtml, Ui::raw('maps_regions_js_for_item', I18n::rawMsg('maps_regions_copy_html'), $name)) . $copy($usagePhp, Ui::raw('maps_regions_js_for_item', I18n::rawMsg('maps_regions_copy_php'), $name)) . '</td>'
        . '<td class="rex-u-nowrap">'
        . '<a class="rex-button" data-size="xs" href="' . Url::currentBackendPage(['edit' => $key]) . '" aria-label="' . Ui::t('maps_regions_js_for_item', I18n::rawMsg('maps_regions_edit_button'), $name) . '"><i class="rex-icon fa-solid fa-pen" aria-hidden="true"></i> ' . Ui::t('maps_regions_edit_button') . '</a> '
        . '<a class="rex-button" data-size="xs" data-variant="danger" href="' . Url::currentBackendPage(['func' => 'delete', 'key' => $key] + $csrf->getUrlParams()) . '" data-confirm="' . Ui::t('maps_regions_delete_confirm', $name) . '" aria-label="' . Ui::t('maps_regions_js_for_item', I18n::rawMsg('maps_regions_delete_button'), $name) . '"><i class="rex-icon fa-solid fa-trash" aria-hidden="true"></i> ' . Ui::t('maps_regions_delete_button') . '</a>'
        . '</td></tr>';
}
if ('' === $rows) {
    $rows = '<tr><td colspan="7" class="rex-u-text-muted">' . Ui::t('maps_regions_empty') . '</td></tr>';
}

$list = '<p><a class="rex-button" data-variant="primary" href="' . Url::currentBackendPage(['add' => 1]) . '"><i class="rex-icon fa-solid fa-plus" aria-hidden="true"></i> ' . Ui::t('maps_regions_new') . '</a></p>'
    . '<div class="vm-rg-table-wrap"><table class="rex-table" data-hover>'
    . '<thead><tr><th scope="col">' . Ui::t('maps_regions_col_group') . '</th><th scope="col">' . Ui::t('maps_regions_col_regions') . '</th><th scope="col">' . Ui::t('maps_regions_col_cities') . '</th><th scope="col">'
    . Ui::t('maps_regions_col_area') . '</th><th scope="col">' . Ui::t('maps_regions_col_updated') . '</th><th scope="col">' . Ui::t('maps_regions_col_usage') . '</th><th scope="col">' . Ui::t('maps_regions_col_actions') . '</th></tr></thead>'
    . '<tbody>' . $rows . '</tbody></table></div>'
    // feedback of the copy buttons for screen readers
    . '<p class="rex-u-visually-hidden" id="vm-rg-copy-status" role="status" aria-live="polite"' . Ui::attrs([
        'data-i18n' => (string) json_encode(['copied' => I18n::rawMsg('maps_regions_js_copied'), 'copy_failed' => I18n::rawMsg('maps_regions_js_copy_failed')], JSON_UNESCAPED_UNICODE),
    ]) . '></p>'
    . Message::info(Ui::t('maps_regions_hint'));

echo Ui::section(Ui::raw('maps_regions_groups'), $list);
