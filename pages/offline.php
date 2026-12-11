<?php

/**
 * Local maps (admins only): PMTiles archives in the data folder – list, preview, delete; assistant for an extract of
 * an area from a Protomaps planet build (assets/build/offline.js, endpoint maps_offline); upload of a ready-made file.
 */

use Klxm\Maps\Api\OfflineApi;
use Klxm\Maps\Backend\Ui;
use Klxm\Maps\Maps;
use Klxm\Maps\Offline;
use Redaxo\Core\Core;
use Redaxo\Core\Filesystem\Url;
use Redaxo\Core\Http\Request;
use Redaxo\Core\Security\CsrfToken;
use Redaxo\Core\Translation\I18n;
use Redaxo\Core\View\Message;

use function Redaxo\Core\View\escape;

if (!Core::requireUser()->admin) {
    echo Message::error(Ui::t('maps_offline_admin_only'));

    return;
}

$csrf = CsrfToken::factory('maps_offline');
$func = Request::request('func', 'string', '');
if ('' !== $func && !$csrf->isValid()) {
    echo Message::error(Ui::t('maps_csrf'));
    $func = '';
}

$size = static fn (int $bytes): string => match (true) {
    $bytes >= 1_073_741_824 => number_format($bytes / 1_073_741_824, 2, ',', '.') . ' GB',
    $bytes >= 1_048_576 => number_format($bytes / 1_048_576, 1, ',', '.') . ' MB',
    default => number_format($bytes / 1024, 0, ',', '.') . ' KB',
};

if ('upload' === $func) {
    $name = strtolower(trim(Request::post('name', 'string', '')));
    $file = $_FILES['file'] ?? null;
    if (!Offline::validName($name)) {
        echo Message::error(Ui::t('maps_offline_invalid_name'));
    } elseif (!is_array($file) || UPLOAD_ERR_OK !== ($file['error'] ?? UPLOAD_ERR_NO_FILE) || !is_uploaded_file((string) $file['tmp_name'])) {
        echo Message::error(Ui::t('maps_offline_upload_failed', $size(Offline::uploadLimit())));
    } elseif (Offline::exists($name) && !Request::post('replace', 'bool', false)) {
        echo Message::error(Ui::t('maps_offline_exists', $name));
    } else {
        try {
            Offline::import((string) $file['tmp_name'], $name);
            echo Message::success(Ui::t('maps_offline_uploaded', $name));
        } catch (Throwable $e) {
            echo Message::error(escape($e->getMessage()));
        }
    }
}
if ('delete' === $func) {
    $name = Request::request('name', 'string', '');
    echo Offline::delete($name) ? Message::success(Ui::t('maps_offline_deleted', $name)) : Message::error(Ui::t('maps_offline_delete_error'));
}

// ------------------------------------------------------------------ archives

$preview = Request::get('preview', 'string', '');
$rows = '';
foreach (Offline::names() as $name) {
    $info = Offline::info($name);
    $extract = $info['extract'];
    $area = '' !== $info['error'] ? '<span class="rex-u-text-danger">' . escape($info['error']) . '</span>'
        : escape(implode(', ', array_map(static fn (float $v): string => number_format($v, 3, '.', ''), $info['bounds'])));
    $rows .= '<tr>'
        . '<td><strong>' . escape($name) . '</strong><br><code>map-style="local:' . escape($name) . '"</code></td>'
        . '<td class="rex-u-nowrap">' . escape($size($info['size'])) . '</td>'
        . '<td class="rex-u-nowrap">' . $info['min_zoom'] . '–' . $info['max_zoom'] . '</td>'
        . '<td>' . $area . (isset($extract['source']) ? '<br><small>' . escape(basename((string) $extract['source'])) . '</small>' : '') . '</td>'
        . '<td class="rex-u-nowrap">' . escape(date('d.m.Y H:i', $info['mtime'])) . '</td>'
        . '<td class="rex-u-nowrap">'
        . '<a class="rex-button" data-size="xs" href="' . Url::currentBackendPage(['preview' => $name]) . '#maps-offline-preview" aria-label="' . Ui::t('maps_offline_for_item', I18n::rawMsg('maps_offline_preview'), $name) . '"><i class="rex-icon fa-solid fa-eye" aria-hidden="true"></i> ' . Ui::t('maps_offline_preview') . '</a> '
        . '<a class="rex-button" data-size="xs" data-variant="danger" href="' . Url::currentBackendPage(['func' => 'delete', 'name' => $name] + $csrf->getUrlParams()) . '" data-confirm="' . Ui::t('maps_offline_delete_confirm', $name) . '" aria-label="' . Ui::t('maps_offline_for_item', I18n::rawMsg('maps_offline_delete'), $name) . '"><i class="rex-icon fa-solid fa-trash" aria-hidden="true"></i> ' . Ui::t('maps_offline_delete') . '</a>'
        . '</td></tr>';
}
if ('' === $rows) {
    $rows = '<tr><td colspan="6" class="rex-u-text-muted">' . Ui::t('maps_offline_empty') . '</td></tr>';
}
$list = '<div class="maps-offline-table"><table class="rex-table">'
    . '<thead><tr><th scope="col">' . Ui::t('maps_offline_col_name') . '</th><th scope="col">' . Ui::t('maps_offline_col_size') . '</th><th scope="col">' . Ui::t('maps_offline_col_zoom')
    . '</th><th scope="col">' . Ui::t('maps_offline_col_area') . '</th><th scope="col">' . Ui::t('maps_offline_col_date') . '</th><th scope="col">' . Ui::t('maps_offline_col_actions') . '</th></tr></thead>'
    . '<tbody>' . $rows . '</tbody></table></div>'
    . Message::info(Ui::t('maps_offline_usage') . ' ' . Ui::t('maps_offline_attribution'));
