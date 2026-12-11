<?php

/**
 * Playground: one live map with controls (core form markup), the generated code for HTML, the PHP builder, YForm and
 * core modules next to it; below fixed examples with copyable code. The behaviour lives in assets/build/playground.js
 * (CSP: no inline scripts, no style attributes).
 */

use Klxm\Maps\Backend\Ui;
use Klxm\Maps\Maps;
use Redaxo\Core\Translation\I18n;
use Redaxo\Core\View\Component\Icon;
use Redaxo\Core\View\Component\IconName;

use function Redaxo\Core\View\escape;

$copy = static fn (string $id): string => '<clipboard-copy for="' . escape($id) . '" class="rex-button" data-size="sm">'
    . new Icon(IconName::Duplicate)->render() . ' ' . I18n::msg('copy_to_clipboard') . '</clipboard-copy>';

/** Code box: title, copy button, <pre> with the code */
$codeBox = static fn (string $id, string $title, string $code): string => '<div class="maps-pg-code">'
    . '<div class="maps-pg-code-head"><strong>' . $title . '</strong>' . $copy($id) . '</div>'
    . '<pre class="maps-pg-pre" tabindex="0"><code id="' . escape($id) . '">' . escape($code) . '</code></pre></div>';

/** Readable HTML of a <vectormap> (one attribute per line, JSON in single quotes) */
$pretty = static function (array $attributes): string {
    $lines = [];
    foreach ($attributes as $k => $v) {
        if (null === $v || false === $v) {
            continue;
        }
        if (true === $v) {
            $lines[] = $k;
            continue;
        }
        $value = Maps::attributeValue($v);
        $lines[] = is_array($v) && !str_contains($value, "'")
            ? $k . "='" . $value . "'"
            : $k . '="' . htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . '"';
    }

    return "<vectormap\n    " . implode("\n    ", $lines) . ">\n</vectormap>";
};

$markers = [
    ['lat' => 51.4296, 'lng' => 6.7756, 'popup' => '<strong>Duisburg Hbf</strong>'],
    ['lat' => 51.4344, 'lng' => 6.7623, 'popup' => 'Lehmbruck Museum', 'color' => '#e74c3c'],
    ['lat' => 51.4378, 'lng' => 6.7469, 'popup' => 'Innenhafen', 'color' => '#2f855a'],
];

// ---------------------------------------------------------------- playground

$styles = Maps::styles();
$themes = ['' => I18n::rawMsg('maps_picker_no_theme')] + Maps::themes();
$checks = [
    '3d' => 'maps_demo_3d',
    'fullscreen' => 'maps_demo_fullscreen',
    'locate' => 'maps_demo_locate',
    'show-satellite' => 'maps_demo_satellite',
    'markers' => 'maps_demo_markers',
    'cluster' => 'maps_demo_cluster',
    'marker-list' => 'maps_demo_marker_list',
    'map-apps' => 'maps_demo_map_apps',
    'route-panel' => 'maps_demo_route_panel',
    'route-to-locked' => 'maps_demo_route_locked',
];
$darkModes = ['auto' => I18n::rawMsg('maps_demo_dark_auto'), 'on' => I18n::rawMsg('maps_demo_dark_on'), 'off' => I18n::rawMsg('maps_demo_dark_off')];
$colorInputs = [
    'land' => ['maps_demo_color_land', '#f2efe9'],
    'water' => ['maps_demo_color_water', '#9ec7e0'],
    'accent' => ['maps_demo_color_accent', '#c0392b'],
];

/** Group of controls with a visible legend (checkboxes, colour inputs) */
$group = static fn (string $legend, string $controls, string $note = ''): string => '<fieldset class="maps-pg-group"><legend>' . $legend . '</legend>'
    . $controls . ('' !== $note ? '<p class="rex-field-note">' . $note . '</p>' : '') . '</fieldset>';

