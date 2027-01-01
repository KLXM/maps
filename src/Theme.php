<?php

declare(strict_types=1);

namespace Klxm\Maps;

/**
 * Theme colours without REDAXO: completes partial themes exactly like vmDeriveThemeColors() / vmDarkThemeColors() in
 * assets/build/vectormaps.module.js (both are tested against the same expectations).
 */
final class Theme
{
    /** Colour keys of a theme, same order as VM_THEME_COLOR_KEYS in the component */
    public const array KEYS = [
        'land', 'water', 'green', 'farmland',
        'road_major', 'road_minor', 'road_casing', 'rail',
        'building', 'outline',
        'label', 'label_halo', 'road_label',
        'route_line', 'boundary', 'accent',
    ];

    /**
     * Colours of the built-in themes – same values as VM_BUILT_IN_THEMES in assets/build/vectormaps.module.js
     * (ThemeTest compares both). Used by the server-side SVG maps.
     */
    public const array BUILT_IN = [
        'dark' => [
            'land' => '#24252d', 'water' => '#2a5279', 'green' => '#2c4a33', 'farmland' => '#27342b',
            'road_major' => '#7e90b0', 'road_minor' => '#4f5368', 'road_casing' => '#15151b', 'rail' => '#5f6078',
            'building' => '#2d2d39', 'outline' => '#3a3a48', 'label' => '#d0dae6', 'label_halo' => '#24252d',
            'road_label' => '#d8e2ee', 'route_line' => '#6cbcea',
        ],
        'redaxo' => [
            'land' => '#f2f5f8', 'water' => '#8fc6eb', 'green' => '#9cc388', 'farmland' => '#cfe0b3',
            'road_major' => '#4b9ad9', 'road_minor' => '#eef3f8', 'road_casing' => '#8fb6d8', 'rail' => '#7a8a99',
            'building' => '#d8e1ea', 'outline' => '#b8c5d2', 'label' => '#2f3a45', 'label_halo' => '#f8fbff',
            'road_label' => '#2b4055', 'route_line' => '#3a7fb8',
        ],
        'bright' => [
            'land' => '#f7f4ee', 'water' => '#86c6ff', 'green' => '#8fcf7a', 'farmland' => '#cdebb3',
            'road_major' => '#f7b955', 'road_minor' => '#fff9ec', 'road_casing' => '#d9bf8b', 'rail' => '#9d8f80',
            'building' => '#d9d0c3', 'outline' => '#b5aa9a', 'label' => '#2d2b27', 'label_halo' => '#fdfaf3',
            'road_label' => '#3a342c', 'route_line' => '#1f7bbf',
        ],
        'warm' => [
            'land' => '#f4ead6', 'water' => '#a8c8e0', 'green' => '#9abf6a', 'farmland' => '#cfe8a0',
            'road_major' => '#e0a048', 'road_minor' => '#e8d8b8', 'road_casing' => '#c89040', 'rail' => '#c09060',
            'building' => '#d0b88c', 'outline' => '#c0a878', 'label' => '#3c2c18', 'label_halo' => '#f4ead6',
            'road_label' => '#3c2c18', 'route_line' => '#c05820',
        ],
        'mono' => [
            'land' => '#eeeeee', 'water' => '#c0ccd4', 'green' => '#c4d4c0', 'farmland' => '#dce4d8',
            'road_major' => '#aaaaaa', 'road_minor' => '#d0d0d0', 'road_casing' => '#888888', 'rail' => '#909090',
            'building' => '#c4c4c4', 'outline' => '#aaaaaa', 'label' => '#282828', 'label_halo' => '#ffffff',
            'road_label' => '#222222', 'route_line' => '#444444',
        ],
    ];

    private const string LAND_LIGHT = '#f2efe9';
    private const string LAND_DARK = '#24272d';

    /** Lowest luminance of the land on dark maps (≈ #22252b), same as VM_DARK_LAND_MIN */
    private const float DARK_LAND_MIN = 0.018;
    private const string ACCENT_LIGHT = '#2b7095';
    private const string ACCENT_DARK = '#6cb4e4';

