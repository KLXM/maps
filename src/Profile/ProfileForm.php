<?php

namespace Klxm\Maps\Profile;

use Klxm\Maps\Geo;

use function is_array;
use function is_numeric;
use function is_string;
use function json_decode;
use function trim;

/**
 * Fields of the profile builder (backend page "Profile"): one schema for the form, the server-side parser and the
 * live preview (data-attr / data-kind on the inputs, read by profile-builder.js). Attributes without a field go into
 * the JSON field "extra", so new attributes of the component just work. Pure – usable without REDAXO (tests).
 */
final class ProfileForm
{
    /**
     * Groups: lang key suffix → fields [attribute, kind, options]. Kinds: style, theme (selects), text, number
     * (options: min, max, step), flag (true), value (fixed value when checked, e.g. interactive="false"), select
     * (options: choices), json, center (lat/lng with picker).
     *
     * @var array<string, list<array{0: string, 1: string, 2?: array<string, mixed>}>>
     */
    public const array GROUPS = [
        'view' => [
            ['map-style', 'style'],
            ['theme', 'theme'],
            ['height', 'text', ['placeholder' => '400 · 60vh', 'pattern' => '\d{2,4}|\d{1,3}(\.\d+)?(px|vh|svh|dvh|rem|em|%)']],
            ['center', 'center'],
            ['zoom', 'number', ['min' => 0, 'max' => 22, 'step' => 0.5]],
            ['min-zoom', 'number', ['min' => 0, 'max' => 22, 'step' => 0.5]],
            ['max-zoom', 'number', ['min' => 0, 'max' => 22, 'step' => 0.5]],
            ['pitch', 'number', ['min' => 0, 'max' => 85, 'step' => 1]],
            ['bearing', 'number', ['min' => -180, 'max' => 180, 'step' => 1]],
            ['language', 'text', ['placeholder' => 'de', 'pattern' => '[a-z]{2}', 'maxlength' => 2]],
            ['dark-mode', 'select', ['choices' => ['auto', 'on', 'off']]],
        ],
        'controls' => [
            ['fullscreen', 'flag'],
            ['locate', 'flag'],
            ['3d', 'flag'],
            ['show-satellite', 'flag'],
            ['map-apps', 'flag'],
            ['export', 'value', ['value' => 'png']],
            ['no-navigation', 'flag'],
            ['interactive', 'value', ['value' => 'false']],
            ['scroll-protection', 'value', ['value' => 'off']],
            ['controls-position', 'select', ['choices' => ['top-left', 'top-right', 'bottom-left', 'bottom-right']]],
        ],
        'markers' => [
            ['cluster', 'text', ['placeholder' => 'on · off · 100', 'pattern' => 'on|off|true|\d{1,5}|left|right|top-left|top-right|bottom-left|bottom-right']],
            ['marker-list', 'flag'],
            ['marker-search', 'flag'],
            ['marker-filter', 'flag'],
            ['marker-near', 'flag'],
            ['text-alternative', 'value', ['value' => 'visible']],
            ['fit-bounds', 'value', ['value' => 'false']],
            ['markers', 'json', ['placeholder' => '[{"lat": 51.43, "lng": 6.77, "title": "…", "popup": "…"}]']],
        ],
        'data' => [
            ['geojson', 'text', ['placeholder' => 'https://… .geojson']],
            ['geojson-color', 'text', ['placeholder' => '#c0392b', 'pattern' => '#[0-9a-fA-F]{3,8}']],
            ['geojson-opacity', 'number', ['min' => 0, 'max' => 1, 'step' => 0.05]],
            ['geojson-popup', 'text', ['placeholder' => 'name']],
        ],
        'route' => [
            ['route-panel', 'flag'],
            ['route-mode', 'select', ['choices' => ['walking', 'cycling']]],
            ['route-to', 'text', ['placeholder' => '51.43,6.77']],
            ['route-to-locked', 'flag'],
            ['route-no-steps', 'flag'],
        ],
        'theme_colors' => [
            ['theme-colors', 'json', ['placeholder' => '{"land": "#f4f1ea", "accent": "#c0392b"}']],
            ['theme-colors-dark', 'json', ['placeholder' => '{"land": "#24252d"}']],
        ],
    ];

    /**
     * Field definitions by attribute.
     *
     * @return array<string, array{0: string, 1: string, 2?: array<string, mixed>}>
     */
    public static function fields(): array
    {
        $fields = [];
        foreach (self::GROUPS as $group) {
            foreach ($group as $field) {
                $fields[$field[0]] = $field;
            }
        }

        return $fields;
    }

    /**
     * Attributes covered by a field (center covers lat and lng).
     *
     * @return list<string>
     */
    public static function covered(): array
    {
        $names = [];
        foreach (array_keys(self::fields()) as $name) {
            array_push($names, ...('center' === $name ? ['lat', 'lng'] : [$name]));
        }

        return $names;
    }