$controls = Ui::field(Ui::t('maps_demo_style'), Ui::select('style', $styles, 'liberty', 'maps-pg-style', ['data-pg' => 'style']), 'maps-pg-style')
    . Ui::field(Ui::t('maps_demo_theme'), Ui::select('theme', $themes, '', 'maps-pg-theme', ['data-pg' => 'theme']), 'maps-pg-theme', Ui::t('maps_demo_theme_note'))
    . $group(Ui::t('maps_demo_colors'),
        Ui::check('colors', false, Ui::t('maps_demo_colors_use'), ['data-pg' => 'colors'])
        . '<div class="maps-pg-colors">' . implode('', array_map(
            static fn (string $k, array $c): string => '<label class="maps-pg-color"><input type="color" name="color_' . $k . '" value="' . $c[1] . '" data-pg="color-' . $k . '"> ' . Ui::t($c[0]) . '</label>',
            array_keys($colorInputs),
            $colorInputs,
        )) . '</div>',
        Ui::t('maps_demo_colors_note'))
    . Ui::field(Ui::t('maps_demo_dark_mode'), Ui::select('dark_mode', $darkModes, 'auto', 'maps-pg-dark', ['data-pg' => 'dark-mode']), 'maps-pg-dark', Ui::t('maps_demo_dark_mode_note'))
    . Ui::field(Ui::t('maps_demo_center'), Maps::picker('center', '51.432600,6.765600', ['id' => 'maps-pg-center', 'class' => 'rex-input', 'data-pg' => 'center'], ['themes' => false]), 'maps-pg-center', Ui::t('maps_demo_center_note'))
    . Ui::field(Ui::t('maps_demo_zoom'), Ui::input('zoom', '13', 'maps-pg-zoom', ['type' => 'number', 'min' => '0', 'max' => '22', 'step' => '0.5', 'data-pg' => 'zoom']), 'maps-pg-zoom')
    . Ui::field(Ui::t('maps_demo_height'), Ui::select('height', ['360' => '360 px', '480' => '480 px', '600' => '600 px'], '480', 'maps-pg-height', ['data-pg' => 'height']), 'maps-pg-height')
    . $group(Ui::t('maps_demo_options'), implode('', array_map(
        static fn (string $k, string $label): string => Ui::check('opt[' . $k . ']', 'markers' === $k, Ui::t($label), ['data-pg' => $k]),
        array_keys($checks),
        $checks,
    )), Ui::t('maps_demo_options_note'))
    . Ui::field(Ui::t('maps_demo_route_to'), Ui::input('route_to', 'Duisburg Hauptbahnhof', 'maps-pg-route-to', ['data-pg' => 'route-to']), 'maps-pg-route-to', Ui::t('maps_demo_route_to_note'));

// labels above the controls (narrow column): core attribute of the field
$controls = str_replace('<div class="rex-field">', '<div class="rex-field" data-layout="vertical">', $controls);

$i18n = [];
foreach (['code_html', 'code_php', 'code_yform', 'code_module'] as $k) {
    $i18n[$k] = I18n::rawMsg('maps_demo_' . $k);
}
$initial = ['lat' => 51.4326, 'lng' => 6.7656, 'zoom' => 13, 'height' => '480', 'markers' => $markers];

$stage = '<div class="maps-pg-stage" data-pg-stage data-height="480">' . Maps::tag($initial + ['aria-label' => I18n::rawMsg('maps_demo_stage_label')]) . '</div>';
$code = $codeBox('maps-pg-code-html', Ui::t('maps_demo_code_html'), $pretty($initial))
    . $codeBox('maps-pg-code-php', Ui::t('maps_demo_code_php'), '')
    . $codeBox('maps-pg-code-yform', Ui::t('maps_demo_code_yform'), "yield \\Klxm\\Maps\\YForm\\Location::new('position')->label('Ort');")
    . $codeBox('maps-pg-code-module', Ui::t('maps_demo_code_module'), "#[\\Klxm\\Maps\\Form\\Location('Ort')]\npublic string \$position = '';");

echo '<div class="maps-pg" data-pg-root data-i18n="' . escape((string) json_encode($i18n, JSON_UNESCAPED_UNICODE)) . '">';
echo Ui::section(Ui::raw('maps_demo_playground'),
    '<p>' . Ui::t('maps_demo_intro') . '</p>'
    . '<div class="rex-grid" data-layout="split" data-from="lg">'
    . '<div data-span="auto" class="maps-pg-controls"><form class="maps-pg-form" data-pg-form autocomplete="off">' . $controls . '</form></div>'
    . '<div data-span="fill" class="maps-pg-main">' . $stage . $code . '</div>'
    . '</div>');
