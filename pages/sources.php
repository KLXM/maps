<?php

/**
 * Place sources (admins only): markers from the records of a table. Sources from code (#[AsMapsSource]) are shown
 * read-only; sources saved here may only use YForm tables. Only the mapped columns of a source are ever public.
 */

use Klxm\Maps\Backend\Ui;
use Klxm\Maps\Source\Source;
use Klxm\Maps\Source\Sources;
use Redaxo\Core\Core;
use Redaxo\Core\Filesystem\Url;
use Redaxo\Core\Http\Request;
use Redaxo\Core\MediaManager\MediaTypeRegistry;
use Redaxo\Core\Security\CsrfToken;
use Redaxo\Core\View\Message;

use function Redaxo\Core\View\escape;

if (!Core::requireUser()->admin) {
    echo Message::error(Ui::t('maps_sources_admin_only'));

    return;
}

$csrf = CsrfToken::factory('maps_sources');
$func = Request::request('func', 'string', '');
$name = Request::request('name', 'string', '');
$message = '';
$posted = null;

/** Source from the posted form */
$fromPost = static function (): array {
    $in = (array) Request::post('src', 'array', []);
    $where = [];
    $statusColumn = trim((string) ($in['status_column'] ?? ''));
    if ('' !== $statusColumn) {
        $where[] = [$statusColumn, '=', trim((string) ($in['status_value'] ?? '1'))];
    }

    return [
        'name' => strtolower(trim((string) ($in['name'] ?? ''))),
        'previous' => (string) ($in['previous'] ?? ''),
        'data' => [
            'label' => (string) ($in['label'] ?? ''),
            'table' => (string) ($in['table'] ?? ''),
            'location' => (string) ($in['location'] ?? ''),
            'lat' => (string) ($in['lat'] ?? ''),
            'lng' => (string) ($in['lng'] ?? ''),
            'title' => (string) ($in['title'] ?? ''),
            'description' => (string) ($in['description'] ?? ''),
            'image' => (string) ($in['image'] ?? ''),
            'image_type' => (string) ($in['image_type'] ?? ''),
            'link' => (string) ($in['link'] ?? ''),
            'link_type' => (string) ($in['link_type'] ?? 'url'),
            'link_pattern' => (string) ($in['link_pattern'] ?? ''),
            'category' => (string) ($in['category'] ?? ''),
            'where' => $where,
            'order' => (string) ($in['order'] ?? ''),
            'limit' => (string) ($in['limit'] ?? ''),
        ],
    ];
};

if ('post' === Request::requestMethod() && in_array($func, ['save', 'table', 'delete'], true)) {
    if (!$csrf->isValid()) {
        echo Message::error(Ui::t('maps_csrf'));
        $func = '';
    } elseif ('delete' === $func) {
        $message = Sources::delete($name) ? Message::success(Ui::t('maps_sources_deleted', $name)) : Message::error(Ui::t('maps_sources_not_found'));
        $func = '';
    } else {
        $p = $fromPost();
        $posted = Source::fromArray($p['name'], $p['data']);
        $func = 'edit';
        $name = $p['previous'];
        if ('save' === Request::post('func', 'string', '')) {
            $errors = [];
            if (!Source::isValidName($posted->name)) {
                $errors[] = Ui::t('maps_sources_error_name');
            } elseif (isset(Sources::fromCode()[$posted->name])) {
                $errors[] = Ui::t('maps_sources_error_code', $posted->name);
            } elseif ($posted->name !== $p['previous'] && isset(Sources::fromConfig()[$posted->name])) {
                $errors[] = Ui::t('maps_sources_error_exists', $posted->name);
            }
            if (!isset(Sources::backendTables()[$posted->table])) {
                $errors[] = Ui::t('maps_sources_error_table');
            } else {
                foreach (Sources::problems($posted) as $problem) {
                    $errors[] = Ui::t('maps_sources_problem_' . (str_starts_with($problem, 'missing:') ? 'missing' : $problem), substr($problem, 8));
                }
            }
            if ([] === $errors) {
                Sources::save($posted, '' !== $p['previous'] ? $p['previous'] : null);
                $message = Message::success(Ui::t('maps_sources_saved', $posted->displayLabel()));
                $func = '';
                $posted = null;
            } else {
                $message = Message::error(implode('<br>', $errors));
            }
        }
    }
}
echo $message;

