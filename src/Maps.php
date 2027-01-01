<?php

namespace Klxm\Maps;

use Klxm\Maps\Profile\Profiles;
use Klxm\Maps\Source\Sources;
use Klxm\Maps\Svg\SvgMaps;
use Redaxo\Core\Core;
use Redaxo\Core\Filesystem\Url;
use Redaxo\Core\Translation\I18n;

use function htmlspecialchars;
use function in_array;
use function is_array;
use function is_bool;
use function is_float;
use function is_string;
use function json_encode;
use function preg_match;
use function str_contains;

/**
 * Public PHP API of the maps – for templates, modules and other addons.
 *
 *     echo Maps::tag(['lat' => 51.43, 'lng' => 6.77, 'zoom' => 13, 'locate' => true]);
 *     echo Maps::map()->center(51.43, 6.77)->zoom(13)->marker(51.43, 6.77, 'Hier')->render();
 *
 * Assets are loaded automatically on pages containing a map or picker (setting load_frontend); tag(), map() and
 * pickerAttributes() make sure they are loaded on that page even when the setting is off.
 */
final class Maps
{
    /** Assets of the current request are needed (a map/picker was rendered via the API) */
    private static bool $needed = false;

    /** Assets of the current request were already written into the page */
    private static bool $written = false;

    /** Markers in the HTML that need the assets */
    public const array MARKERS = ['<vectormap', '<vector-map', 'data-vector-picker="1"', "data-vector-picker='1'"];

    /**
     * `<vectormap …>` element. Attribute values are escaped; true → bare attribute, false/null → omitted,
     * arrays → JSON (e.g. markers). $inner is HTML (e.g. an info window) and inserted as is.
     * 'profile' => 'stores' starts from a map profile, the other attributes win; 'source' => 'stores' adds the
     * places of a source (#[AsMapsSource]).
     *
     * @param array<string, scalar|array<mixed>|null> $attributes
     */
    public static function tag(array $attributes, string $inner = ''): string
    {
        self::needAssets();
        $attributes = isset($attributes['profile']) ? Profiles::expand($attributes) : $attributes;

        return self::element('vectormap', array_key_exists('source', $attributes) ? Sources::expandAttributes($attributes) : $attributes, $inner);
    }

    /** Fluent builder: Maps::map()->center(51.43, 6.77)->zoom(13)->marker(…)->render() */
    public static function map(): MapBuilder
    {
        return new MapBuilder();
    }

    /**
     * HTML element with escaped attributes (pure, no assets).
     *
     * @param array<string, scalar|array<mixed>|null> $attributes
     */
    public static function element(string $name, array $attributes, string $inner = ''): string
    {
        $html = '<' . $name;
        foreach ($attributes as $key => $value) {
            $key = (string) $key;
            if (null === $value || false === $value || 1 !== preg_match('/^[a-zA-Z_:][a-zA-Z0-9_:.-]*$/', $key)) {
                continue;
            }
            if (true === $value) {
                $html .= ' ' . $key;
                continue;
            }
            $html .= ' ' . $key . '="' . self::escape(self::attributeValue($value)) . '"';
        }

        return $html . '>' . $inner . '</' . $name . '>';
    }

