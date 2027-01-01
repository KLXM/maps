<?php

/**
 * Settings: automatic loading, defaults (style, theme, language), proxy addresses, cache lifetime (the cache itself:
 * page "Cache").
 * Values set in code (#[AsMapsSettings]) are shown read-only and never stored.
 */

use Klxm\Maps\Backend\Ui;
use Klxm\Maps\Form\StyleChoices;
use Klxm\Maps\Form\ThemeChoices;
use Klxm\Maps\MapsAddon;
use Klxm\Maps\Settings;
use Redaxo\Core\Core;
use Redaxo\Core\Http\Request;
use Redaxo\Core\Security\CsrfToken;
use Redaxo\Core\View\Message;

use function Redaxo\Core\View\escape;

$addon = MapsAddon::instance();
$csrf = CsrfToken::factory('maps_settings');
$fixed = MapsAddon::fixedSettings();
$isAdmin = Core::requireUser()->admin;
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
        'scroll_protection' => !empty($in['scroll_protection']),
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
        'maps-language', $note('language', Ui::t('maps_settings_language_notice')))
    . Ui::field(Ui::t('maps_settings_scroll_protection'),
        Ui::check('s[scroll_protection]', (bool) $addon->setting('scroll_protection'), Ui::t('maps_settings_scroll_protection_option'), ['disabled' => $disabled('scroll_protection')]),
        '', $note('scroll_protection', Ui::t('maps_settings_scroll_protection_notice')));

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

if ([] !== $fixed) {
    $list = '';
    foreach ($fixed as $k => $v) {
        $list .= '<li><code>' . escape($k) . '</code>: <code>' . escape(is_array($v) ? implode(', ', $v) : var_export($v, true)) . '</code></li>';
    }
    echo Ui::section(Ui::raw('maps_settings_code_example'), '<p>' . Ui::t('maps_settings_code_notice') . '</p><ul>' . $list . '</ul>');
}