// ---------- form ----------
if ('edit' === $func || 'add' === $func) {
    $source = $posted ?? ('edit' === $func ? Sources::get($name) : null) ?? new Source('');
    $isCode = Source::ORIGIN_CODE === $source->origin;
    $tables = Sources::backendTables();
    if ($isCode) {
        echo Message::info(Ui::t('maps_sources_code_note', (string) $source->class));
    } elseif ([] === $tables) {
        echo Message::warning(Ui::t('maps_sources_no_tables'));
    }
    $columns = '' !== $source->table ? Sources::tableColumns($source->table) : [];
    $columnChoices = ['' => '–'] + array_combine($columns, $columns);
    $disabled = $isCode;
    $col = static fn (string $field, string $value, string $note = ''): string => Ui::field(
        Ui::t('maps_sources_' . $field),
        Ui::select('src[' . $field . ']', $columnChoices + ('' !== $value && !isset($columnChoices[$value]) ? [$value => $value] : []), $value, 'maps-src-' . $field, ['disabled' => $disabled || [] === $columns]),
        'maps-src-' . $field,
        $note,
    );
    $status = $source->where[0] ?? ['', '=', '1'];

    $mediaTypes = ['' => Ui::raw('maps_sources_image_original')];
    foreach (array_keys(MediaTypeRegistry::all()) as $type) {
        $mediaTypes[$type] = $type;
    }

    $basics = Ui::field(Ui::t('maps_sources_name'), Ui::input('src[name]', $source->name, 'maps-src-name', ['required' => true, 'pattern' => '[a-z0-9][a-z0-9_\-]{0,59}', 'maxlength' => 60, 'disabled' => $disabled, 'autocomplete' => 'off']), 'maps-src-name', Ui::t('maps_sources_name_notice'))
        . Ui::field(Ui::t('maps_sources_label'), Ui::input('src[label]', $source->label, 'maps-src-label', ['maxlength' => 120, 'disabled' => $disabled]), 'maps-src-label')
        . Ui::field(Ui::t('maps_sources_table'),
            Ui::select('src[table]', ['' => '–'] + $tables + ('' !== $source->table && !isset($tables[$source->table]) ? [$source->table => $source->table] : []), $source->table, 'maps-src-table', ['disabled' => $disabled])
            . ($disabled ? '' : ' ' . Ui::button(Ui::t('maps_sources_load_columns'), '', ['name' => 'func', 'value' => 'table', 'formnovalidate' => true])),
            'maps-src-table', Ui::t('maps_sources_table_notice'));

    $mapping = [] === $columns ? '<p>' . Ui::t('maps_sources_choose_table') . '</p>' : (
        $col('location', $source->location, Ui::t('maps_sources_location_notice'))
        . '<div class="rex-grid" data-layout="split" data-from="md">' . $col('lat', $source->lat) . $col('lng', $source->lng) . '</div>'
        . $col('title', $source->title)
        . $col('description', $source->description, Ui::t('maps_sources_description_notice'))
        . '<div class="rex-grid" data-layout="split" data-from="md">' . $col('image', $source->image)
        . Ui::field(Ui::t('maps_sources_image_type'), Ui::select('src[image_type]', $mediaTypes + ('' !== $source->imageType ? [$source->imageType => $source->imageType] : []), $source->imageType, 'maps-src-image-type', ['disabled' => $disabled]), 'maps-src-image-type')
        . '</div>'
        . '<div class="rex-grid" data-layout="split" data-from="md">' . $col('link', $source->link)
        . Ui::field(Ui::t('maps_sources_link_type'), Ui::select('src[link_type]', ['url' => Ui::raw('maps_sources_link_type_url'), 'article' => Ui::raw('maps_sources_link_type_article')], $source->linkType, 'maps-src-link-type', ['disabled' => $disabled]), 'maps-src-link-type')
        . '</div>'
        . Ui::field(Ui::t('maps_sources_link_pattern'), Ui::input('src[link_pattern]', $source->linkPattern, 'maps-src-link-pattern', ['placeholder' => '/filialen/{id}/', 'disabled' => $disabled, 'spellcheck' => 'false']), 'maps-src-link-pattern', Ui::t('maps_sources_link_pattern_notice'))
        . $col('category', $source->category, Ui::t('maps_sources_category_notice'))
        . '<div class="rex-grid" data-layout="split" data-from="md">'
        . Ui::field(Ui::t('maps_sources_status_column'), Ui::select('src[status_column]', $columnChoices, (string) $status[0], 'maps-src-status-column', ['disabled' => $disabled]), 'maps-src-status-column', Ui::t('maps_sources_status_notice'))
        . Ui::field(Ui::t('maps_sources_status_value'), Ui::input('src[status_value]', (string) $status[2], 'maps-src-status-value', ['disabled' => $disabled]), 'maps-src-status-value')
        . '</div>'
        . '<div class="rex-grid" data-layout="split" data-from="md">'
        . Ui::field(Ui::t('maps_sources_order'), Ui::select('src[order]', $columnChoices, explode(' ', $source->order)[0], 'maps-src-order', ['disabled' => $disabled]), 'maps-src-order')
        . Ui::field(Ui::t('maps_sources_limit'), Ui::input('src[limit]', (string) $source->limit, 'maps-src-limit', ['type' => 'number', 'min' => 1, 'max' => Source::LIMIT_MAX, 'disabled' => $disabled]), 'maps-src-limit')
        . '</div>');

    $form = '<input type="hidden" name="src[previous]" value="' . escape('edit' === $func && !$isCode ? ($posted ? $name : $source->name) : '') . '">'
        . Ui::section(Ui::raw('maps_sources_basics'), $basics)
        . Ui::section(Ui::raw('maps_sources_mapping'), $mapping)
        . '<div class="rex-button-toolbar">'
        . ($disabled ? '' : Ui::button(Ui::t('maps_save'), 'primary'))
        . '<a class="rex-button" href="' . Url::currentBackendPage() . '">' . Ui::t('maps_sources_back') . '</a>'
        . '</div>';
    echo Ui::form($csrf, 'save', $form);

    return;
}

