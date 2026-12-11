<?php

namespace Klxm\Maps;

use Redaxo\Core\Filesystem\Dir;
use Redaxo\Core\Filesystem\File;
use Redaxo\Core\Translation\I18n;

/**
 * Custom map themes (colour palettes), stored as JSON files in the data folder of the addon (data/addons/maps/themes).
 */
final class ThemeManager
{
    /** Built-in themes (key → label) */
    public const BUILT_IN_THEME_CHOICES = [
        'dark' => 'Dark',
        'redaxo' => 'REDAXO',
        'bright' => 'Bright',
        'warm' => 'Warm',
        'mono' => 'Mono',
    ];

    /** Allowed colour keys of a theme (same as Theme::KEYS; boundary and accent are optional, new in maps) */
    public const COLOR_KEYS = Theme::KEYS;

    /** Base styles a theme may build on */
    public const BASE_STYLES = [
        'liberty', 'bright', 'positron', 'fiord', 'dark',
        'versatiles-colorful', 'versatiles-gray', 'versatiles-colorful-dark', 'versatiles-gray-dark',
        'basemap-de', 'basemap-de-gray', 'basemap-de-relief',
    ];

    /** @var array<string, array<string, mixed>>|null */
    private static ?array $cache = null;

    private static function getThemesDir(): string
    {
        $dir = MapsAddon::instance()->getDataPath('themes');
        if (!is_dir($dir)) {
            Dir::create($dir);
        }
        return $dir;
    }

    /**
     * Cleans a theme name: lowercase letters, digits, hyphen and underscore.
     */
    public static function sanitizeName(string $name): string
    {
        return strtolower((string) preg_replace('/[^a-z0-9_-]/i', '-', $name));
    }

    /**
     * All stored custom themes, name → data.
     * @return array<string, array<string, mixed>>
     */
    public static function getCustomThemes(): array
    {
        // read only once per request (backend, every map and every picker field ask for them)
        if (null !== self::$cache) {
            return self::$cache;
        }
        $dir    = self::getThemesDir();
        $themes = [];
        foreach (glob($dir . '/*.json') ?: [] as $file) {
            $name = pathinfo($file, PATHINFO_FILENAME);
            $raw  = File::get($file);
            if (null === $raw || '' === $raw) {
                continue;
            }
            $data = json_decode($raw, true);
            if (is_array($data)) {
                $themes[$name] = $data;
            }
        }
        return self::$cache = $themes;
    }

    /**
     * Slim map theme name → base style (without colours). Passed to the JS component, so that a custom theme name as
     * `map-style` loads the right base style at once instead of Liberty first and a setStyle() after fetching the theme.
     *
     * @return array<string, string>
     */
    public static function getBaseStyleMap(): array
    {
        $map = [];
        foreach (self::getCustomThemes() as $name => $theme) {
            $baseStyle = $theme['base_style'] ?? 'liberty';
            $map[$name] = is_string($baseStyle) && in_array($baseStyle, self::BASE_STYLES, true) ? $baseStyle : 'liberty';
        }
        return $map;
    }

    /**
     * Reads a single theme, null if it does not exist.
     * @return array<string, mixed>|null
     */
    public static function getTheme(string $name): ?array
    {
        $name = self::sanitizeName($name);
        if ($name === '') {
            return null;
        }
        $file = self::getThemesDir() . '/' . $name . '.json';
        $raw  = File::get($file);
        if (null === $raw || '' === $raw) {
            return null;
        }
        $data = json_decode($raw, true);
        return is_array($data) ? $data : null;
    }

    /**
     * @return array<string, string>
     */
    public static function getThemeChoices(bool $includeNone = false): array
    {
        $choices = $includeNone ? ['' => I18n::msg('maps_picker_no_theme')] : [];

        foreach (self::BUILT_IN_THEME_CHOICES as $key => $label) {
            $choices[$key] = $label;
        }

        foreach (self::getCustomThemes() as $name => $theme) {
            $label = (string) ($theme['name'] ?? $name);
            if (!isset($choices[$name])) {
                $choices[$name] = $label;
            }
        }

        return $choices;
    }

