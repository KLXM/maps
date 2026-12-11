<?php

namespace Klxm\Maps\Form;

use Attribute;
use Klxm\Maps\Geo;
use Klxm\Maps\Maps;
use Klxm\Maps\Point;
use Override;
use Redaxo\Core\Form\BoundField;
use Redaxo\Core\Form\Field\Field;
use Redaxo\Core\Form\InvalidValueException;
use Redaxo\Core\Form\ValueType;
use Redaxo\Core\Form\Widget\Input;
use Redaxo\Core\Translation\Translatable;
use Redaxo\Core\View\HtmlAttributes;
use Redaxo\Core\View\Renderable;

use function is_string;

/**
 * Coordinates with map picker for core forms (modules, own form classes) – one line:
 *
 *     #[Location('Ort')]
 *     public string $position = '';      // "51.430000,6.770000"
 *
 *     #[Location('Ort', style: 'positron', zoom: 14)]
 *     public ?Point $place = null;       // Klxm\Maps\Point
 *
 * The value is stored as "lat,lng" (6 decimals); input like "51.43, 6.77" is accepted and normalized.
 */
#[Attribute(Attribute::TARGET_PROPERTY)]
class Location extends Field
{
    public function __construct(
        string|Renderable $label,
        string|Renderable|null $note = null,
        bool $required = false,
        ?string $key = null,
        /** Map style of the picker (default: setting default_style) */
        public readonly ?string $style = null,
        /** Preselected theme of the picker */
        public readonly ?string $theme = null,
        /** Start zoom without a value */
        public readonly ?float $zoom = null,
        /** Profile of the picker map (see #[AsMapsProfile]) */
        public readonly ?string $profile = null,
    ) {
        parent::__construct($label, $note, $required, $key);
    }

    #[Override]
    public function supports(ValueType $type): bool
    {
        return $type->isAnyOf('string', Point::class);
    }

    #[Override]
    public function toRaw(mixed $value): string
    {
        return $value instanceof Point ? $value->toValue() : (is_string($value) ? $value : '');
    }

    #[Override]
    public function fromRaw(string|array|null $raw, ValueType $type): string|Point|null
    {
        if (!is_string($raw ?? '')) {
            throw new InvalidValueException(new Translatable('form_invalid_value'));
        }
        $raw = trim((string) $raw);
        if ('' === $raw) {
            return $type->is(Point::class) || $type->nullable ? null : '';
        }
        $point = Geo::parse($raw) ?? throw new InvalidValueException(new Translatable('maps_invalid_location'));

        return $type->is(Point::class) ? $point : $point->toValue();
    }

    #[Override]
    public function encode(mixed $value): ?string
    {
        $raw = $this->toRaw($value);

        return '' === $raw ? null : $raw;
    }

    #[Override]
    public function decode(mixed $stored, ValueType $type): string|Point|null
    {
        $point = Geo::parse($stored);
        if ($type->is(Point::class)) {
            return $point;
        }

        return null === $point ? ($type->nullable ? null : '') : $point->toValue();
    }

    #[Override]
    public function widget(BoundField $field): Input
    {
        $options = array_filter(['style' => $this->style, 'theme' => $this->theme, 'zoom' => $this->zoom, 'profile' => $this->profile], static fn ($v) => null !== $v);
        $attributes = Maps::pickerAttributes($options);
        $attributes['placeholder'] = \Redaxo\Core\Translation\I18n::rawMsg('maps_picker_placeholder');

        return new Input(
            $field->inputName,
            is_string($field->raw) ? $field->raw : '',
            $field->id,
            'text',
            $this->required,
            $field->disabled,
            new HtmlAttributes($attributes),
        );
    }
}
