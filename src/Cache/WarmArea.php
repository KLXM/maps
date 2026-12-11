<?php

namespace Klxm\Maps\Cache;

use function is_array;
use function is_numeric;
use function is_string;
use function max;
use function min;
use function preg_match;

/**
 * An area whose tiles are pre-filled into the proxy cache (setting cache_warm_areas, cronjob maps_cache_warm).
 * Pure.
 *
 *     ['name' => 'duisburg', 'bbox' => [6.62, 51.33, 6.93, 51.56], 'minzoom' => 10, 'maxzoom' => 15, 'style' => '']
 */
final readonly class WarmArea
{
    /** At most this many tiles per area and run (all tile sources of the style together) */
    public const int MAX_TILES = 20000;

    /**
     * @param array{0: float, 1: float, 2: float, 3: float} $bbox
     */
    public function __construct(
        public string $name,
        public array $bbox,
        public int $minZoom,
        public int $maxZoom,
        /** Map style ('' = default style of the settings) */
        public string $style = '',
    ) {}

    /** @param array<mixed> $data */
    public static function fromArray(array $data): ?self
    {
        $bbox = TileMath::cleanBbox($data['bbox'] ?? null);
        if (null === $bbox) {
            return null;
        }
        $name = is_string($data['name'] ?? null) ? mb_substr(trim($data['name']), 0, 80) : '';
        $min = isset($data['minzoom']) && is_numeric($data['minzoom']) ? (int) $data['minzoom'] : 0;
        $max = isset($data['maxzoom']) && is_numeric($data['maxzoom']) ? (int) $data['maxzoom'] : 14;
        $min = max(0, min(TileMath::MAX_ZOOM, $min));
        $max = max($min, min(TileMath::MAX_ZOOM, $max));
        $style = is_string($data['style'] ?? null) && 1 === preg_match('/^[a-z0-9_-]{1,60}$/', $data['style']) ? $data['style'] : '';

        return new self('' !== $name ? $name : implode(',', $bbox), $bbox, $min, $max, $style);
    }

    /**
     * Clean list of areas (setting cache_warm_areas); invalid entries are dropped.
     *
     * @param array<mixed> $areas
     * @return list<array{name: string, bbox: array{0: float, 1: float, 2: float, 3: float}, minzoom: int, maxzoom: int, style: string}>
     */
    public static function cleanList(array $areas): array
    {
        $out = [];
        foreach ($areas as $data) {
            $area = is_array($data) ? self::fromArray($data) : null;
            if (null !== $area) {
                $out[] = $area->toArray();
            }
        }

        return $out;
    }

    /** @return array{name: string, bbox: array{0: float, 1: float, 2: float, 3: float}, minzoom: int, maxzoom: int, style: string} */
    public function toArray(): array
    {
        return ['name' => $this->name, 'bbox' => $this->bbox, 'minzoom' => $this->minZoom, 'maxzoom' => $this->maxZoom, 'style' => $this->style];
    }

    /** Number of tiles per tile source of the style (before clamping to the zoom range of the source) */
    public function tileCount(): int
    {
        return TileMath::count($this->bbox, $this->minZoom, $this->maxZoom);
    }
}