    /**
     * Posted form → attributes. Returns the attributes and the attributes with invalid input ($errors).
     *
     * @param array<mixed> $posted values of attr[…]
     * @param string $extra JSON object with further attributes
     * @param list<string> $errors attributes with invalid input
     * @return array<string, scalar|array<mixed>>
     */
    public static function parse(array $posted, string $extra, array &$errors = []): array
    {
        $attributes = [];
        $extraValues = [];
        if ('' !== trim($extra)) {
            $decoded = json_decode($extra, true);
            if (is_array($decoded) && !array_is_list($decoded)) {
                $extraValues = $decoded;
            } else {
                $errors[] = 'extra';
            }
        }
        // further attributes first, the fields win
        foreach (Profile::cleanAttributes($extraValues) as $name => $value) {
            if (!in_array($name, self::covered(), true)) {
                $attributes[$name] = $value;
            }
        }

        foreach (self::fields() as $name => $field) {
            $raw = $posted[$name] ?? null;
            if (is_array($raw) || null === $raw) {
                continue;
            }
            $raw = trim((string) $raw);
            if ('' === $raw) {
                continue;
            }
            $options = $field[2] ?? [];
            switch ($field[1]) {
                case 'flag':
                    $attributes[$name] = true;
                    break;
                case 'value':
                    $attributes[$name] = (string) $options['value'];
                    break;
                case 'number':
                    if (!is_numeric($raw)) {
                        $errors[] = $name;
                        break;
                    }
                    $number = max((float) ($options['min'] ?? -1e9), min((float) ($options['max'] ?? 1e9), (float) $raw));
                    $attributes[$name] = floor($number) === $number && !str_contains($raw, '.') ? (int) $number : $number;
                    break;
                case 'center':
                    $point = Geo::parse($raw);
                    if (null === $point) {
                        $errors[] = $name;
                        break;
                    }
                    $attributes['lat'] = $point->lat;
                    $attributes['lng'] = $point->lng;
                    break;
                case 'json':
                    $decoded = json_decode($raw, true);
                    if (!is_array($decoded)) {
                        $errors[] = $name;
                        break;
                    }
                    $attributes[$name] = $decoded;
                    break;
                case 'select':
                    if (!in_array($raw, $options['choices'] ?? [], true)) {
                        $errors[] = $name;
                        break;
                    }
                    $attributes[$name] = $raw;
                    break;
                case 'style':
                case 'theme':
                    if (1 !== preg_match('style' === $field[1] ? '/^([a-z0-9_-]{1,60}|local:[a-z0-9_-]{1,60}(:[a-z]{1,12})?)$/' : '/^[a-z0-9_-]{1,60}$/', $raw)) {
                        $errors[] = $name;
                        break;
                    }
                    $attributes[$name] = $raw;
                    break;
                default:
                    if (isset($options['pattern']) && 1 !== preg_match('~^(?:' . $options['pattern'] . ')$~', $raw)) {
                        $errors[] = $name;
                        break;
                    }
                    $attributes[$name] = 'cluster' === $name && in_array($raw, ['on', 'true'], true) ? true : $raw;
            }
        }

        return Profile::cleanAttributes($attributes);
    }

    /**
     * Attributes → values of the form fields (attr[…]) and the JSON of the further attributes.
     *
     * @param array<string, scalar|array<mixed>> $attributes
     * @return array{fields: array<string, string>, extra: string}
     */
    public static function values(array $attributes): array
    {
        $fields = [];
        foreach (self::fields() as $name => $field) {
            if ('center' === $name) {
                if (is_numeric($attributes['lat'] ?? null) && is_numeric($attributes['lng'] ?? null)) {
                    $fields[$name] = $attributes['lat'] . ',' . $attributes['lng'];
                }
                continue;
            }
            if (!isset($attributes[$name])) {
                continue;
            }
            $value = $attributes[$name];
            $fields[$name] = match (true) {
                is_array($value) => (string) json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT),
                true === $value => 'cluster' === $name ? 'on' : '1',
                default => is_string($value) ? $value : (string) json_encode($value),
            };
        }
        $extra = array_diff_key($attributes, array_flip(self::covered()));

        return ['fields' => $fields, 'extra' => [] === $extra ? '' : (string) json_encode($extra, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT)];
    }

    /**
     * Picker defaults from the form (picker[style|theme|zoom]).
     *
     * @param array<mixed> $posted
     * @return array<string, string|float>
     */
    public static function parsePicker(array $posted): array
    {
        $picker = [];
        foreach (['style', 'theme', 'zoom', 'language'] as $key) {
            if (is_string($posted[$key] ?? null) && '' !== trim($posted[$key])) {
                $picker[$key] = trim($posted[$key]);
            }
        }

        return Profile::cleanPicker($picker);
    }
}