    /**
     * Complete a partial theme: every key of KEYS is returned. Given values are kept (trimmed), missing ones are
     * derived from land (background) and accent (falls back to route_line). halo_width and customize_outlines are
     * passed through.
     *
     * @param array<string, mixed> $colors
     * @return array<string, mixed>
     */
    public static function derive(array $colors): array
    {
        $given = static function (string $key) use ($colors): ?string {
            $value = $colors[$key] ?? null;
            return is_string($value) && '' !== trim($value) ? trim($value) : null;
        };
        $hex = static function (string $key) use ($given): ?string {
            $rgb = self::parseHex($given($key));
            return null === $rgb ? null : self::toHex($rgb);
        };

        $land = self::liftDarkLand($hex('land') ?? self::LAND_LIGHT);
        $dark = self::luminance($land) < 0.2;
        $ink = $dark ? '#ffffff' : '#000000';
        $accent = $hex('accent') ?? $hex('route_line') ?? ($dark ? self::ACCENT_DARK : self::ACCENT_LIGHT);
        $label = $hex('label') ?? self::mix($land, $ink, $dark ? 0.82 : 0.78);
        $green = $hex('green') ?? self::mix($land, $dark ? '#3a7048' : '#b5d29a', $dark ? 0.55 : 0.6);

        $derived = [
            'land' => $land,
            'water' => self::mix($land, $dark ? '#2f6fa8' : '#8fc1e8', $dark ? 0.6 : 0.7),
            'green' => $green,
            'farmland' => self::mix($land, $green, 0.45),
            'road_major' => self::mix($land, '#ffffff', $dark ? 0.48 : 0.85),
            'road_minor' => self::mix($land, '#ffffff', $dark ? 0.24 : 0.55),
            'road_casing' => self::mix($land, '#000000', $dark ? 0.35 : 0.16),
            'rail' => self::mix($land, $label, 0.4),
            'building' => self::mix($land, $ink, $dark ? 0.06 : 0.09),
            'outline' => self::mix($land, $ink, $dark ? 0.12 : 0.18),
            'label' => $label,
            'label_halo' => $land,
            'road_label' => self::mix($label, $land, 0.15),
            'route_line' => $accent,
            'boundary' => self::mix($land, $label, 0.45),
            'accent' => $accent,
        ];

        $out = [];
        foreach (self::KEYS as $key) {
            $out[$key] = 'land' === $key && null !== $hex('land') ? $land : ($given($key) ?? $derived[$key]);
        }
        if (isset($colors['halo_width']) && '' !== $colors['halo_width']) {
            $out['halo_width'] = $colors['halo_width'];
        }
        if (isset($colors['customize_outlines']) && is_bool($colors['customize_outlines'])) {
            $out['customize_outlines'] = $colors['customize_outlines'];
        }
        return $out;
    }

    /**
     * Dark counterpart of a light theme: dark land, the accent of the light theme (lightened when too dark).
     * A theme that is dark already is only completed.
     *
     * @param array<string, mixed> $light
     * @return array<string, mixed>
     */
    public static function darkVariant(array $light): array
    {
        $l = self::derive($light);
        if (null !== self::parseHex($l['land']) && self::luminance($l['land']) < 0.2) {
            return $l;
        }
        $accentHex = null !== self::parseHex($l['accent']) ? $l['accent'] : self::ACCENT_LIGHT;
        $accent = self::luminance($accentHex) < 0.25
            ? self::mix($accentHex, '#ffffff', 0.35)
            : self::toHex(self::parseHex($accentHex) ?? [0, 0, 0]);
        $partial = ['land' => self::LAND_DARK, 'accent' => $accent];
        if (isset($l['customize_outlines'])) {
            $partial['customize_outlines'] = $l['customize_outlines'];
        }
        return self::derive($partial);
    }