echo Ui::section(Ui::raw('maps_offline_archives'), $list);

if (Offline::exists($preview)) {
    $info = Offline::info($preview);
    [$w, $s, $e, $n] = $info['bounds'];
    $map = Maps::tag([
        'map-style' => 'local:' . $preview,
        'lat' => ($s + $n) / 2,
        'lng' => ($w + $e) / 2,
        'zoom' => max($info['min_zoom'], min($info['max_zoom'], 11)),
        'height' => 480,
        'fullscreen' => true,
        'aria-label' => Ui::raw('maps_offline_preview_label', $preview),
    ]);
    echo '<div id="maps-offline-preview">' . Ui::section(Ui::raw('maps_offline_preview_label', $preview), $map
        . '<p class="rex-field-note">' . Ui::t('maps_offline_preview_note', $info['min_zoom'], $info['max_zoom']) . '</p>') . '</div>';
}

// ------------------------------------------------------------------ assistant

$sources = [];
foreach (Offline::builds() as $file => $url) {
    $sources[$url] = Ui::raw('maps_offline_source_build', substr($file, 6, 2) . '.' . substr($file, 4, 2) . '.' . substr($file, 0, 4));
}
foreach (Offline::names() as $name) {
    $sources['local:' . $name] = Ui::raw('maps_offline_source_local', $name);
}
$sources['custom'] = Ui::raw('maps_offline_source_custom');

$zooms = [];
for ($z = 0; $z <= 15; ++$z) {
    $zooms[(string) $z] = (string) $z;
}
$job = Offline::job();
$texts = [];
foreach (['plan', 'review', 'review_too_large', 'fetch', 'write', 'done', 'error', 'cancelled', 'busy', 'none', 'search_none', 'bbox_invalid',
    'name_invalid', 'request_failed'] as $k) {
    $texts[$k] = I18n::rawMsg('maps_offline_js_' . $k);
}
$bbox = [6.70, 51.38, 6.83, 51.47];
$number = static fn (string $key, float $value, string $label, float $limit): string => Ui::field($label,
    Ui::input($key, number_format($value, 4, '.', ''), 'maps-offline-' . $key, ['type' => 'number', 'step' => 'any', 'min' => -$limit, 'max' => $limit, 'required' => true, 'data-offline-bbox' => $key]),
    'maps-offline-' . $key);

