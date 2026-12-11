<?php

/**
 * Map profiles (admins only): list with source (code / backend / built-in), visual editor with live preview, PHP
 * class export. Profiles are saved in the addon config; profiles from code (#[AsMapsProfile]) are read-only.
 * The preview is updated by assets/build/profile-builder.js (one map, rebuilt in place).
 */

use Klxm\Maps\Backend\Ui;
use Klxm\Maps\Maps;
use Klxm\Maps\Profile\Profile;
use Klxm\Maps\Profile\ProfileExporter;
use Klxm\Maps\Profile\ProfileForm;
use Klxm\Maps\Profile\Profiles;
use Redaxo\Core\Core;
use Redaxo\Core\Filesystem\Url;
use Redaxo\Core\Http\Request;
use Redaxo\Core\Http\Response;
use Redaxo\Core\Security\CsrfToken;
use Redaxo\Core\Translation\I18n;
use Redaxo\Core\View\Message;

use function Redaxo\Core\View\escape;

if (!Core::requireUser()->admin) {
    echo Message::error(Ui::t('maps_profiles_admin_only'));

    return;
}

$func = Request::request('func', 'string', '');
$name = Request::request('name', 'string', '');
$csrf = CsrfToken::factory('maps_profiles');
$message = '';
$posted = null;   // profile from the form after an error / for the PHP export
$phpCode = null;
$errors = [];

$namespace = Request::request('namespace', 'string', 'Project\\Maps');
$namespace = ProfileExporter::isValidNamespace($namespace) ? $namespace : 'Project\\Maps';
$className = Request::request('class', 'string', '');
$className = ProfileExporter::isValidClassName($className) ? $className : null;

$sendPhp = static function (string $code): never {
    preg_match('/final class (\w+)/', $code, $m);
    Response::cleanOutputBuffers();
    Response::setHeader('Content-Disposition', 'attachment; filename="' . ($m[1] ?? 'Profile') . '.php"');
    Response::sendContent($code, 'text/plain; charset=utf-8');
    exit;
};

// ---------- PHP class of a saved profile (download) ----------
if ('download' === $func && null !== ($profile = Profiles::get($name))) {
    $sendPhp(ProfileExporter::toPhp($profile, $namespace, $className));
}

// ---------- Actions (POST) ----------
if ('post' === Request::requestMethod() && in_array($func, ['save', 'delete', 'duplicate'], true)) {
    if (!$csrf->isValid()) {
        $message = Message::error(I18n::msg('csrf_token_invalid'));
        $func = 'save' === $func ? 'edit' : '';
    } elseif ('save' === $func) {
        $previous = Request::post('previous', 'string', '');
        $newName = trim(Request::post('profile_name', 'string', ''));
        $attributes = ProfileForm::parse(Request::post('attr', 'array', []), Request::post('extra', 'string', ''), $errors);
        $original = Profiles::get('' !== $previous ? $previous : $newName);
        $posted = new Profile(
            Profile::isValidName($newName) ? $newName : ('' !== $previous ? $previous : 'profile'),
            trim(Request::post('label', 'string', '')),
            trim(Request::post('description', 'string', '')),
            $attributes,
            ProfileForm::parsePicker(Request::post('picker', 'array', [])),
            $original->source ?? Profile::SOURCE_CONFIG,
            $original?->class,
        );
        $asPhp = Request::post('as_php', 'string', '');
        $isCode = Profile::SOURCE_CODE === $posted->source;
        if ($isCode && null !== $original) {
            // the fields of a profile from code are read-only (not posted): export the profile itself
            $posted = $original;
            $errors = [];
        }

        $error = match (true) {
            !Profile::isValidName($newName) => Ui::t('maps_profiles_error_name'),
            [] !== $errors => Ui::t('maps_profiles_error_fields', implode(', ', array_map(static fn (string $e): string => 'extra' === $e ? Ui::raw('maps_profile_extra') : $e, $errors))),
            '' !== $asPhp => null,
            $isCode => Ui::t('maps_profiles_error_code'),
            isset(Profiles::fromCode()[$newName]) => Ui::t('maps_profiles_error_code_name', $newName),
            str_starts_with($newName, 'maps.') && !isset(Profiles::builtin()[$newName]) => Ui::t('maps_profiles_error_reserved'),
            $newName !== $previous && isset(Profiles::fromConfig()[$newName]) => Ui::t('maps_profiles_error_exists', $newName),
            default => null,
        };
        if (null !== $error) {
            $message = Message::error($error);
            $func = 'edit';
        } elseif ('download' === $asPhp) {
            $sendPhp(ProfileExporter::toPhp($posted, $namespace, $className));
        } elseif ('' !== $asPhp) {
            $phpCode = ProfileExporter::toPhp($posted, $namespace, $className);
            $func = 'edit';
        } else {
            // renaming a customized built-in profile keeps the built-in one
            Profiles::save(new Profile($posted->name, $posted->label, $posted->description, $posted->attributes, $posted->picker), '' !== $previous && isset(Profiles::fromConfig()[$previous]) ? $previous : null);
            $message = Message::success(Ui::t('maps_profiles_saved', $posted->displayLabel()));
            $name = $posted->name;
            $posted = null;
            $func = Request::post('apply', 'bool', false) ? 'edit' : '';
        }
    } elseif ('delete' === $func) {
        $reset = isset(Profiles::builtin()[$name]);
        $message = Profiles::delete($name)
            ? Message::success(Ui::t($reset ? 'maps_profiles_reset_done' : 'maps_profiles_deleted', $name))
            : Message::error(Ui::t('maps_profiles_not_found'));
        $func = '';
    } elseif ('duplicate' === $func && null !== ($source = Profiles::get($name))) {
        $copy = Profiles::freeName((str_starts_with($source->name, 'maps.') ? substr($source->name, 5) : $source->name) . '-copy');
        Profiles::save(new Profile($copy, trim($source->displayLabel() . ' ' . Ui::raw('maps_profiles_copy_suffix')), $source->description, $source->attributes, $source->picker));
        $message = Message::success(Ui::t('maps_profiles_duplicated', $copy));
        $name = $copy;
        $func = 'edit';
    }
}