    /** @param scalar|array<mixed> $value */
    public static function attributeValue(mixed $value): string
    {
        return match (true) {
            is_array($value) => (string) json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION),
            is_bool($value) => $value ? 'true' : 'false',
            is_float($value) => rtrim(rtrim(sprintf('%.7F', $value), '0'), '.'),
            default => (string) $value,
        };
    }

    public static function escape(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML5, 'UTF-8');
    }

    /**
     * Map styles: key → label (in the language of the backend user).
     *
     * @return array<string, string>
     */
    public static function styles(): array
    {
        $styles = Settings::STYLES;
        $styles['basemap-de-gray'] = 'basemap.de ' . I18n::rawMsg('maps_style_gray');
        $styles['basemap-de-relief'] = 'basemap.de ' . I18n::rawMsg('maps_style_relief');
        $styles['satellite'] = I18n::rawMsg('maps_style_satellite');

        // local maps: PMTiles archives on the own server (admin page maps/offline)
        return $styles + Offline::styles();
    }

    /**
     * Themes: built-in and custom ones, key → label.
     *
     * @return array<string, string>
     */
    public static function themes(): array
    {
        return ThemeManager::getThemeChoices(false);
    }

    /**
     * Address search on the server (Nominatim, cached).
     *
     * @return list<array{label: string, lat: float, lng: float}>
     */
    public static function geocode(string $query, string $language = 'de'): array
    {
        $out = [];
        foreach (Geo::geocode($query, $language) as $result) {
            $out[] = ['label' => $result->label, 'lat' => $result->point->lat, 'lng' => $result->point->lng];
        }

        return $out;
    }

    /**
     * Data attributes that turn a text input into a picker (button + map dialog, value "lat,lng").
     *
     * Options: style (map style), theme (preselected theme), themes (true = all, false = none, or key → label),
     * zoom (start zoom without a value), language (map labels), button (false = no button, open via JS API),
     * profile (map profile: its picker defaults fill the options not given), shapes (list or comma separated: point,
     * polygon, line, circle – the picker draws shapes and the value is a GeoJSON Feature, see Shape).
     *
     * @param array{style?: string, theme?: string, themes?: bool|array<string, string>, zoom?: int|float, language?: string, button?: bool, profile?: string, shapes?: string|list<string>} $options
     * @return array<string, string>
     */
    public static function pickerAttributes(array $options = []): array
    {
        self::needAssets();
        $profile = isset($options['profile']) && '' !== $options['profile'] ? Profiles::get((string) $options['profile']) : null;
        unset($options['profile']);
        if (null !== $profile) {
            $options += $profile->pickerOptions();
        }
        $themes = $options['themes'] ?? true;
        if (true === $themes) {
            $themes = self::themes();
        }
        $attributes = [
            'data-vector-picker' => '1',
            'data-vector-picker-style' => (string) ($options['style'] ?? MapsAddon::instance()->setting('default_style')),
            'data-vector-picker-theme' => (string) ($options['theme'] ?? MapsAddon::instance()->setting('default_theme')),
            'data-vector-picker-themes' => (string) json_encode(is_array($themes) ? $themes : [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'autocomplete' => 'off',
        ];
        if (isset($options['zoom'])) {
            $attributes['data-vector-picker-zoom'] = self::attributeValue((float) $options['zoom']);
        }
        if (isset($options['language']) && 1 === preg_match('/^[a-z]{2}$/', $options['language'])) {
            $attributes['data-vector-picker-language'] = $options['language'];
        }
        if (false === ($options['button'] ?? true)) {
            $attributes['data-vector-picker-button'] = '0';
        }
        if (null !== $profile) {
            $attributes['data-vector-picker-profile'] = $profile->name;
        }
        $shapes = self::shapeTypes($options['shapes'] ?? []);
        if ([] !== $shapes) {
            $attributes['data-vector-picker-shapes'] = implode(',', $shapes);
        }

        return $attributes;
    }

    /**
     * Known shape types of a list or comma separated string, in the given order.
     *
     * @param string|list<string> $shapes
     * @return list<string>
     */
    public static function shapeTypes(string|array $shapes): array
    {
        $list = is_array($shapes) ? $shapes : (preg_split('/[\s,]+/', $shapes) ?: []);
        $out = [];
        foreach ($list as $type) {
            $type = strtolower(trim((string) $type));
            if (in_array($type, Shape::TYPES, true) && !in_array($type, $out, true)) {
                $out[] = $type;
            }
        }

        return $out;
    }

    /**
     * Complete text input with picker (frontend forms, own backend pages).
     *
     * @param array<string, scalar|null> $attributes further attributes (id, class, required …)
     * @param array<string, mixed> $options see pickerAttributes()
     */
    public static function picker(string $name, string $value = '', array $attributes = [], array $options = []): string
    {
        $attrs = ['type' => 'text', 'name' => $name, 'value' => $value, 'placeholder' => I18n::rawMsg('maps_picker_placeholder')] + $attributes + self::pickerAttributes($options);
        $html = '<input';
        foreach ($attrs as $k => $v) {
            if (null === $v || false === $v) {
                continue;
            }
            $html .= ' ' . self::escape((string) $k) . (true === $v ? '' : '="' . self::escape((string) $v) . '"');
        }

        return $html . '>';
    }

    /**
     * `<link>`/`<script>` tags of the maps (CSP-safe: no inline script, the configuration travels in data
     * attributes of the loader). For pages that add maps or pickers dynamically, e.g. a frontend editor.
     * Repeated calls in one request return the tags only once.
     */
    public static function assets(): string
    {
        self::$written = true;
        $attrs = ['defer' => true, 'src' => self::assetUrl('build/vectormaps.js')] + self::loaderAttributes();
        $script = '<script';
        foreach ($attrs as $k => $v) {
            $script .= ' ' . $k . (true === $v ? '' : '="' . self::escape((string) $v) . '"');
        }

        return '<link rel="stylesheet" href="' . self::escape(self::assetUrl('maplibre/maplibre-gl.css')) . '">' . "\n"
            . '<link rel="stylesheet" href="' . self::escape(self::assetUrl('build/vectormaps.css')) . '">' . "\n"
            . $script . '></script>' . "\n";
    }

    /**
     * Configuration of the JS component: endpoints, base styles of the custom themes, texts, language, default style
     * and theme. In the backend it travels as rex.maps (Asset::setJsProperty), in the frontend as data attributes of
     * the loader script.
     *
     * @return array<string, string|array<string, string>>
     */
    public static function jsConfig(): array
    {
        $addon = MapsAddon::instance();
        $config = [
            'proxy' => self::endpoint('proxy', ['source' => MapsProxySource::NAME]),
            'theme' => self::endpoint('maps_theme'),
            // profiles of maps created in the browser (maps in the page HTML are expanded on the server)
            'profile' => self::endpoint('maps_profile'),
            'bases' => ThemeManager::getBaseStyleMap(),
            'i18n' => self::jsTexts(),
            'style' => (string) $addon->setting('default_style'),
            // version of the custom themes: part of the theme URL, so the browser may cache them
            'themes_v' => substr(md5((string) json_encode(ThemeManager::getCustomThemes())), 0, 10),
        ];
        // local maps (PMTiles archives): endpoint and name → version of the stored archives
        $archives = Offline::versions();
        if ([] !== $archives) {
            $config['pmtiles'] = self::endpoint('maps_pmtiles');
            $config['pmtiles_v'] = $archives;
        }
        if (null !== Core::getUser()) {
            // address search of the own server only for logged-in users (rate limit of Nominatim)
            $config['geocode'] = self::endpoint('maps_geocode');
        }
        if ('' !== $language = $addon->language()) {
            $config['lang'] = $language;
        }
        if ('' !== $theme = (string) $addon->setting('default_theme')) {
            $config['theme_default'] = $theme;
        }
        if (false === $addon->setting('scroll_protection')) {
            $config['scroll_protection'] = 'off';
        }

        return $config;
    }

    /**
     * jsConfig() as data attributes of the loader script.
     *
     * @return array<string, string>
     */
    public static function loaderAttributes(): array
    {
        $names = ['proxy' => 'data-maps-proxy', 'theme' => 'data-maps-theme', 'geocode' => 'data-maps-geocode', 'bases' => 'data-maps-bases',
            'i18n' => 'data-maps-i18n', 'lang' => 'data-maps-lang', 'style' => 'data-maps-style', 'theme_default' => 'data-maps-theme-default', 'themes_v' => 'data-maps-themes-v', 'profile' => 'data-maps-profile',
            'scroll_protection' => 'data-maps-scroll-protection',
            'pmtiles' => 'data-maps-pmtiles', 'pmtiles_v' => 'data-maps-pmtiles-v'];
        $attrs = [];
        foreach (self::jsConfig() as $key => $value) {
            if (isset($names[$key])) {
                $attrs[$names[$key]] = is_array($value) ? (string) json_encode((object) $value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : $value;
            }
        }

        return $attrs;
    }

    /**
     * Texts of the JS component: every key maps_js_* of the lang files (without the prefix), in the current language.
     *
     * @return array<string, string>
     */
    public static function jsTexts(): array
    {
        static $keys = null;
        if (null === $keys) {
            $keys = [];
            $lines = @file(MapsAddon::instance()->getPath('lang/de_de.lang'), FILE_IGNORE_NEW_LINES) ?: [];
            foreach ($lines as $line) {
                if (1 === preg_match('/^maps_js_([a-z0-9_]+)\s*=/', $line, $m)) {
                    $keys[] = $m[1];
                }
            }
        }
        $texts = [];
        foreach ($keys as $key) {
            $texts[$key] = I18n::rawMsg('maps_js_' . $key);
        }

        return $texts;
    }

    /** The current page needs the assets (also when load_frontend is off) */
    public static function needAssets(): void
    {
        self::$needed = true;
    }

    public static function assetsNeeded(): bool
    {
        return self::$needed;
    }

    /** Does the HTML contain a map or picker? */
    public static function containsMap(string $html): bool
    {
        foreach (self::MARKERS as $marker) {
            if (str_contains($html, $marker)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Output filter of the frontend: <vectormap profile="…"> gets the attributes of its profile; stylesheets before
     * </head>, loader before </body> – only on pages with a map or picker, and only if the setting load_frontend is on
     * or the API was used on this page.
     */
    public static function filter(string $html): string
    {
        if (!self::containsMap($html)) {
            return $html;
        }
        if (str_contains($html, 'profile')) {
            $html = Profiles::expandHtml($html);
        }
        if (str_contains($html, 'source')) {
            $html = Sources::expandHtml($html);
        }
        if (self::$written || (!self::$needed && !MapsAddon::instance()->setting('load_frontend'))) {
            return $html;
        }
        // already included by hand (Maps::assets() in the template)
        if (str_contains($html, '/vectormaps.js') || str_contains($html, '/vectormaps.min.js')) {
            return $html;
        }
        $tags = self::assets();
        [$css, $js] = [substr($tags, 0, (int) strpos($tags, '<script')), substr($tags, (int) strpos($tags, '<script'))];
        $html = str_contains($html, '</head>') ? preg_replace('~</head>~i', $css . '</head>', $html, 1) ?? $html : $css . $html;

        return str_contains($html, '</body>') ? preg_replace('~</body>(?!.*</body>)~is', $js . '</body>', $html, 1) ?? $html : $html . $js;
    }

    /**
     * Public address of an endpoint (api function), path-absolute ("/index.php?rex-api-call=…", also in a subfolder);
     * the browser resolves it against the page.
     *
     * @param array<string, string|int> $params
     */
    public static function endpoint(string $api, array $params = []): string
    {
        return self::basePath() . 'index.php?' . http_build_query(['rex-api-call' => $api] + $params, '', '&', PHP_QUERY_RFC3986);
    }

    /**
     * Address of an asset of the addon (path-absolute), in the frontend the minified file if present, with a version
     * from the file date.
     */
    public static function assetUrl(string $file, ?bool $min = null): string
    {
        $addon = MapsAddon::instance();
        $min ??= !Core::isBackend() || !Core::isDevMode();
        if ($min) {
            $minFile = (string) preg_replace('/\.(js|css)$/', '.min.$1', $file);
            if ($minFile !== $file && is_file($addon->getAssetsPath($minFile))) {
                $file = $minFile;
            }
        }
        $path = $addon->getAssetsPath($file);
        $url = Url::addonAssets('maps', $file);
        // the core gives a relative path ("../assets/…" in the backend) or, in the frontend, an absolute one
        // ("/assets/…"); only relative ones get the base path, otherwise "//assets/…" would be read as a host
        $url = str_starts_with($url, '/') ? $url : self::basePath() . (string) preg_replace('~^(\.\.?/)+~', '', $url);

        return $url . (is_file($path) ? '?v=' . substr(md5((string) filemtime($path)), 0, 8) : '');
    }

    /** Path of the frontend root with a trailing slash ("/" or "/subfolder/") */
    public static function basePath(): string
    {
        if (Core::hasRequest()) {
            $path = Core::getRequest()->getBasePath();
            if (Core::isBackend()) {
                $path = substr($path, 0, (int) strrpos($path, '/'));
            }

            return rtrim($path, '/') . '/';
        }
        $base = Core::getProject()->baseUrl;

        return null === $base ? '/' : rtrim((string) parse_url($base, PHP_URL_PATH), '/') . '/';
    }

    /**
     * Street map as SVG, rendered on the server – no JavaScript, for PDFs (dompdf), e-mails, preview images or pages
     * without scripts. Vector tiles of OpenFreeMap come through the proxy cache of the server; colours from a theme
     * ('auto' = default theme of the settings, a built-in or custom theme name, or own colours as array like
     * theme-colors). Markers: ['lat' => …, 'lng' => …, 'title' => …, 'label' => …, 'color' => '#…', 'url' => …] or Point.
     *
     * Options: dark (true = dark theme, 'auto' = light with a prefers-color-scheme style for standalone files),
     * labels (false = no names), print (dompdf-safe: generic font, square line ends), language (names, e.g. 'de'),
     * title (accessible name). The finished SVG is cached for a week.
     *
     *     echo Maps::static(new Point(50.9413, 6.9583), 15, 800, 450, 'auto', [['lat' => 50.9413, 'lng' => 6.9583, 'label' => 'Dom']]);
     *
     * @param string|array<string, mixed> $theme
     * @param list<array<string, mixed>|Point> $markers
     * @param array<string, mixed> $options
     */
    public static function static(Point $center, int|float $zoom, int $width, int $height, string|array $theme = 'auto', array $markers = [], array $options = []): string
    {
        return SvgMaps::street($center, (float) $zoom, $width, $height, $theme, $markers, $options);
    }

    /**
     * Address of the same map as SVG image (endpoint maps_svg, signed – only addresses of this server are rendered).
     *
     * @param string|array<string, mixed> $theme
     * @param list<array<string, mixed>|Point> $markers
     * @param array<string, mixed> $options see static()
     */
    public static function staticUrl(Point $center, int|float $zoom, int $width, int $height, string|array $theme = 'auto', array $markers = [], array $options = []): string
    {
        return SvgMaps::url(['kind' => 'street'] + SvgMaps::streetParams($center, (float) $zoom, $width, $height, $theme, $markers, $options));
    }

    /**
     * The map as image: <img> (lazy, with size and alternative text) – with option dark => 'auto' a <picture> whose
     * dark source follows prefers-color-scheme. CSP-safe, no script; e.g. as preview that loads the interactive map
     * on click.
     *
     * @param string|array<string, mixed> $theme
     * @param list<array<string, mixed>|Point> $markers
     * @param array<string, mixed> $options see static(), plus alt and class
     */
    public static function staticImage(Point $center, int|float $zoom, int $width, int $height, string|array $theme = 'auto', array $markers = [], array $options = []): string
    {
        $alt = is_string($options['alt'] ?? null) ? $options['alt'] : (string) ($options['title'] ?? I18n::rawMsg('maps_svg_title', (string) $center));
        $class = is_string($options['class'] ?? null) ? $options['class'] : 'vm-svg-image';
        $auto = 'auto' === ($options['dark'] ?? false);
        unset($options['alt'], $options['class']);
        $light = self::staticUrl($center, $zoom, $width, $height, $theme, $markers, ['dark' => $auto ? false : ($options['dark'] ?? false)] + $options);
        $img = '<img src="' . self::escape($light) . '" width="' . $width . '" height="' . $height . '" alt="' . self::escape($alt) . '" class="' . self::escape($class) . '" loading="lazy" decoding="async">';
        if (!$auto) {
            return $img;
        }
        $dark = self::staticUrl($center, $zoom, $width, $height, $theme, $markers, ['dark' => true] + $options);

        return '<picture><source media="(prefers-color-scheme: dark)" srcset="' . self::escape($dark) . '">' . $img . '</picture>';
    }

    /**
     * Region group as accessible SVG, rendered on the server: every region a link with its name (if it has one),
     * names as labels, colours of the group, attribution of the boundaries. Transparent by default – fits light and
     * dark pages; classes vm-svg-region, vm-svg-area, vm-svg-outline, vm-svg-label for own CSS.
     *
     * Options: width (800), height (default: from the shape), title, labels, place_labels, links (false = no links),
     * background (true = land colour of the theme), theme, dark, print (dompdf-safe; with background),
     * figure (true: <figure> with the SVG, a list of the regions as alternative and the attribution).
     * Empty string if the group does not exist.
     *
     * @param array<string, mixed> $options
     */
    public static function regionsSvg(string $key, array $options = []): string
    {
        $svg = SvgMaps::regions($key, $options);
        if (null === $svg) {
            return '';
        }
        if (true !== ($options['figure'] ?? false)) {
            return $svg;
        }
        $group = RegionGroupManager::get($key) ?? [];
        $items = '';
        foreach ((array) ($group['payload']['regions'] ?? []) as $region) {
            if (!is_array($region)) {
                continue;
            }
            $name = (string) ($region['name'] ?? '');
            $url = (string) ($region['url'] ?? '');
            $items .= '<li>' . ('' !== $url ? '<a href="' . self::escape($url) . '">' . self::escape($name) . '</a>' : self::escape($name)) . '</li>';
        }
        $attribution = SvgMaps::regionAttribution(is_array($group['geojson'] ?? null) ? $group['geojson'] : []);

        return '<figure class="vm-svg-figure">' . $svg . '<figcaption>'
            . ('' !== $items ? '<ul class="vm-svg-list" aria-label="' . self::escape(I18n::rawMsg('maps_svg_regions')) . '">' . $items . '</ul>' : '')
            . ('' !== $attribution ? '<p class="vm-svg-attribution">' . self::escape($attribution) . '</p>' : '')
            . '</figcaption></figure>';
    }

    /**
     * Address of a region group as SVG image (endpoint maps_svg, signed).
     *
     * @param array<string, mixed> $options see regionsSvg()
     */
    public static function regionsUrl(string $key, array $options = []): string
    {
        return SvgMaps::url(['kind' => 'regions', 'key' => RegionGroupManager::sanitizeKey($key)] + SvgMaps::regionParams($options));
    }

    /** Is this a valid style or theme key? */
    public static function isStyle(string $key): bool
    {
        return isset(Settings::STYLES[$key]) || in_array($key, array_keys(self::themes()), true)
            || (Offline::isLocalStyle($key) && Offline::exists(explode(':', $key)[1]));
    }

    /** @internal tests */
    public static function resetState(): void
    {
        self::$needed = false;
        self::$written = false;
    }
}
