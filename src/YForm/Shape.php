<?php

namespace Klxm\Maps\YForm;

use Klxm\Maps\Maps;
use Klxm\Maps\Shape as ShapeData;
use Override;
use Redaxo\Core\Translation\I18n;
use Yakamara\YForm\Data\Record;
use Yakamara\YForm\Field\Text;
use Yakamara\YForm\Validation\ValidationContext;

use function Redaxo\Core\View\escape;

if (!class_exists(Text::class)) {
    return;
}

/**
 * YForm 6 field: shape with the map picker – polygon, line, circle (and point), stored as GeoJSON Feature (text).
 *
 *     yield Shape::new('area')->label('Liefergebiet')->shapes('polygon', 'circle');
 *
 * Read: ShapeData::parse($record->getValue('area')) → Feature array; ShapeData::contains($feature, $point);
 * draw: Maps::map()->shape($record->getValue('area')).
 */
class Shape extends Text
{
    /** @var array<string, mixed> */
    public protected(set) array $pickerOptions = ['shapes' => ['polygon', 'line', 'circle']];

    #[Override]
    protected function init(): void
    {
        parent::init();
        // the input carries GeoJSON: no varchar length limit (column is mediumtext)
        $this->maxLength(16_000_000);
        $this->listed = false;
        $this->applyPicker();
    }

    /** Allowed kinds: polygon, line, circle, point (the first one is preselected) */
    public function shapes(string ...$shapes): static
    {
        $this->pickerOptions['shapes'] = Maps::shapeTypes($shapes);

        return $this->applyPicker();
    }

    /** Map style of the picker */
    public function pickerStyle(string $style): static
    {
        $this->pickerOptions['style'] = $style;

        return $this->applyPicker();
    }

    /** Start zoom of the picker without a value */
    public function pickerZoom(float $zoom): static
    {
        $this->pickerOptions['zoom'] = $zoom;

        return $this->applyPicker();
    }

    /** Profile of the picker map (#[AsMapsProfile]) */
    public function profile(string $profile): static
    {
        $this->pickerOptions['profile'] = $profile;

        return $this->applyPicker();
    }

    #[Override]
    protected function columnType(): string
    {
        // GeoJSON with many vertices does not fit into a varchar
        return 'mediumtext';
    }

    #[Override]
    public function fromInput(mixed $input): mixed
    {
        $value = parent::fromInput($input);
        if (null === $value) {
            return null;
        }
        $feature = ShapeData::parse($value);

        // invalid input stays as typed, validate() reports it
        return null === $feature ? $value : ShapeData::toJson($feature);
    }

    #[Override]
    public function validate(mixed $value, ValidationContext $context): array
    {
        $errors = [];
        if ($this->isEmpty($value)) {
            return parent::validate($value, $context);
        }
        $feature = ShapeData::parse($value);
        if (null === $feature || !\in_array(ShapeData::type($feature), (array) $this->pickerOptions['shapes'], true)) {
            $errors[] = I18n::rawMsg('maps_yform_invalid_shape', $this->translatedLabel());
        }

        return $errors;
    }

    #[Override]
    public function listValue(mixed $value, Record $record): string
    {
        $feature = ShapeData::parse($value);
        if (null === $feature) {
            return '';
        }
        $type = ShapeData::type($feature);

        return escape(I18n::rawMsg('maps_js_shape_' . $type));
    }

    private function applyPicker(): static
    {
        $attributes = Maps::pickerAttributes($this->pickerOptions);
        $attributes['placeholder'] = I18n::rawMsg('maps_shape_placeholder');

        return $this->attributes($attributes);
    }
}
