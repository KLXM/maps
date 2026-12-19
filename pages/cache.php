<?php

/**
 * Cache of the source "maps" of the central proxy (admins only): size, clean up, clear; pre-filling of areas (setting
 * cache_warm_areas). Without the browser: cronjob proxy_cleanup and console proxy:clean maps (klxm/proxy), cronjob
 * maps_cache_warm and console maps:cache:warm.
 */

use Klxm\Maps\Backend\Ui;
use Klxm\Maps\Cache\TileMath;
use Klxm\Maps\Cache\TileWarmer;
use Klxm\Maps\Cache\WarmArea;
use Klxm\Maps\Form\StyleChoices;
use Klxm\Maps\MapsAddon;
use Klxm\Maps\MapsProxySource;
use Klxm\Maps\RegionGroupManager;
use Klxm\Maps\Settings;
use Redaxo\Core\Core;
use Redaxo\Core\Http\Request;
use Redaxo\Core\Security\CsrfToken;
use Klxm\Proxy\Proxy;
use Redaxo\Core\View\Message;

use function Redaxo\Core\View\escape;

if (!Core::requireUser()->admin) {
    echo Message::error(Ui::t('maps_cache_admin_only'));

    return;
}

$addon = MapsAddon::instance();
$csrf = CsrfToken::factory('maps_cache');
$fixed = MapsAddon::fixedSettings();
$func = Request::post('func', 'string', '');
$message = '';

/** Time budget of one pre-fill run in the browser (seconds); a new click continues */
$warmSeconds = 20.0;

if ('' !== $func && !$csrf->isValid()) {
    echo Message::error(Ui::t('maps_csrf'));
    $func = '';
}
if ('' !== $func) {
    // long running actions must not lock the session of the user
    session_write_close();
}

$areas = (array) $addon->setting('cache_warm_areas');
$saveAreas = static function (array $list) use ($addon): void {
    $addon->setConfig('cache_warm_areas', WarmArea::cleanList(array_values($list)));
};
$warmMessage = static function (WarmArea $area, array $r): string {
    $counts = Ui::t('maps_cache_warm_result', $area->name, $r['fetched'], $r['cached'], $r['failed'], $r['total']);
    if ('' !== $r['error']) {
        return Message::error($counts . ' ' . Ui::t('maps_cache_warm_error_' . $r['error']));
    }

    return $r['done'] ? Message::success($counts) : Message::warning($counts . ' ' . Ui::t('maps_cache_warm_partial'));
};

switch ($func) {
    case 'clean':
        $d = Proxy::clean(MapsProxySource::NAME);
        $message = Message::success(Ui::t('maps_cache_cleaned', $d['files'], Ui::bytes($d['bytes'])));
        break;

    case 'clear':
        $message = Proxy::clear(MapsProxySource::NAME) ? Message::success(Ui::t('maps_cache_cleared')) : Message::error(Ui::t('maps_cache_clear_error'));
        break;

    case 'save_cleanup':
        $in = (array) Request::post('s', 'array', []);
        $values = Settings::clean(['cache_max_age' => (string) ($in['cache_max_age'] ?? ''), 'cache_max_size' => (string) ($in['cache_max_size'] ?? '')]);
        foreach (array_diff_key($values, $fixed) as $k => $v) {
            $addon->setConfig($k, $v);
        }
        $message = Message::success(Ui::t('maps_settings_saved'));
        break;

    case 'add_area':
    case 'warm_once':
        $in = (array) Request::post('a', 'array', []);
        $bbox = (string) ($in['bbox'] ?? '');
        $region = RegionGroupManager::sanitizeKey((string) ($in['region'] ?? ''));
        if ('' !== $region) {
            $box = TileMath::bboxOfGeoJson(RegionGroupManager::get($region)['geojson'] ?? null);
            $bbox = null === $box ? '' : implode(',', array_map(static fn (float $v): string => (string) round($v, 5), $box));
        }
        $area = WarmArea::fromArray(['name' => (string) ($in['name'] ?? ''), 'bbox' => $bbox, 'minzoom' => $in['minzoom'] ?? 0, 'maxzoom' => $in['maxzoom'] ?? 14, 'style' => (string) ($in['style'] ?? '')]);
        if (null === $area) {
            $message = Message::error(Ui::t('maps_cache_area_invalid'));
            break;
        }
        if ($area->tileCount() > WarmArea::MAX_TILES) {
            $message = Message::error(Ui::t('maps_cache_warm_error_too_many') . ' (' . Ui::t('maps_cache_area_tiles', number_format($area->tileCount(), 0, ',', '.')) . ')');
            break;
        }
        if ('warm_once' === $func) {
            $message = $warmMessage($area, TileWarmer::warm($area, $warmSeconds));
            break;
        }
        if (isset($fixed['cache_warm_areas'])) {
            break;
        }
        $areas[] = $area->toArray();
        $saveAreas($areas);
        $message = Message::success(Ui::t('maps_cache_area_added', $area->name));
        break;

    case 'warm':
    case 'delete_area':
        $index = Request::post('index', 'int', -1);
        $area = isset($areas[$index]) && is_array($areas[$index]) ? WarmArea::fromArray($areas[$index]) : null;
        if (null === $area) {
            break;
        }
        if ('warm' === $func) {
            $message = $warmMessage($area, TileWarmer::warm($area, $warmSeconds));
        } elseif (!isset($fixed['cache_warm_areas'])) {
            unset($areas[$index]);
            $saveAreas($areas);
            $message = Message::success(Ui::t('maps_cache_area_deleted', $area->name));
        }
        break;
}
$areas = (array) $addon->setting('cache_warm_areas');
echo $message;

