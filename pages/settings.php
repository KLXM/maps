<?php

/**
 * Settings: automatic loading, defaults (style, theme, language), proxy addresses, cache.
 * Values set in code (#[AsMapsSettings]) are shown read-only and never stored.
 */

use Klxm\Maps\Backend\Ui;
use Klxm\Maps\Form\StyleChoices;
use Klxm\Maps\Form\ThemeChoices;
use Klxm\Maps\MapsAddon;
use Klxm\Maps\Settings;
use Redaxo\Core\Core;
use Redaxo\Core\Filesystem\Dir;
use Redaxo\Core\Http\Request;
use Redaxo\Core\Security\CsrfToken;
use Redaxo\Core\View\Message;

use function Redaxo\Core\View\escape;

$addon = MapsAddon::instance();
$csrf = CsrfToken::factory('maps_settings');
$fixed = MapsAddon::fixedSettings();
$isAdmin = Core::requireUser()->isAdmin();
$func = Request::post('func', 'string', '');

if ('' !== $func && !$csrf->isValid()) {
    echo Message::error(Ui::t('maps_csrf'));
    $func = '';
}

if ('save' === $func && $isAdmin) {
    $in = (array) Request::post('s', 'array', []);
    $values = Settings::clean([
        'load_frontend' => !empty($in['load_frontend']),
        'default_style' => (string) ($in['default_style'] ?? ''),
        'default_theme' => (string) ($in['default_theme'] ?? ''),
        'language' => strtolower(trim((string) ($in['language'] ?? ''))),
        'proxy_extra_domains' => preg_split('/\R/', (string) ($in['proxy_extra_domains'] ?? '')) ?: [],
        'cache_ttl' => (string) ($in['cache_ttl'] ?? ''),
    ]);
    foreach (array_diff_key($values, $fixed) as $k => $v) {
        $addon->setConfig($k, $v);
    }
    if ('' === (string) ($in['default_style'] ?? '') && !isset($fixed['default_style'])) {
        $addon->removeConfig('default_style');
    }
    echo Message::success(Ui::t('maps_settings_saved'));
}

$cacheInfo = '';
if ('cache_size' === $func) {
    session_write_close();
    $bytes = $files = 0;
    $dir = $addon->getCachePath();
    if (is_dir($dir)) {
        foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS)) as $file) {
            if ($file->isFile()) {
                $bytes += $file->getSize();
                ++$files;
            }
        }
    }
    $size = match (true) {
        $bytes >= 1_073_741_824 => number_format($bytes / 1_073_741_824, 2, ',', '.') . ' GB',
        $bytes >= 1_048_576 => number_format($bytes / 1_048_576, 1, ',', '.') . ' MB',
        default => number_format($bytes / 1024, 0, ',', '.') . ' KB',
    };
    $cacheInfo = Message::info(Ui::t('maps_cache_size_result', number_format($files, 0, ',', '.'), $size));
}
if ('clear_cache' === $func && $isAdmin) {
    // rename first (the proxy sees an empty cache at once), then delete – without locking the session
    session_write_close();
    $dir = rtrim($addon->getCachePath(), '/');
    $trash = $dir . '-old-' . bin2hex(random_bytes(3));
    $target = is_dir($dir) && @rename($dir, $trash) ? $trash : $dir;
    echo Dir::delete($target) ? Message::success(Ui::t('maps_cache_cleared')) : Message::error(Ui::t('maps_cache_clear_error'));
}

$disabled = static fn (string $k): bool => !$isAdmin || array_key_exists($k, $fixed);
$note = static fn (string $k, string $text = ''): string => $text . (array_key_exists($k, $fixed) ? ('' !== $text ? ' ' : '') . Ui::t('maps_fixed_in_code') : '');

