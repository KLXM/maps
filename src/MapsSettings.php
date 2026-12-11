<?php

namespace Klxm\Maps;

/**
 * Base of the settings in code ({@see AsMapsSettings}).
 *
 * settings() may return these keys (see MapsAddon::DEFAULTS), unknown keys and invalid values are ignored:
 * - load_frontend (bool): load the assets automatically on pages with a map or picker
 * - default_style (string): map style when an element has none (liberty, positron, …)
 * - default_theme (string): theme when an element has none ('' = none)
 * - language (string): language of map labels and picker ('' = language of the page)
 * - proxy_extra_domains (list<string>): further addresses the proxy may fetch (https://…/)
 * - cache_ttl (int): days tiles, fonts and styles stay in the proxy cache (1–365)
 * - cache_max_age (int): days after which unused cache files are deleted (cleanup, cronjob maps_cache_cleanup)
 * - cache_max_size (int): megabytes the proxy cache may use, the oldest files go first (0 = no limit)
 * - cache_warm_areas (list<array>): areas pre-filled by the cronjob maps_cache_warm, each
 *   ['name' => 'duisburg', 'bbox' => [west, south, east, north], 'minzoom' => 10, 'maxzoom' => 14, 'style' => '']
 */
abstract class MapsSettings
{
    /** @return array<string, mixed> */
    public function settings(): array
    {
        return [];
    }
}