// ---------- content ----------
$stats = Proxy::stats(MapsProxySource::NAME);
$dl = '<table class="rex-table"><tbody>'
    . '<tr><th scope="row">' . Ui::t('maps_cache_files') . '</th><td>' . escape(number_format($stats['files'], 0, ',', '.')) . '</td></tr>'
    . '<tr><th scope="row">' . Ui::t('maps_cache_bytes') . '</th><td>' . escape(Ui::bytes($stats['bytes'])) . '</td></tr>'
    . '<tr><th scope="row">' . Ui::t('maps_cache_oldest') . '</th><td>' . (null === $stats['oldest'] ? '–' : escape(date('d.m.Y H:i', $stats['oldest']))) . '</td></tr>'
    . '</tbody></table>';
$buttons = '<div class="rex-button-toolbar">'
    . Ui::form($csrf, 'clean', Ui::button('<i class="rex-icon fa-solid fa-broom" aria-hidden="true"></i> ' . Ui::t('maps_cache_clean')))
    . Ui::form($csrf, 'clear', Ui::button('<i class="rex-icon fa-solid fa-trash" aria-hidden="true"></i> ' . Ui::t('maps_cache_clear'), 'danger', ['data-confirm' => Ui::raw('maps_cache_clear_confirm')]))
    . '</div>';
echo Ui::section(Ui::raw('maps_cache_content'), '<p>' . Ui::t('maps_cache_intro') . '</p>' . $dl . $buttons);

// ---------- clean up ----------
$disabled = static fn (string $k): bool => array_key_exists($k, $fixed);
$note = static fn (string $k, string $text): string => $text . (array_key_exists($k, $fixed) ? ' ' . Ui::t('maps_fixed_in_code') : '');
$cleanup = Ui::field(Ui::t('maps_cache_max_age'),
    Ui::input('s[cache_max_age]', (string) $addon->setting('cache_max_age'), 'maps-cache-max-age', ['type' => 'number', 'min' => 1, 'max' => 3650, 'disabled' => $disabled('cache_max_age')]),
    'maps-cache-max-age', $note('cache_max_age', Ui::t('maps_cache_max_age_notice')))
    . Ui::field(Ui::t('maps_cache_max_size'),
        Ui::input('s[cache_max_size]', (string) $addon->setting('cache_max_size'), 'maps-cache-max-size', ['type' => 'number', 'min' => 0, 'max' => 1000000, 'disabled' => $disabled('cache_max_size')]),
        'maps-cache-max-size', $note('cache_max_size', Ui::t('maps_cache_max_size_notice')))
    . '<p class="rex-field-note">' . Ui::t('maps_cache_cleanup_cron') . '</p>'
    . '<p>' . Ui::button(Ui::t('maps_save'), 'primary') . '</p>';
echo Ui::form($csrf, 'save_cleanup', Ui::section(Ui::raw('maps_cache_cleanup'), $cleanup));