$frontend = Ui::field(Ui::t('maps_settings_load_frontend'),
    Ui::check('s[load_frontend]', (bool) $addon->setting('load_frontend'), Ui::t('maps_settings_load_frontend_option'), ['disabled' => $disabled('load_frontend')]),
    '', $note('load_frontend', Ui::t('maps_settings_load_frontend_notice')));

$defaults = Ui::field(Ui::t('maps_settings_default_style'),
    Ui::select('s[default_style]', new StyleChoices()->choices(), (string) $addon->getConfig('default_style', ''), 'maps-default-style', ['disabled' => $disabled('default_style')]),
    'maps-default-style', $note('default_style', Ui::t('maps_settings_default_style_notice')))
    . Ui::field(Ui::t('maps_settings_default_theme'),
        Ui::select('s[default_theme]', new ThemeChoices()->choices(), (string) $addon->setting('default_theme'), 'maps-default-theme', ['disabled' => $disabled('default_theme')]),
        'maps-default-theme', $note('default_theme'))
    . Ui::field(Ui::t('maps_settings_language'),
        Ui::input('s[language]', (string) $addon->setting('language'), 'maps-language', ['maxlength' => 2, 'pattern' => '[a-z]{2}', 'placeholder' => Ui::raw('maps_settings_language_page'), 'disabled' => $disabled('language'), 'autocomplete' => 'off']),
        'maps-language', $note('language', Ui::t('maps_settings_language_notice')));

$domains = implode("\n", (array) $addon->setting('proxy_extra_domains'));
$proxy = Ui::field(Ui::t('maps_settings_proxy_domains'),
    '<textarea class="rex-input" id="maps-proxy-domains" name="s[proxy_extra_domains]" rows="5" spellcheck="false" placeholder="https://tiles.example.org/"' . ($disabled('proxy_extra_domains') ? ' disabled' : '') . '>' . escape($domains) . '</textarea>',
    'maps-proxy-domains', $note('proxy_extra_domains', Ui::t('maps_settings_proxy_domains_notice')))
    . Ui::field(Ui::t('maps_settings_cache_ttl'),
        Ui::input('s[cache_ttl]', (string) $addon->setting('cache_ttl'), 'maps-cache-ttl', ['type' => 'number', 'min' => 1, 'max' => 365, 'disabled' => $disabled('cache_ttl')]),
        'maps-cache-ttl', $note('cache_ttl', Ui::t('maps_settings_cache_ttl_notice')));

echo Ui::form($csrf, 'save',
    Ui::section(Ui::raw('maps_settings_frontend'), $frontend)
    . Ui::section(Ui::raw('maps_settings_defaults'), $defaults)
    . Ui::section(Ui::raw('maps_settings_proxy'), $proxy)
    . ($isAdmin ? '<p>' . Ui::button(Ui::t('maps_save'), 'primary') . '</p>' : ''));

// cache: measure / clear
$cache = $cacheInfo
    . '<div class="rex-button-toolbar">'
    . Ui::form($csrf, 'cache_size', Ui::button('<i class="rex-icon fa-solid fa-calculator" aria-hidden="true"></i> ' . Ui::t('maps_cache_size')))
    . ($isAdmin ? Ui::form($csrf, 'clear_cache', Ui::button('<i class="rex-icon fa-solid fa-trash" aria-hidden="true"></i> ' . Ui::t('maps_cache_clear'), 'danger', ['data-confirm' => Ui::raw('maps_cache_clear_confirm')])) : '')
    . '</div>';
echo Ui::section(Ui::raw('maps_cache'), $cache);

if ([] !== $fixed) {
    $list = '';
    foreach ($fixed as $k => $v) {
        $list .= '<li><code>' . escape($k) . '</code>: <code>' . escape(is_array($v) ? implode(', ', $v) : var_export($v, true)) . '</code></li>';
    }
    echo Ui::section(Ui::raw('maps_settings_code_example'), '<p>' . Ui::t('maps_settings_code_notice') . '</p><ul>' . $list . '</ul>');
}