    /**
     * Saves a theme after validating name and colours. Every colour key is optional, at least one must be set; only
     * keys of COLOR_KEYS are kept.
     *
     * $dark names the dark counterpart (a built-in or another custom theme), used by maps in dark mode. When $dark is
     * null, $colors['dark'] is used (the theme editor posts it with the colours). Unknown names are dropped.
     *
     * @param array<string, mixed> $colors
     */
    public static function saveTheme(string $name, array $colors, ?string $baseStyle = null, ?string $dark = null): bool
    {
        $name = self::sanitizeName($name);
        if ($name === '') {
            return false;
        }
        if (null === $dark && is_string($colors['dark'] ?? null)) {
            $dark = $colors['dark'];
        }

        // only known colour keys; given values must be valid hex colours
        $validated    = [];
        $hasAnyColor  = false;
        foreach (self::COLOR_KEYS as $key) {
            if (!isset($colors[$key]) || $colors[$key] === '') {
                continue; // optional keys may be missing
            }
            $value = (string) $colors[$key];
            // CSS hex colours only (#rgb, #rrggbb, #rrggbbaa)
            if (!preg_match('/^#[0-9a-fA-F]{3,8}$/', $value)) {
                return false;
            }
            $validated[$key] = $value;
            $hasAnyColor = true;
        }

        if (!$hasAnyColor) {
            return false;
        }

        // halo width (number, 0–6)
        if (isset($colors['halo_width']) && $colors['halo_width'] !== '') {
            $validated['halo_width'] = max(0.0, min(6.0, round((float) $colors['halo_width'], 1)));
        }

        // customize_outlines (bool; FormData sends 'true'/'false' as string)
        if (isset($colors['customize_outlines'])) {
            $v = $colors['customize_outlines'];
            $validated['customize_outlines'] = ($v === true || $v === 1 || $v === '1' || $v === 'true');
        }

        $normalizedBaseStyle = 'liberty';
        if (is_string($baseStyle) && $baseStyle !== '') {
            $candidate = strtolower(trim($baseStyle));
            if (in_array($candidate, self::BASE_STYLES, true)) {
                $normalizedBaseStyle = $candidate;
            }
        }

        $data = [
            'name'       => $name,
            'base_style' => $normalizedBaseStyle,
            'colors'     => $validated,
            'created'    => date('Y-m-d H:i:s'),
        ];
        $darkName = self::validDarkName((string) $dark, $name);
        if (null !== $darkName) {
            $data['dark'] = $darkName;
        }

        self::$cache = null;

        return File::put(self::getThemesDir() . '/' . $name . '.json', (string) json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    }

    /**
     * The dark counterpart if it is usable: a built-in theme or an existing custom theme, not the theme itself.
     */
    private static function validDarkName(string $dark, string $self): ?string
    {
        $dark = self::sanitizeName(trim($dark));
        if ('' === $dark || $dark === $self) {
            return null;
        }
        if (isset(self::BUILT_IN_THEME_CHOICES[$dark]) || isset(self::getCustomThemes()[$dark])) {
            return $dark;
        }
        return null;
    }

    /**
     * Deletes a stored theme.
     */
    public static function deleteTheme(string $name): bool
    {
        $name = self::sanitizeName($name);
        if ($name === '') {
            return false;
        }
        self::$cache = null;

        return File::delete(self::getThemesDir() . '/' . $name . '.json');
    }

    /** Forget the themes read in this request (after saving/deleting) */
    public static function reset(): void
    {
        self::$cache = null;
    }

    /**
     * Import a theme from exported JSON ({name, base_style, colors, dark?}, also files of vector_maps for REDAXO 5);
     * returns the stored name or null. A dark counterpart that does not exist (yet) is dropped.
     */
    public static function import(string $json, string $nameOverride = ''): ?string
    {
        $imported = json_decode($json, true);
        if (!is_array($imported) || !isset($imported['colors']) || !is_array($imported['colors'])) {
            return null;
        }
        $name = '' !== $nameOverride ? $nameOverride : (string) ($imported['name'] ?? '');
        $base = is_string($imported['base_style'] ?? null) ? $imported['base_style'] : '';

        $dark = is_string($imported['dark'] ?? null) ? $imported['dark'] : '';

        return self::saveTheme($name, $imported['colors'], $base, $dark) ? self::sanitizeName($name) : null;
    }
}
