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

    /** Allowed colour keys of a theme */
    public const COLOR_KEYS = [
        'land', 'water', 'green', 'farmland',
        'road_major', 'road_minor', 'road_casing', 'rail',
        'building', 'outline',
        'label', 'label_halo', 'road_label',
        'route_line',
    ];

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
     * Bereinigt einen Theme-Namen auf alphanumerische Zeichen, Bindestrich und Unterstrich.
     */
    public static function sanitizeName(string $name): string
    {
        return strtolower((string) preg_replace('/[^a-z0-9_-]/i', '-', $name));
    }

    /**
     * Gibt alle gespeicherten Custom-Themes zurück.
     * @return array<string, array<string, mixed>>
     */
    public static function getCustomThemes(): array
    {
        // je Anfrage nur einmal lesen (Backend, jede Karte, jedes Picker-Feld fragen danach)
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
     * Schlanke Zuordnung Theme-Name → Basisstil (ohne Farbwerte).
     * Wird dem Frontend/Backend als JS-Konstante mitgegeben, damit
     * ein Custom-Theme-Name als `map-style` sofort mit dem korrekten
     * Basisstil geladen werden kann statt zunächst Liberty zu laden
     * und nach dem asynchronen Theme-Fetch per setStyle() zu korrigieren.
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
     * Liest ein einzelnes Theme aus dem Verzeichnis.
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
     * Speichert ein Theme. Validiert Name und Farben.
     * Alle Farb-Schlüssel sind optional — es muss mindestens einer gesetzt sein.
     * Unterstützt die vorhandenen 8 Legacy-Schlüssel und alle 13 erweiterten Schlüssel.
     *
     * @param array<string, mixed> $colors
     */
    public static function saveTheme(string $name, array $colors, ?string $baseStyle = null): bool
    {
        $name = self::sanitizeName($name);
        if ($name === '') {
            return false;
        }

        // Nur bekannte Farb-Schlüssel zulassen; vorhandene Werte müssen gültige Hex-Farben sein
        $validated    = [];
        $hasAnyColor  = false;
        foreach (self::COLOR_KEYS as $key) {
            if (!isset($colors[$key]) || $colors[$key] === '') {
                continue; // Optionale Schlüssel dürfen fehlen
            }
            $value = (string) $colors[$key];
            // Nur CSS-Hex-Farben akzeptieren (#rgb, #rrggbb, #rrggbbaa)
            if (!preg_match('/^#[0-9a-fA-F]{3,8}$/', $value)) {
                return false;
            }
            $validated[$key] = $value;
            $hasAnyColor = true;
        }

        if (!$hasAnyColor) {
            return false;
        }

        // Halo-Stärke (numerisch, 0–6)
        if (isset($colors['halo_width']) && $colors['halo_width'] !== '') {
            $validated['halo_width'] = max(0.0, min(6.0, round((float) $colors['halo_width'], 1)));
        }

        // customize_outlines (Boolean; FormData sendet 'true'/'false' als String)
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

        self::$cache = null;

        return File::put(self::getThemesDir() . '/' . $name . '.json', (string) json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    }

    /**
     * Löscht ein gespeichertes Theme.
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
     * Import a theme from exported JSON ({name, base_style, colors}); returns the stored name or null.
     */
    public static function import(string $json, string $nameOverride = ''): ?string
    {
        $imported = json_decode($json, true);
        if (!is_array($imported) || !isset($imported['colors']) || !is_array($imported['colors'])) {
            return null;
        }
        $name = '' !== $nameOverride ? $nameOverride : (string) ($imported['name'] ?? '');
        $base = is_string($imported['base_style'] ?? null) ? $imported['base_style'] : '';

        return self::saveTheme($name, $imported['colors'], $base) ? self::sanitizeName($name) : null;
    }
}