    /**
     * Complete colours of a theme for light or dark, like the component resolves them:
     *  - array: own colours (theme-colors), dark → darkVariant()
     *  - built-in theme: its colours, dark → darkVariant() of its colours, the accent stays (vmDarkBuiltInColors());
     *    the built-in "dark" stays as it is
     *  - custom theme: $custom(name) returns the stored data (colors, dark), dark → its counterpart or darkVariant()
     *  - anything else: the neutral default (derive([])), dark → darkVariant([])
     *
     * @param string|array<string, mixed> $theme
     * @param (callable(string): ?array<string, mixed>)|null $custom
     * @return array<string, mixed>
     */
    public static function resolve(string|array $theme, bool $dark = false, ?callable $custom = null, int $depth = 0): array
    {
        if (is_array($theme)) {
            return $dark ? self::darkVariant($theme) : self::derive($theme);
        }
        if (isset(self::BUILT_IN[$theme])) {
            return $dark && 'dark' !== $theme ? self::darkVariant(self::BUILT_IN[$theme]) : self::derive(self::BUILT_IN[$theme]);
        }
        $data = '' !== $theme && null !== $custom && $depth < 3 ? $custom($theme) : null;
        if (is_array($data) && is_array($data['colors'] ?? null)) {
            if (!$dark) {
                return self::derive($data['colors']);
            }
            $counterpart = is_string($data['dark'] ?? null) ? $data['dark'] : '';

            return '' !== $counterpart && $counterpart !== $theme
                ? self::resolve($counterpart, false, $custom, $depth + 1)
                : self::darkVariant($data['colors']);
        }

        return $dark ? self::darkVariant([]) : self::derive([]);
    }

    /**
     * Dark land below DARK_LAND_MIN (near-black page backgrounds) is lifted towards white in steps of 1 %, keeping its
     * hue – like vmLiftDarkLand(); every other colour is returned as it is.
     */
    public static function liftDarkLand(string $land): string
    {
        if (null === self::parseHex($land) || self::luminance($land) >= self::DARK_LAND_MIN) {
            return $land;
        }
        $out = $land;
        for ($i = 1; $i <= 30 && self::luminance($out) < self::DARK_LAND_MIN; ++$i) {
            $out = self::mix($land, '#ffffff', $i / 100);
        }

        return $out;
    }

    /** Relative luminance (WCAG 2.x) of a hex colour, 0 … 1; non-hex → 1 */
    public static function luminance(string $hex): float
    {
        $rgb = self::parseHex($hex);
        if (null === $rgb) {
            return 1.0;
        }
        $c = array_map(static function (int $v): float {
            $s = $v / 255;
            return $s <= 0.03928 ? $s / 12.92 : (($s + 0.055) / 1.055) ** 2.4;
        }, $rgb);
        return 0.2126 * $c[0] + 0.7152 * $c[1] + 0.0722 * $c[2];
    }

    /** Contrast ratio of two hex colours (1 … 21) */
    public static function contrast(string $a, string $b): float
    {
        $la = self::luminance($a);
        $lb = self::luminance($b);
        return (max($la, $lb) + 0.05) / (min($la, $lb) + 0.05);
    }

    /** Mix two hex colours: 0 → $a, 1 → $b; non-hex input returns $a */
    public static function mix(string $a, string $b, float $t): string
    {
        $x = self::parseHex($a);
        $y = self::parseHex($b);
        if (null === $x || null === $y) {
            return $a;
        }
        $out = [];
        foreach ($x as $i => $c) {
            $out[] = $c + ($y[$i] - $c) * $t;
        }
        return self::toHex($out);
    }

    /** @return array{int, int, int}|null */
    public static function parseHex(?string $value): ?array
    {
        if (null === $value || 1 !== preg_match('/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i', trim($value), $m)) {
            return null;
        }
        $h = strtolower($m[1]);
        if (3 === strlen($h)) {
            $h = $h[0] . $h[0] . $h[1] . $h[1] . $h[2] . $h[2];
        }
        return [(int) hexdec(substr($h, 0, 2)), (int) hexdec(substr($h, 2, 2)), (int) hexdec(substr($h, 4, 2))];
    }

    /** @param array<int, int|float> $rgb */
    private static function toHex(array $rgb): string
    {
        $out = '#';
        foreach ($rgb as $c) {
            // half up like Math.floor(c + 0.5) in the component
            $out .= str_pad(dechex((int) min(255, max(0, floor($c + 0.5)))), 2, '0', STR_PAD_LEFT);
        }
        return $out;
    }
}