echo $message;

$sourceBadge = static function (Profile $profile): string {
    [$variant, $icon, $key] = match (true) {
        Profile::SOURCE_CODE === $profile->source => ['primary', 'fa-code', 'maps_profiles_source_code'],
        Profile::SOURCE_BUILTIN === $profile->source => ['', 'fa-box', 'maps_profiles_source_builtin'],
        Profiles::isCustomized($profile->name) => ['success', 'fa-pen', 'maps_profiles_source_customized'],
        default => ['success', 'fa-database', 'maps_profiles_source_config'],
    };

    return '<span class="rex-badge"' . ('' !== $variant ? ' data-variant="' . $variant . '"' : '') . '><i class="rex-icon fa-solid ' . $icon . '" aria-hidden="true"></i> ' . Ui::t($key) . '</span>';
};

$usage = static fn (string $profileName): string => '<pre class="rex-code" tabindex="0"><code>' . escape(
    "<vectormap profile=\"{$profileName}\" lat=\"51.43\" lng=\"6.77\"></vectormap>\n\n"
    . "echo Klxm\\Maps\\Maps::map()->profile('{$profileName}')->center(51.43, 6.77)->render();\n\n"
    . "// Core form / module\n#[Klxm\\Maps\\Form\\Location('Ort', profile: '{$profileName}')]\npublic ?Klxm\\Maps\\Point \$place = null;\n\n"
    . "// YForm 6\nyield Klxm\\Maps\\YForm\\Location::new('position')->label('Ort')->profile('{$profileName}');",
) . '</code></pre>';

