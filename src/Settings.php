<?php

namespace Klxm\Maps;

use Klxm\Maps\Cache\WarmArea;

use function array_key_exists;
use function in_array;
use function is_array;
use function is_bool;
use function is_numeric;
use function is_string;
use function max;
use function min;
use function preg_match;

/**
 * Settings of the addon: defaults, cleaning and merging. Values from code (#[AsMapsSettings]) win over the stored
 * ones of the settings page, both fall back to DEFAULTS. Pure functions – usable without REDAXO (tests).
 */
final class Settings
{
    public const array DEFAULTS = [
        'load_frontend' => true,
        'default_style' => 'liberty',
        'default_theme' => '',
        'language' => '',
        // scroll protection of the maps: the page scrolls over a map, Ctrl/⌘ + wheel zooms (attribute scroll-protection)
        'scroll_protection' => true,
        'proxy_extra_domains' => [],
        'cache_ttl' => 30,
        'cache_max_age' => 60,
        'cache_max_size' => 0,
        'cache_warm_areas' => [],
        // largest extract of the offline assistant (MB)
        'offline_max_mb' => 2048,
    ];

    /** Map styles (key → label key of the lang files); custom themes are valid as style too */
    public const array STYLES = [
        'liberty' => 'Liberty',
        'bright' => 'Bright',
        'positron' => 'Positron',
        'dark' => 'Dark',
        'fiord' => 'Fiord',
        'versatiles-colorful' => 'VersaTiles Colorful',
        'versatiles-gray' => 'VersaTiles Gray',
        'versatiles-colorful-dark' => 'VersaTiles Colorful Dark',
        'versatiles-gray-dark' => 'VersaTiles Gray Dark',
        'basemap-de' => 'basemap.de',
        'basemap-de-gray' => 'basemap.de Grau',
        'basemap-de-relief' => 'basemap.de Relief',
        'satellite' => 'Satellite',
    ];

    /**
     * Only known keys with valid values; everything else is dropped.
     *
     * @param array<mixed> $settings
     * @return array<string, mixed>
     */
    public static function clean(array $settings): array
    {
        $clean = [];
        foreach (['load_frontend', 'scroll_protection'] as $k) {
            if (array_key_exists($k, $settings)) {
                $v = $settings[$k];
                $clean[$k] = is_bool($v) ? $v : in_array($v, [1, '1', 'true', 'on', 'yes'], true);
            }
        }
        foreach (['default_style', 'default_theme'] as $k) {
            // style may be a local map: local:<archive>[:<flavor>]
            if (array_key_exists($k, $settings) && is_string($settings[$k]) && 1 === preg_match('default_style' === $k ? '/^([a-z0-9_-]{0,60}|local:[a-z0-9_-]{1,60}(:[a-z]{1,12})?)$/' : '/^[a-z0-9_-]{0,60}$/', $settings[$k])) {
                $clean[$k] = $settings[$k];
            }
        }
        if (isset($clean['default_style']) && '' === $clean['default_style']) {
            unset($clean['default_style']);
        }
        if (array_key_exists('language', $settings) && is_string($settings['language']) && 1 === preg_match('/^([a-z]{2})?$/', $settings['language'])) {
            $clean['language'] = $settings['language'];
        }
        if (array_key_exists('proxy_extra_domains', $settings) && is_array($settings['proxy_extra_domains'])) {
            $clean['proxy_extra_domains'] = ProxyRules::normalizeDomains($settings['proxy_extra_domains']);
        }
        if (array_key_exists('cache_ttl', $settings) && is_numeric($settings['cache_ttl'])) {
            $clean['cache_ttl'] = max(1, min(365, (int) $settings['cache_ttl']));
        }
        if (array_key_exists('cache_max_age', $settings) && is_numeric($settings['cache_max_age'])) {
            $clean['cache_max_age'] = max(1, min(3650, (int) $settings['cache_max_age']));
        }
        if (array_key_exists('cache_max_size', $settings) && is_numeric($settings['cache_max_size'])) {
            $clean['cache_max_size'] = max(0, min(1_000_000, (int) $settings['cache_max_size']));
        }
        if (array_key_exists('cache_warm_areas', $settings) && is_array($settings['cache_warm_areas'])) {
            $clean['cache_warm_areas'] = WarmArea::cleanList($settings['cache_warm_areas']);
        }

        if (array_key_exists('offline_max_mb', $settings) && is_numeric($settings['offline_max_mb'])) {
            $clean['offline_max_mb'] = max(10, min(1_000_000, (int) $settings['offline_max_mb']));
        }

        return $clean;
    }

    /**
     * Value of a setting: from code, otherwise stored, otherwise the default.
     *
     * @param array<string, mixed> $fixed cleaned settings from code
     * @param array<string, mixed> $stored cleaned stored settings
     */
    public static function value(string $key, array $fixed, array $stored): mixed
    {
        if (array_key_exists($key, $fixed)) {
            return $fixed[$key];
        }
        if (array_key_exists($key, $stored)) {
            return $stored[$key];
        }

        return self::DEFAULTS[$key] ?? null;
    }
}
