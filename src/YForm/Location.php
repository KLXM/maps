<?php

namespace Klxm\Maps\YForm;

use Klxm\Maps\Geo;
use Klxm\Maps\Maps;
use Klxm\Maps\Point;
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
 * YForm 6 field: coordinates with map picker (successor of the R5 value vector_map_location), stored as
 * varchar "lat,lng" (6 decimals).
 *
 *     yield Location::new('position')->label('Ort');
 *     yield Location::new('position')->label('Ort')->pickerStyle('positron')->pickerZoom(14)->required();
 *
 * In lists: coordinates with a link to OpenStreetMap; the search filters by text ("51.4*").
 * Read: Location::point($record->getValue('position')) → ?Point.
 */
class Location extends Text
{
    /** @var array<string, mixed> */
    public protected(set) array $pickerOptions = [];

    #[Override]
    protected function init(): void
    {
        parent::init();
        $this->maxLength(32);
        $this->applyPicker();
    }

    /** Map style of the picker */
    public function pickerStyle(string $style): static
    {
        $this->pickerOptions['style'] = $style;

        return $this->applyPicker();
    }

    /** Preselected theme of the picker */
    public function pickerTheme(string $theme): static
    {
        $this->pickerOptions['theme'] = $theme;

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

    /** The stored value as Point (null when empty or invalid) */
    public static function point(mixed $value): ?Point
    {
        return Geo::parse($value);
    }

    #[Override]
    public function fromInput(mixed $input): mixed
    {
        $value = parent::fromInput($input);
        if (null === $value) {
            return null;
        }
        $point = Geo::parse($value);

        // invalid input stays as typed, validate() reports it
        return null === $point ? $value : $point->toValue();
    }

    #[Override]
    public function validate(mixed $value, ValidationContext $context): array
    {
        $errors = parent::validate($value, $context);
        if (!$this->isEmpty($value) && null === Geo::parse($value)) {
            $errors[] = I18n::rawMsg('maps_yform_invalid', $this->translatedLabel());
        }

        return $errors;
    }

    #[Override]
    public function listValue(mixed $value, Record $record): string
    {
        $point = Geo::parse($value);
        if (null === $point) {
            return parent::listValue($value, $record);
        }
        $url = 'https://www.openstreetmap.org/?mlat=' . $point->lat . '&mlon=' . $point->lng . '#map=15/' . $point->lat . '/' . $point->lng;

        return '<a href="' . escape($url) . '" target="_blank" rel="noopener">' . escape((string) $point) . '</a>';
    }

    private function applyPicker(): static
    {
        $attributes = Maps::pickerAttributes($this->pickerOptions);
        $attributes['placeholder'] = I18n::rawMsg('maps_picker_placeholder');

        return $this->attributes($attributes);
    }
}