// ---------- Export (PHP class of a saved profile) ----------
if ('export' === $func && null !== ($profile = Profiles::get($name))) {
    $phpCode = ProfileExporter::toPhp($profile, $namespace, $className);
    $class = $className ?? ProfileExporter::className($profile->name);
    $form = '<form method="get" action="' . Url::currentBackendPage() . '" class="maps-pb-export-form">'
        . '<input type="hidden" name="page" value="maps/profiles"><input type="hidden" name="func" value="export"><input type="hidden" name="name" value="' . escape($profile->name) . '">'
        . '<div class="rex-grid" data-layout="split">'
        . Ui::field(Ui::t('maps_profiles_namespace'), Ui::input('namespace', $namespace, 'maps-pb-ns', ['spellcheck' => 'false']), 'maps-pb-ns')
        . Ui::field(Ui::t('maps_profiles_class'), Ui::input('class', $class, 'maps-pb-class', ['spellcheck' => 'false']), 'maps-pb-class')
        . '</div><div class="rex-form-actions">' . Ui::button(Ui::t('maps_profiles_update_code')) . '</div></form>';
    $path = 'src/' . str_replace('\\', '/', (string) preg_replace('/^Project\\\\?/', '', $namespace)) . '/' . $class . '.php';
    echo Ui::section(
        Ui::raw('maps_profiles_export_title', $profile->displayLabel()),
        '<p>' . Ui::t('maps_profiles_export_intro', ltrim(preg_replace('~/+~', '/', $path) ?? $path, '/')) . '</p>'
        . $form
        . '<div class="maps-pb-code">'
        . '<div class="rex-form-actions"><clipboard-copy for="maps-pb-php" class="rex-button" data-size="sm"><i class="rex-icon fa-regular fa-copy" aria-hidden="true"></i> ' . I18n::msg('copy_to_clipboard') . '</clipboard-copy> '
        . '<a class="rex-button" data-size="sm" href="' . Url::currentBackendPage(['func' => 'download', 'name' => $profile->name, 'namespace' => $namespace, 'class' => $class]) . '" download><i class="rex-icon fa-solid fa-download" aria-hidden="true"></i> ' . Ui::t('maps_profiles_download') . '</a> '
        . '<a class="rex-button" data-size="sm" data-variant="quiet" href="' . Url::currentBackendPage() . '">' . Ui::t('maps_profiles_back') . '</a></div>'
        . '<pre class="rex-code" tabindex="0"><code id="maps-pb-php">' . escape($phpCode) . '</code></pre></div>',
    );

    return;
}