// ---------- pre-fill ----------
$areasFixed = isset($fixed['cache_warm_areas']);
$rows = '';
foreach ($areas as $index => $data) {
    $area = is_array($data) ? WarmArea::fromArray($data) : null;
    if (null === $area) {
        continue;
    }
    $hidden = '<input type="hidden" name="index" value="' . (int) $index . '">';
    $rows .= '<tr><td><strong>' . escape($area->name) . '</strong><br><code>' . escape(implode(', ', $area->bbox)) . '</code></td>'
        . '<td>' . $area->minZoom . '–' . $area->maxZoom . '</td>'
        . '<td>' . escape('' !== $area->style ? $area->style : Ui::raw('maps_cache_area_default_style')) . '</td>'
        . '<td>' . escape(number_format($area->tileCount(), 0, ',', '.')) . '</td>'
        . '<td><div class="rex-button-toolbar">'
        . Ui::form($csrf, 'warm', $hidden . Ui::button('<i class="rex-icon fa-solid fa-download" aria-hidden="true"></i> ' . Ui::t('maps_cache_warm_now'), '', ['data-size' => 'sm', 'aria-label' => Ui::raw('maps_cache_warm_now') . ': ' . $area->name]))
        . ($areasFixed ? '' : Ui::form($csrf, 'delete_area', $hidden . Ui::button('<i class="rex-icon fa-solid fa-trash" aria-hidden="true"></i>', 'danger', ['data-size' => 'sm', 'title' => Ui::raw('maps_cache_area_delete'), 'aria-label' => Ui::raw('maps_cache_area_delete') . ': ' . $area->name, 'data-confirm' => Ui::raw('maps_cache_area_delete_confirm', $area->name)])))
        . '</div></td></tr>';
}
$table = '<table class="rex-table"><thead><tr>'
    . '<th scope="col">' . Ui::t('maps_cache_area') . '</th><th scope="col">' . Ui::t('maps_cache_area_zoom') . '</th>'
    . '<th scope="col">' . Ui::t('maps_cache_area_style') . '</th><th scope="col">' . Ui::t('maps_cache_area_tile_count') . '</th>'
    . '<th scope="col"><span class="rex-u-visually-hidden">' . Ui::t('maps_cache_actions') . '</span></th>'
    . '</tr></thead><tbody>' . ('' !== $rows ? $rows : '<tr><td colspan="5">' . Ui::t('maps_cache_areas_none') . '</td></tr>') . '</tbody></table>';

$regions = ['' => Ui::raw('maps_cache_area_region_none')];
foreach (RegionGroupManager::all() as $group) {
    if (is_array($group) && isset($group['key'])) {
        $regions[(string) $group['key']] = (string) ($group['name'] ?? $group['key']);
    }
}
$styles = ['' => Ui::raw('maps_cache_area_default_style')] + array_diff_key(new StyleChoices()->choices(), ['' => 1, 'satellite' => 1]);
$form = Ui::field(Ui::t('maps_cache_area_name'), Ui::input('a[name]', '', 'maps-area-name', ['maxlength' => 80]), 'maps-area-name')
    . Ui::field(Ui::t('maps_cache_area_bbox'), Ui::input('a[bbox]', '', 'maps-area-bbox', ['placeholder' => '6.62, 51.33, 6.93, 51.56', 'spellcheck' => 'false', 'autocomplete' => 'off']), 'maps-area-bbox', Ui::t('maps_cache_area_bbox_notice'))
    . (count($regions) > 1 ? Ui::field(Ui::t('maps_cache_area_region'), Ui::select('a[region]', $regions, '', 'maps-area-region'), 'maps-area-region', Ui::t('maps_cache_area_region_notice')) : '')
    . Ui::field(Ui::t('maps_cache_area_minzoom'), Ui::input('a[minzoom]', '10', 'maps-area-minzoom', ['type' => 'number', 'min' => 0, 'max' => TileMath::MAX_ZOOM]), 'maps-area-minzoom')
    . Ui::field(Ui::t('maps_cache_area_maxzoom'), Ui::input('a[maxzoom]', '14', 'maps-area-maxzoom', ['type' => 'number', 'min' => 0, 'max' => TileMath::MAX_ZOOM]), 'maps-area-maxzoom')
    . Ui::field(Ui::t('maps_cache_area_style'), Ui::select('a[style]', $styles, '', 'maps-area-style'), 'maps-area-style')
    . '<p class="rex-field-note">' . Ui::t('maps_cache_warm_notice', number_format(WarmArea::MAX_TILES, 0, ',', '.')) . '</p>'
    . '<div class="rex-button-toolbar">'
    . ($areasFixed ? '' : Ui::button('<i class="rex-icon fa-solid fa-plus" aria-hidden="true"></i> ' . Ui::t('maps_cache_area_add'), 'primary'))
    . Ui::button('<i class="rex-icon fa-solid fa-download" aria-hidden="true"></i> ' . Ui::t('maps_cache_warm_once'), '', ['name' => 'func', 'value' => 'warm_once'])
    . '</div>';

echo Ui::section(Ui::raw('maps_cache_warm'), '<p>' . Ui::t('maps_cache_warm_intro') . '</p>' . $table
    . ($areasFixed ? '<p class="rex-field-note">' . Ui::t('maps_fixed_in_code') . '</p>' : ''))
    . Ui::form($csrf, 'add_area', Ui::section(Ui::raw('maps_cache_area_new'), $form));