echo '</div>';

// ---------------------------------------------------------------- examples

$geojson = [
    'type' => 'FeatureCollection',
    'features' => [
        ['type' => 'Feature', 'properties' => ['name' => 'Innenhafen'], 'geometry' => ['type' => 'Polygon', 'coordinates' => [[
            [6.7395, 51.4390], [6.7560, 51.4400], [6.7580, 51.4360], [6.7410, 51.4350], [6.7395, 51.4390],
        ]]]],
        ['type' => 'Feature', 'properties' => ['name' => 'Königstraße'], 'geometry' => ['type' => 'LineString', 'coordinates' => [
            [6.7640, 51.4340], [6.7700, 51.4330], [6.7760, 51.4318],
        ]]],
        ['type' => 'Feature', 'properties' => ['name' => 'Duisburg Hbf'], 'geometry' => ['type' => 'Point', 'coordinates' => [6.7756, 51.4296]]],
    ],
];

// several places at one address (identical points) and next door (a few metres apart): one stacked marker,
// a click fans them out; the list below the map names every place
$stacked = [
    ['lat' => 51.4296, 'lng' => 6.7756, 'title' => 'Hauptbahnhof – Reisezentrum', 'popup' => '<strong>Reisezentrum</strong><br>Hauptbahnhof'],
    ['lat' => 51.4296, 'lng' => 6.7756, 'title' => 'Hauptbahnhof – Fundbüro', 'popup' => '<strong>Fundbüro</strong><br>Hauptbahnhof'],
    ['lat' => 51.4296, 'lng' => 6.7756, 'title' => 'Hauptbahnhof – Bäckerei', 'popup' => '<strong>Bäckerei</strong><br>Hauptbahnhof', 'color' => '#b7791f'],
    ['lat' => 51.42962, 'lng' => 6.77565, 'title' => 'Fahrradstation', 'popup' => '<strong>Fahrradstation</strong><br>Nebenan', 'color' => '#2f855a'],
    ['lat' => 51.42958, 'lng' => 6.77552, 'title' => 'Taxistand', 'popup' => '<strong>Taxistand</strong><br>Vor dem Eingang', 'color' => '#2b6cb0'],
];

$examples = [
    'basic' => ['lat' => 51.4326, 'lng' => 6.7656, 'zoom' => 13, 'height' => '360'],
    'markers' => ['lat' => 51.4326, 'lng' => 6.7656, 'zoom' => 13, 'height' => '360', 'markers' => $markers],
    'stacked' => ['lat' => 51.4297, 'lng' => 6.7756, 'zoom' => 17.5, 'height' => '360', 'markers' => $stacked, 'fit-bounds' => 'false', 'marker-list' => true],
    'route' => ['lat' => 51.4297, 'lng' => 6.7762, 'zoom' => 14, 'height' => '450', 'route-panel' => true, 'route-to' => 'Duisburg Hauptbahnhof', 'route-to-locked' => true, 'route-no-steps' => true, 'map-apps' => true],
    'geojson' => ['lat' => 51.4345, 'lng' => 6.7590, 'zoom' => 14, 'height' => '360', 'geojson' => $geojson, 'geojson-color' => '#2b7095', 'geojson-opacity' => 0.35, 'geojson-popup' => 'name'],
    'nearby' => ['lat' => 51.4296, 'lng' => 6.7756, 'zoom' => 14, 'height' => '360', 'nearby' => 'amenity=charging_station', 'nearby-radius' => 1500, 'nearby-label' => 'Ladestation'],
];

echo '<div class="rex-grid" data-layout="tiles" data-tile-size="lg">';
foreach ($examples as $key => $attributes) {
    echo '<div>' . Ui::section(Ui::raw('maps_demo_example_' . $key),
        '<p>' . Ui::t('maps_demo_example_' . $key . '_note') . '</p>'
        . Maps::tag($attributes + ['aria-label' => I18n::rawMsg('maps_demo_example_' . $key)])
        . $codeBox('maps-pg-example-' . $key, Ui::t('maps_demo_code_html'), $pretty($attributes))) . '</div>';
}
echo '</div>';