// ---------- Edit / new ----------
if ('edit' === $func || 'add' === $func) {
    $profile = $posted ?? ('add' === $func ? null : Profiles::get($name));
    if ('edit' === $func && null === $profile) {
        echo Message::error(Ui::t('maps_profiles_not_found'));

        return;
    }
    $profile ??= new Profile(Profiles::freeName('profile'));
    $previous = 'add' === $func ? '' : Request::post('previous', 'string', $profile->name);
    $isCode = Profile::SOURCE_CODE === $profile->source;
    $isBuiltin = isset(Profiles::builtin()[$profile->name]) && 'add' !== $func;
    $values = ProfileForm::values($profile->attributes);
    $styles = ['' => Ui::raw('maps_profile_inherit')] + Maps::styles();
    $themes = ['' => Ui::raw('maps_profile_inherit')] + Maps::themes();

    // one form field of the schema; data-attr/data-kind are read by the live preview
    $field = static function (array $def) use ($values, $styles, $themes, $errors): string {
        [$attr, $kind] = $def;
        $options = $def[2] ?? [];
        $id = 'maps-pb-' . $attr;
        $key = 'maps_profile_field_' . str_replace('-', '_', $attr);
        $value = $values['fields'][$attr] ?? '';
        $data = ['data-attr' => $attr, 'data-kind' => $kind, 'aria-invalid' => in_array($attr, $errors, true) ? 'true' : null];
        $label = Ui::t($key) . ' <code>' . escape('center' === $attr ? 'lat, lng' : $attr) . '</code>';
        $note = I18n::hasMsg($key . '_note') ? Ui::t($key . '_note') : '';

        if ('flag' === $kind || 'value' === $kind) {
            return Ui::check('attr[' . $attr . ']', '' !== $value, $label, $data + ['id' => $id, 'data-value' => 'value' === $kind ? (string) $options['value'] : null]);
        }
        $control = match ($kind) {
            'style' => Ui::select('attr[' . $attr . ']', $styles, $value, $id, $data),
            'theme' => Ui::select('attr[' . $attr . ']', $themes, $value, $id, $data),
            'select' => Ui::select('attr[' . $attr . ']', ['' => Ui::raw('maps_profile_inherit')] + array_combine($options['choices'], array_map(static fn (string $c): string => Ui::raw('maps_profile_choice_' . str_replace('-', '_', $c)), $options['choices'])), $value, $id, $data),
            'number' => Ui::input('attr[' . $attr . ']', $value, $id, $data + ['type' => 'number', 'min' => (string) $options['min'], 'max' => (string) $options['max'], 'step' => (string) $options['step'], 'inputmode' => 'decimal']),
            'json' => '<textarea class="rex-input maps-pb-json" rows="4" spellcheck="false"' . Ui::attrs(['id' => $id, 'name' => 'attr[' . $attr . ']', 'placeholder' => $options['placeholder'] ?? null] + $data) . '>' . escape($value) . '</textarea>',
            'center' => Maps::picker('attr[center]', $value, ['id' => $id, 'class' => 'rex-input'] + $data),
            default => Ui::input('attr[' . $attr . ']', $value, $id, $data + ['placeholder' => $options['placeholder'] ?? null, 'pattern' => $options['pattern'] ?? null, 'maxlength' => isset($options['maxlength']) ? (string) $options['maxlength'] : null, 'spellcheck' => 'false']),
        };

        return Ui::field($label, $control, $id, $note);
    };

    $groups = '';
    foreach (ProfileForm::GROUPS as $group => $defs) {
        $checks = '';
        $inputs = '';
        foreach ($defs as $def) {
            in_array($def[1], ['flag', 'value'], true) ? $checks .= $field($def) : $inputs .= $field($def);
        }
        $groups .= Ui::section(Ui::raw('maps_profiles_group_' . $group), $inputs . ('' !== $checks ? '<div class="maps-pb-checks">' . $checks . '</div>' : ''), true, !in_array($group, ['view', 'controls'], true));
    }
    $pickerValues = $profile->picker;
    $groups .= Ui::section(Ui::raw('maps_profiles_group_picker'),
        '<p class="rex-field-note">' . Ui::t('maps_profiles_picker_intro') . '</p><div class="rex-grid" data-layout="split">'
        . Ui::field(Ui::t('maps_profile_field_map_style'), Ui::select('picker[style]', $styles, (string) ($pickerValues['style'] ?? ''), 'maps-pb-picker-style'), 'maps-pb-picker-style')
        . Ui::field(Ui::t('maps_profile_field_theme'), Ui::select('picker[theme]', $themes, (string) ($pickerValues['theme'] ?? ''), 'maps-pb-picker-theme'), 'maps-pb-picker-theme')
        . Ui::field(Ui::t('maps_profile_field_zoom'), Ui::input('picker[zoom]', isset($pickerValues['zoom']) ? (string) $pickerValues['zoom'] : '', 'maps-pb-picker-zoom', ['type' => 'number', 'min' => '0', 'max' => '22', 'step' => '0.5']), 'maps-pb-picker-zoom')
        . Ui::field(Ui::t('maps_profile_field_language'), Ui::input('picker[language]', (string) ($pickerValues['language'] ?? ''), 'maps-pb-picker-language', ['pattern' => '[a-z]{2}', 'maxlength' => '2', 'placeholder' => 'de']), 'maps-pb-picker-language')
        . '</div>', true, true);
    $groups .= Ui::section(Ui::raw('maps_profile_extra'),
        Ui::field(Ui::t('maps_profile_extra_label'), '<textarea class="rex-input maps-pb-json" id="maps-pb-extra" name="extra" rows="5" spellcheck="false" data-kind="extra"' . (in_array('extra', $errors, true) ? ' aria-invalid="true"' : '') . ' placeholder="' . escape('{"info-html": "<strong>…</strong>", "nearby": "amenity=cafe"}') . '">' . escape('post' === Request::requestMethod() && null !== $posted ? Request::post('extra', 'string', '') : $values['extra']) . '</textarea>', 'maps-pb-extra', Ui::t('maps_profile_extra_note')),
        true, '' === $values['extra']);

    $meta = '<div class="rex-grid" data-layout="split">'
        . Ui::field(Ui::t('maps_profiles_label'), Ui::input('label', $profile->label, 'maps-pb-label', ['maxlength' => '120']), 'maps-pb-label')
        . Ui::field(Ui::t('maps_profiles_name'), Ui::input('profile_name', $profile->name, 'maps-pb-name', ['required' => true, 'maxlength' => (string) Profile::NAME_MAX, 'pattern' => '[a-z0-9][a-z0-9_\-]*(\.[a-z0-9][a-z0-9_\-]*)?', 'spellcheck' => 'false', 'readonly' => $isBuiltin || $isCode]), 'maps-pb-name', Ui::t('maps_profiles_name_note'))
        . '</div>'
        . Ui::field(Ui::t('maps_profiles_description'), Ui::input('description', $profile->description, 'maps-pb-description', ['maxlength' => '500']), 'maps-pb-description');

    $preview = '<div class="maps-pb-preview-wrap">'
        . '<h3 class="maps-pb-preview-title" id="maps-pb-preview-title">' . Ui::t('maps_profiles_preview') . '</h3>'
        . '<vectormap class="maps-pb-preview" data-maps-pb-preview aria-labelledby="maps-pb-preview-title" lat="51.4332" lng="6.7625" zoom="12" height="420"></vectormap>'
        . Ui::check('', false, Ui::t('maps_profiles_sample_markers'), ['id' => 'maps-pb-sample', 'data-sample-markers' => '1'])
        . '<p class="rex-field-note" id="maps-pb-preview-note">' . Ui::t('maps_profiles_preview_note') . '</p>'
        . '<details class="maps-pb-attrs"><summary>' . Ui::t('maps_profiles_attributes') . '</summary><pre class="rex-code" tabindex="0"><code data-maps-pb-output></code></pre></details>'
        . '</div>';

    $intro = match (true) {
        $isCode => Message::info(Ui::t('maps_profiles_code_note', (string) $profile->class)),
        $isBuiltin => Message::info(Ui::t(Profiles::isCustomized($profile->name) ? 'maps_profiles_builtin_customized_note' : 'maps_profiles_builtin_note')),
        default => '',
    };
    if (Profiles::isShadowed($profile->name)) {
        $intro .= Message::warning(Ui::t('maps_profiles_shadowed_note'));
    }
    if (null !== $phpCode) {
        $intro .= Ui::section(Ui::raw('maps_profiles_as_php'),
            '<p>' . Ui::t('maps_profiles_php_unsaved') . '</p>'
            . '<div class="rex-form-actions"><clipboard-copy for="maps-pb-php" class="rex-button" data-size="sm"><i class="rex-icon fa-regular fa-copy" aria-hidden="true"></i> ' . I18n::msg('copy_to_clipboard') . '</clipboard-copy></div>'
            . '<pre class="rex-code" tabindex="0"><code id="maps-pb-php">' . escape($phpCode) . '</code></pre>');
    }

    $buttons = '<div class="rex-form-actions">'
        . ($isCode ? '' : Ui::button(Ui::t('maps_profiles_save'), 'primary') . ' ' . Ui::button(Ui::t('maps_profiles_apply'), '', ['name' => 'apply', 'value' => '1']) . ' ')
        . Ui::button('<i class="rex-icon fa-brands fa-php" aria-hidden="true"></i> ' . Ui::t('maps_profiles_as_php'), $isCode ? 'primary' : '', ['name' => 'as_php', 'value' => 'show', 'formnovalidate' => true]) . ' '
        . Ui::button('<i class="rex-icon fa-solid fa-download" aria-hidden="true"></i> ' . Ui::t('maps_profiles_download'), '', ['name' => 'as_php', 'value' => 'download', 'formnovalidate' => true]) . ' '
        . '<a class="rex-button" data-variant="quiet" href="' . Url::currentBackendPage() . '">' . Ui::t('maps_profiles_back') . '</a>'
        . '</div>';

    echo $intro
        . '<form method="post" action="' . Url::currentBackendPage() . '" class="maps-pb" data-maps-profile-builder>'
        . $csrf->getHiddenField()
        . '<input type="hidden" name="func" value="save"><input type="hidden" name="previous" value="' . escape($previous) . '">'
        . Ui::section('add' === $func ? Ui::raw('maps_profiles_add') : Ui::raw('maps_profiles_edit', $profile->displayLabel()), $meta)
        . '<div class="maps-pb-layout"><fieldset class="maps-pb-fields"' . ($isCode ? ' disabled' : '') . '><legend class="rex-u-visually-hidden">' . Ui::t('maps_profiles_attributes') . '</legend>' . $groups . '</fieldset>'
        . '<div class="maps-pb-side">' . $preview . '</div></div>'
        . Ui::section(Ui::raw('maps_profiles_usage'), $usage($profile->name), true, 'add' === $func)
        . $buttons
        . '</form>';

    return;
}