$assistant = '<form id="maps-offline-assistant" novalidate' . Ui::attrs([
    'data-action-url' => Url::backendController(OfflineApi::getUrlParams()),
    'data-i18n' => (string) json_encode($texts, JSON_UNESCAPED_UNICODE),
    'data-status' => (string) json_encode(Offline::jobStatus($job), JSON_UNESCAPED_UNICODE),
    'data-reload-url' => Url::currentBackendPage(),
]) . '>'
    . '<div class="rex-grid" data-columns="2"><div>'
    . Ui::field(Ui::t('maps_offline_name'), Ui::input('name', '', 'maps-offline-name', ['pattern' => '[a-z0-9][a-z0-9_\-]{0,59}', 'required' => true, 'maxlength' => 60, 'autocomplete' => 'off', 'spellcheck' => 'false']), 'maps-offline-name', Ui::t('maps_offline_name_note'))
    . Ui::field(Ui::t('maps_offline_source'), Ui::select('source', $sources, (string) array_key_first($sources), 'maps-offline-source'), 'maps-offline-source', Ui::t('maps_offline_source_note'))
    . '<div data-offline-custom hidden>' . Ui::field(Ui::t('maps_offline_source_url'), Ui::input('source_url', '', 'maps-offline-source-url', ['type' => 'url', 'placeholder' => 'https://example.org/planet.pmtiles']), 'maps-offline-source-url') . '</div>'
    . Ui::field(Ui::t('maps_offline_search'), '<div class="rex-input-group"><input class="rex-input" type="search" id="maps-offline-search" autocomplete="off"><span class="rex-input-group-actions"><button type="button" class="rex-button" data-offline-search>' . Ui::t('maps_offline_search_button') . '</button></span></div>', 'maps-offline-search', Ui::t('maps_offline_search_note'))
    . '<fieldset class="maps-offline-bbox"><legend>' . Ui::t('maps_offline_bbox') . '</legend><div class="rex-grid" data-columns="2">'
    . '<div>' . $number('west', $bbox[0], Ui::t('maps_offline_west'), 180) . '</div><div>' . $number('east', $bbox[2], Ui::t('maps_offline_east'), 180) . '</div>'
    . '<div>' . $number('south', $bbox[1], Ui::t('maps_offline_south'), 85.0511) . '</div><div>' . $number('north', $bbox[3], Ui::t('maps_offline_north'), 85.0511) . '</div>'
    . '</div><p><button type="button" class="rex-button" data-offline-from-map><i class="rex-icon fa-solid fa-crop-simple" aria-hidden="true"></i> ' . Ui::t('maps_offline_from_map') . '</button></p></fieldset>'
    . '<div class="rex-grid" data-columns="2"><div>' . Ui::field(Ui::t('maps_offline_min_zoom'), Ui::select('min_zoom', $zooms, '0', 'maps-offline-min-zoom'), 'maps-offline-min-zoom')
    . '</div><div>' . Ui::field(Ui::t('maps_offline_max_zoom'), Ui::select('max_zoom', $zooms, '14', 'maps-offline-max-zoom'), 'maps-offline-max-zoom', Ui::t('maps_offline_max_zoom_note')) . '</div></div>'
    . '</div><div>'
    . Maps::tag(['class' => 'maps-offline-map', 'center' => '51.425,6.765', 'zoom' => 10, 'height' => 420, 'aria-label' => Ui::raw('maps_offline_map_label')])
    . '<p class="rex-field-note">' . Ui::t('maps_offline_map_note') . '</p>'
    . '</div></div>'
    . '<div class="rex-button-toolbar">'
    . '<button type="submit" class="rex-button" data-variant="primary" data-offline-start><i class="rex-icon fa-solid fa-magnifying-glass-chart" aria-hidden="true"></i> ' . Ui::t('maps_offline_check') . '</button>'
    . '<button type="button" class="rex-button" data-variant="primary" data-offline-confirm hidden><i class="rex-icon fa-solid fa-download" aria-hidden="true"></i> ' . Ui::t('maps_offline_download') . '</button>'
    . '<button type="button" class="rex-button" data-variant="danger" data-offline-cancel hidden><i class="rex-icon fa-solid fa-xmark" aria-hidden="true"></i> ' . Ui::t('maps_offline_cancel') . '</button>'
    . '</div>'
    . '<div class="maps-offline-status" data-offline-panel hidden><progress max="1" value="0" data-offline-progress aria-labelledby="maps-offline-status-text"></progress>'
    . '<p id="maps-offline-status-text" role="status" aria-live="polite" data-offline-text></p></div>'
    . '</form>'
    . Message::info(Ui::t('maps_offline_assistant_note', $size(Offline::maxBytes())));
echo Ui::section(Ui::raw('maps_offline_assistant'), $assistant);

// ------------------------------------------------------------------ upload

$upload = '<form method="post" enctype="multipart/form-data" action="' . Url::currentBackendPage() . '">' . $csrf->getHiddenField()
    . '<input type="hidden" name="func" value="upload">'
    . Ui::field(Ui::t('maps_offline_name'), Ui::input('name', '', 'maps-offline-upload-name', ['pattern' => '[a-z0-9][a-z0-9_\-]{0,59}', 'required' => true, 'maxlength' => 60, 'autocomplete' => 'off']), 'maps-offline-upload-name', Ui::t('maps_offline_name_note'))
    . Ui::field(Ui::t('maps_offline_file'), '<input class="rex-input" type="file" id="maps-offline-file" name="file" accept=".pmtiles" required>', 'maps-offline-file', Ui::t('maps_offline_file_note', $size(Offline::uploadLimit())))
    . Ui::field('', Ui::check('replace', false, Ui::t('maps_offline_replace')))
    . '<p>' . Ui::button('<i class="rex-icon fa-solid fa-upload" aria-hidden="true"></i> ' . Ui::t('maps_offline_upload'), 'primary') . '</p>'
    . '</form>'
    . Message::info(Ui::t('maps_offline_sftp_note') . ' <code>' . escape(Offline::dir()) . '</code>');
echo Ui::section(Ui::raw('maps_offline_upload_title'), $upload);
