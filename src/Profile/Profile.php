<?php

namespace Klxm\Maps\Profile;

use function array_is_list;
use function in_array;
use function is_array;
use function is_bool;
use function is_float;
use function is_int;
use function is_numeric;
use function is_string;
use function max;
use function min;
use function preg_match;
use function str_starts_with;

/**
 * A map profile: a named bundle of <vectormap> attributes (plain array, so new attributes of the component just work)
 * plus the defaults of the coordinate picker. Pure – usable without REDAXO (tests).
 *
 *     ['label' => 'Filialen', 'description' => '…',
 *      'attributes' => ['map-style' => 'positron', 'cluster' => true, 'height' => '60vh', 'max-zoom' => 18],
 *      'picker' => ['style' => 'positron', 'zoom' => 14.0]]
 */
final readonly class Profile
{
    /** Profile from a class with #[AsMapsProfile] (not of this addon) */
    public const string SOURCE_CODE = 'code';

    /** Saved on the backend page "Profile" (addon config) */
    public const string SOURCE_CONFIG = 'config';

    /** Shipped with the addon (Klxm\Maps\Profile\Builtin) */
    public const string SOURCE_BUILTIN = 'builtin';

    public const string NAME_PATTERN = '/^[a-z0-9][a-z0-9_-]*(\.[a-z0-9][a-z0-9_-]*)?$/';

    public const int NAME_MAX = 60;

    /** Attributes a profile must not set: the profile reference itself, identity, inline styles (CSP), event handlers */
    private const array FORBIDDEN = ['profile', 'id', 'class', 'style', 'is', 'slot', 'data-maps-profile'];

    private const array PICKER_KEYS = ['style', 'theme', 'zoom', 'language'];

    /**
     * @param array<string, scalar|array<mixed>> $attributes
     * @param array<string, string|float> $picker
     */
    public function __construct(
        public string $name,
        public string $label = '',
        public string $description = '',
        public array $attributes = [],
        public array $picker = [],
        public string $source = self::SOURCE_CONFIG,
        /** Class of a profile from code */
        public ?string $class = null,
        public int $priority = 0,
    ) {}

    public static function isValidName(string $name): bool
    {
        return strlen($name) <= self::NAME_MAX && 1 === preg_match(self::NAME_PATTERN, $name);
    }

    /** Valid name of an attribute a profile may set */
    public static function isAllowedAttribute(string $name): bool
    {
        return 1 === preg_match('/^[a-z0-9][a-z0-9-]*$/', $name) && !str_starts_with($name, 'on') && !in_array($name, self::FORBIDDEN, true)
            || 1 === preg_match('/^(aria|data)-[a-z0-9-]+$/', $name) && 'data-maps-profile' !== $name;
    }

    /**
     * Only allowed names with usable values: scalars and arrays (JSON); null and false are dropped.
     *
     * @param array<mixed> $attributes
     * @return array<string, scalar|array<mixed>>
     */
    public static function cleanAttributes(array $attributes): array
    {
        $clean = [];
        foreach ($attributes as $name => $value) {
            $name = (string) $name;
            if (!self::isAllowedAttribute($name) || null === $value || false === $value) {
                continue;
            }
            if (is_string($value) || is_bool($value) || is_int($value) || is_float($value) || is_array($value)) {
                $clean[$name] = $value;
            }
        }

        return $clean;
    }

    /**
     * Defaults of the picker: style, theme (keys), zoom (0–22), language (two letters).
     *
     * @param array<mixed> $picker
     * @return array<string, string|float>
     */
    public static function cleanPicker(array $picker): array
    {
        $clean = [];
        foreach (['style', 'theme'] as $key) {
            // style may be a local map: local:<archive>[:<flavor>]
            if (is_string($picker[$key] ?? null) && 1 === preg_match('style' === $key ? '/^([a-z0-9_-]{1,60}|local:[a-z0-9_-]{1,60}(:[a-z]{1,12})?)$/' : '/^[a-z0-9_-]{1,60}$/', $picker[$key])) {
                $clean[$key] = $picker[$key];
            }
        }
        if (isset($picker['zoom']) && is_numeric($picker['zoom'])) {
            $clean['zoom'] = max(0.0, min(22.0, (float) $picker['zoom']));
        }
        if (is_string($picker['language'] ?? null) && 1 === preg_match('/^[a-z]{2}$/', $picker['language'])) {
            $clean['language'] = $picker['language'];
        }

        return $clean;
    }

    /**
     * Profile from the stored array (addon config, import).
     *
     * @param array<mixed> $data
     */
    public static function fromArray(string $name, array $data, string $source = self::SOURCE_CONFIG): self
    {
        return new self(
            $name,
            is_string($data['label'] ?? null) ? $data['label'] : '',
            is_string($data['description'] ?? null) ? $data['description'] : '',
            self::cleanAttributes(is_array($data['attributes'] ?? null) ? $data['attributes'] : []),
            self::cleanPicker(is_array($data['picker'] ?? null) ? $data['picker'] : []),
            $source,
        );
    }

    /** @return array{label: string, description: string, attributes: array<string, scalar|array<mixed>>, picker: array<string, string|float>} */
    public function toArray(): array
    {
        return ['label' => $this->label, 'description' => $this->description, 'attributes' => $this->attributes, 'picker' => $this->picker];
    }

    public function displayLabel(): string
    {
        return '' !== $this->label ? $this->label : $this->name;
    }

    /**
     * Attributes of an element using this profile: the profile first, the element's own attributes win
     * (null/false of the element removes an attribute of the profile).
     *
     * @param array<string, scalar|array<mixed>|null> $element
     * @return array<string, scalar|array<mixed>|null>
     */
    public function apply(array $element): array
    {
        unset($element['profile']);
        $merged = array_replace($this->attributes, $element);

        return ['data-maps-profile' => $this->name] + $merged;
    }

    /**
     * Options of the picker: the picker defaults, else style/theme/zoom/language of the map attributes.
     *
     * @return array<string, string|float>
     */
    public function pickerOptions(): array
    {
        $fallback = [
            'style' => $this->attributes['map-style'] ?? null,
            'theme' => $this->attributes['theme'] ?? null,
            'zoom' => $this->attributes['zoom'] ?? null,
            'language' => $this->attributes['language'] ?? null,
        ];

        return array_intersect_key(self::cleanPicker($this->picker + $fallback), array_flip(self::PICKER_KEYS));
    }

    /** With other attributes (e.g. after editing) */
    public function withAttributes(array $attributes): self
    {
        return new self($this->name, $this->label, $this->description, self::cleanAttributes($attributes), $this->picker, $this->source, $this->class, $this->priority);
    }

    /**
     * Resolution order: profiles from code first, then the built-in ones (a profile saved in the backend under the
     * same name replaces the built-in one), then the remaining saved ones. A saved profile with the name of a code
     * profile is hidden (isShadowed). Pure.
     *
     * @param array<string, self> $code
     * @param array<string, self> $config
     * @param array<string, self> $builtin
     * @return array<string, self>
     */
    public static function resolve(array $code, array $config, array $builtin): array
    {
        $all = $code;
        foreach ($builtin as $name => $profile) {
            $all[$name] ??= $config[$name] ?? $profile;
        }
        foreach ($config as $name => $profile) {
            $all[$name] ??= $profile;
        }

        return $all;
    }

    /** Is a value a list of scalars (one line in exports)? */
    public static function isScalarList(mixed $value): bool
    {
        return is_array($value) && array_is_list($value) && [] === array_filter($value, is_array(...));
    }
}