// ---------- List ----------
$rows = '';
foreach (Profiles::all() as $profile) {
    $edit = Url::currentBackendPage(['func' => 'edit', 'name' => $profile->name]);
    $label = $profile->displayLabel();
    $post = static fn (string $action, string $text, string $icon, string $variant = '', string $confirm = ''): string => Ui::form(
        $csrf,
        $action,
        '<input type="hidden" name="name" value="' . escape($profile->name) . '">'
        . Ui::button('<i class="rex-icon fa-solid ' . $icon . '" aria-hidden="true"></i>', $variant, ['data-size' => 'sm', 'title' => $text, 'aria-label' => $text . ': ' . $label, 'data-confirm' => '' !== $confirm ? $confirm : null]),
        ['class' => 'maps-pb-inline'],
    );
    $isCode = Profile::SOURCE_CODE === $profile->source;
    $isBuiltin = isset(Profiles::builtin()[$profile->name]);

    $rows .= '<tr>'
        . '<td><a href="' . $edit . '"><strong>' . escape($label) . '</strong></a><br><code>' . escape($profile->name) . '</code>'
        . ('' !== $profile->description ? '<br><small class="rex-u-text-muted">' . escape($profile->description) . '</small>' : '')
        . (Profiles::isShadowed($profile->name) ? '<br><small class="rex-u-text-warning">' . Ui::t('maps_profiles_shadowed') . '</small>' : '')
        . '</td>'
        . '<td>' . $sourceBadge($profile) . ($isCode ? '<br><small class="rex-u-text-muted rex-u-word-break">' . escape((string) $profile->class) . '</small>' : '') . '</td>'
        . '<td><span class="rex-u-text-muted">' . count($profile->attributes) . '</span></td>'
        . '<td><div class="maps-pb-actions">'
        . '<a class="rex-button" data-size="sm" href="' . $edit . '" title="' . Ui::t($isCode ? 'maps_profiles_view' : 'maps_profiles_edit_short') . '" aria-label="' . escape(Ui::raw($isCode ? 'maps_profiles_view' : 'maps_profiles_edit_short') . ': ' . $label) . '"><i class="rex-icon fa-solid ' . ($isCode ? 'fa-eye' : 'fa-pen') . '" aria-hidden="true"></i></a>'
        . $post('duplicate', Ui::raw('maps_profiles_duplicate'), 'fa-copy')
        . '<a class="rex-button" data-size="sm" href="' . Url::currentBackendPage(['func' => 'export', 'name' => $profile->name]) . '" title="' . Ui::t('maps_profiles_as_php') . '" aria-label="' . escape(Ui::raw('maps_profiles_as_php') . ': ' . $label) . '"><i class="rex-icon fa-brands fa-php" aria-hidden="true"></i></a>'
        . match (true) {
            $isCode => '',
            $isBuiltin => Profiles::isCustomized($profile->name) ? $post('delete', Ui::raw('maps_profiles_reset'), 'fa-rotate-left', '', Ui::raw('maps_profiles_reset_confirm', $label)) : '',
            default => $post('delete', Ui::raw('maps_profiles_delete'), 'fa-trash', 'danger', Ui::raw('maps_profiles_delete_confirm', $label)),
        }
        . '</div></td></tr>';
}