// ---------- list ----------
$rows = '';
foreach (Sources::all() as $source) {
    $isCode = Source::ORIGIN_CODE === $source->origin;
    $problems = Sources::problems($source);
    $edit = Url::currentBackendPage(['func' => 'edit', 'name' => $source->name]);
    $rows .= '<tr>'
        . '<td><a href="' . $edit . '"><strong>' . escape($source->displayLabel()) . '</strong></a><br><code>' . escape($source->name) . '</code></td>'
        . '<td>' . Ui::t($isCode ? 'maps_sources_origin_code' : 'maps_sources_origin_config')
        . ($isCode ? '<br><small class="rex-u-text-muted rex-u-word-break">' . escape((string) $source->class) . '</small>' : '') . '</td>'
        . '<td><code>' . escape($source->table) . '</code></td>'
        . '<td>' . ([] === $problems
            ? '<a href="' . escape(Sources::url($source->name)) . '" target="_blank" rel="noopener">' . Ui::t('maps_sources_geojson') . '</a>'
            : '<span class="rex-u-text-danger">' . escape(implode(', ', $problems)) . '</span>') . '</td>'
        . '<td><div class="rex-button-toolbar">'
        . '<a class="rex-button" data-size="sm" href="' . $edit . '" title="' . Ui::t($isCode ? 'maps_sources_view' : 'maps_sources_edit') . '" aria-label="' . escape(Ui::raw($isCode ? 'maps_sources_view' : 'maps_sources_edit') . ': ' . $source->displayLabel()) . '"><i class="rex-icon fa-solid ' . ($isCode ? 'fa-eye' : 'fa-pen') . '" aria-hidden="true"></i></a>'
        . ($isCode ? '' : Ui::form($csrf, 'delete', '<input type="hidden" name="name" value="' . escape($source->name) . '">'
            . Ui::button('<i class="rex-icon fa-solid fa-trash" aria-hidden="true"></i>', 'danger', ['data-size' => 'sm', 'title' => Ui::raw('maps_sources_delete'), 'aria-label' => Ui::raw('maps_sources_delete') . ': ' . $source->displayLabel(), 'data-confirm' => Ui::raw('maps_sources_delete_confirm', $source->displayLabel())])))
        . '</div></td></tr>';
}
$table = '<table class="rex-table"><thead><tr>'
    . '<th scope="col">' . Ui::t('maps_sources_source') . '</th><th scope="col">' . Ui::t('maps_sources_origin') . '</th>'
    . '<th scope="col">' . Ui::t('maps_sources_table') . '</th><th scope="col">' . Ui::t('maps_sources_state') . '</th>'
    . '<th scope="col"><span class="rex-u-visually-hidden">' . Ui::t('maps_sources_actions') . '</span></th>'
    . '</tr></thead><tbody>' . ('' !== $rows ? $rows : '<tr><td colspan="5">' . Ui::t('maps_sources_none') . '</td></tr>') . '</tbody></table>';

echo '<p>' . Ui::t('maps_sources_intro') . '</p>'
    . Ui::section(Ui::raw('maps_sources_heading'), $table, options: '<a class="rex-button" data-variant="primary" data-size="sm" href="' . Url::currentBackendPage(['func' => 'add']) . '"><i class="rex-icon fa-solid fa-plus" aria-hidden="true"></i> ' . Ui::t('maps_sources_add') . '</a>')
    . Ui::section(Ui::raw('maps_sources_usage'), '<p>' . Ui::t('maps_sources_usage_intro') . '</p><pre class="rex-code" tabindex="0"><code>' . escape(<<<'PHP'
        <vectormap source="stores" cluster marker-list></vectormap>

        echo Maps::map()->source('stores')->cluster()->render();

        // map profile: $p->source('stores')->cluster()->markerList();

        #[AsMapsSource('stores', label: 'Filialen')]
        final class StoreSource implements MapsSource
        {
            public function configure(MapsSourceBuilder $s): void
            {
                $s->table('rex_store')->location('position')->title('name')->description('teaser')
                    ->image('image', 'rex_media_small')->linkPattern('/filialen/{id}/')
                    ->category('type')->online('status');
            }
        }
        PHP) . '</code></pre>', true, true);
