<?php

namespace Klxm\Maps\Form;

use Attribute;
use Klxm\Maps\Maps;
use Klxm\Maps\Shape as ShapeData;
use Override;
use Redaxo\Core\Form\BoundField;
use Redaxo\Core\Form\Field\Field;
use Redaxo\Core\Form\InvalidValueException;
use Redaxo\Core\Form\ValueType;
use Redaxo\Core\Form\Widget\Input;
use Redaxo\Core\Translation\I18n;
use Redaxo\Core\Translation\Translatable;
use Redaxo\Core\View\HtmlAttributes;
use Redaxo\Core\View\Renderable;

use function is_array;
use function is_string;

/**
 * Shape with the map picker for core forms – polygon, line, circle (and point), stored as GeoJSON Feature text:
 *
 *     #[Shape('Liefergebiet', shapes: ['polygon', 'circle'])]
 *     public string $area = '';
 *
 *     #[Shape('Strecke', shapes: ['line'])]
 *     public ?array $route = null;          // parsed Feature (Klxm\Maps\Shape::parse())
 *
 * Draw it: Maps::map()->shape($area)->render(); check a point: Klxm\Maps\Shape::contains(Shape::parse($area), $point).
 */
#[Attribute(Attribute::TARGET_PROPERTY)]
class Shape extends Field
{
    /**
     * @param list<string> $shapes allowed kinds: polygon, line, circle, point (first = preselected)
     */
    public function __construct(
        string|Renderable $label,
        string|Renderable|null $note = null,
        bool $required = false,
        ?string $key = null,
        public readonly array $shapes = ['polygon', 'line', 'circle'],
        /** Map style of the picker (default: setting default_style) */
        public readonly ?string $style = null,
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
        return $type->isAnyOf('string', 'array');
    }

    #[Override]
    public function toRaw(mixed $value): string
    {
        if (is_array($value)) {
            $feature = ShapeData::parse($value);

            return null === $feature ? '' : ShapeData::toJson($feature);
        }

        return is_string($value) ? $value : '';
    }

    #[Override]
    public function fromRaw(string|array|null $raw, ValueType $type): string|array|null
    {
        if (!is_string($raw ?? '')) {
            throw new InvalidValueException(new Translatable('form_invalid_value'));
        }
        $raw = trim((string) $raw);
        if ('' === $raw) {
            return $type->is('array') || $type->nullable ? null : '';
        }
        $feature = ShapeData::parse($raw);
        if (null === $feature || !\in_array(ShapeData::type($feature), $this->shapes, true)) {
            throw new InvalidValueException(new Translatable('maps_invalid_shape'));
        }

        return $type->is('array') ? $feature : ShapeData::toJson($feature);
    }

    #[Override]
    public function encode(mixed $value): ?string
    {
        $raw = $this->toRaw($value);

        return '' === $raw ? null : $raw;
    }

    #[Override]
    public function decode(mixed $stored, ValueType $type): string|array|null
    {
        $feature = ShapeData::parse($stored);
        if ($type->is('array')) {
            return $feature;
        }

        return null === $feature ? ($type->nullable ? null : '') : ShapeData::toJson($feature);
    }

    #[Override]
    public function widget(BoundField $field): Input
    {
        $options = array_filter(['style' => $this->style, 'zoom' => $this->zoom, 'profile' => $this->profile, 'shapes' => $this->shapes], static fn ($v) => null !== $v);
        $attributes = Maps::pickerAttributes($options);
        $attributes['placeholder'] = I18n::rawMsg('maps_shape_placeholder');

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