$table = '<table class="rex-table"><thead><tr>'
    . '<th scope="col">' . Ui::t('maps_profiles_profile') . '</th><th scope="col">' . Ui::t('maps_profiles_source') . '</th>'
    . '<th scope="col">' . Ui::t('maps_profiles_attribute_count') . '</th><th scope="col"><span class="rex-u-visually-hidden">' . Ui::t('maps_profiles_actions') . '</span></th>'
    . '</tr></thead><tbody>' . ('' !== $rows ? $rows : '<tr><td colspan="4">' . Ui::t('maps_profiles_none') . '</td></tr>') . '</tbody></table>';

echo '<p>' . Ui::t('maps_profiles_intro') . '</p>'
    . new Redaxo\Core\View\Component\Section(
        title: Ui::raw('maps_profiles_title'),
        content: Redaxo\Core\View\Html::raw($table),
        options: Redaxo\Core\View\Html::raw('<a class="rex-button" data-variant="primary" data-size="sm" href="' . Url::currentBackendPage(['func' => 'add']) . '"><i class="rex-icon fa-solid fa-plus" aria-hidden="true"></i> ' . Ui::t('maps_profiles_add') . '</a>'),
    )->render()
    . Ui::section(Ui::raw('maps_profiles_code_title'), '<p>' . Ui::t('maps_profiles_code_intro') . '</p><pre class="rex-code" tabindex="0"><code>' . escape(<<<'PHP'
        <?php

        namespace Project\Maps;

        use Klxm\Maps\AsMapsProfile;
        use Klxm\Maps\MapsProfile;
        use Klxm\Maps\MapsProfileBuilder;
        use Override;

        #[AsMapsProfile('stores', label: 'Filialen')]
        final class StoresMap implements MapsProfile
        {
            #[Override]
            public function configure(MapsProfileBuilder $p): void
            {
                $p->style('positron')->height('60vh')->cluster()->markerList()->locate()
                    ->picker(zoom: 14);
            }
        }
        PHP) . '</code></pre>', true, true);
