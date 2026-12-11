<?php

namespace Klxm\Maps;

use InvalidArgumentException;
use Stringable;

use function is_finite;
use function sprintf;

/** Geographic point (WGS 84) – immutable, ranges checked: lat -90…90, lng -180…180 */
final readonly class Point implements Stringable
{
    public function __construct(
        public float $lat,
        public float $lng,
    ) {
        if (!is_finite($lat) || !is_finite($lng) || $lat < -90.0 || $lat > 90.0 || $lng < -180.0 || $lng > 180.0) {
            throw new InvalidArgumentException(sprintf('Invalid coordinates: %s, %s', $lat, $lng));
        }
    }

    /** "51.43, 6.77" (also without space, or with ";") – throws on invalid input, see Geo::parse() for the lenient way */
    public static function fromString(string $value): self
    {
        return Geo::parse($value) ?? throw new InvalidArgumentException('Invalid coordinates: ' . $value);
    }

    /** Valid coordinates? */
    public static function isValid(float $lat, float $lng): bool
    {
        return is_finite($lat) && is_finite($lng) && $lat >= -90.0 && $lat <= 90.0 && $lng >= -180.0 && $lng <= 180.0;
    }

    /** @return array{lat: float, lng: float} */
    public function toArray(): array
    {
        return ['lat' => $this->lat, 'lng' => $this->lng];
    }

    /** "lat,lng" with 6 decimals – the value format of the picker */
    public function toValue(): string
    {
        return sprintf('%.6F,%.6F', $this->lat, $this->lng);
    }

    /** "51.43, 6.77" (shortest exact representation) */
    public function __toString(): string
    {
        return self::number($this->lat) . ', ' . self::number($this->lng);
    }

    private static function number(float $value): string
    {
        $text = rtrim(rtrim(sprintf('%.7F', $value), '0'), '.');

        return '-0' === $text ? '0' : $text;
    }
}
