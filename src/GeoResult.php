<?php

namespace Klxm\Maps;

/** Result of an address search (Geo::geocode(), Geo::reverse()) */
final readonly class GeoResult
{
    /**
     * @param array<string, string> $address address parts of Nominatim (road, house_number, postcode, city, country, country_code …)
     * @param array{south: float, west: float, north: float, east: float}|null $bounds
     */
    public function __construct(
        public string $label,
        public Point $point,
        public array $address = [],
        public string $type = '',
        public ?array $bounds = null,
    ) {}

    /** @return array{label: string, lat: float, lng: float, address: array<string, string>, type: string} */
    public function toArray(): array
    {
        return ['label' => $this->label, 'lat' => $this->point->lat, 'lng' => $this->point->lng, 'address' => $this->address, 'type' => $this->type];
    }
}
