<?php

namespace Klxm\Maps\Cache;

use InvalidArgumentException;
use Klxm\Maps\MapsAddon;
use Klxm\Maps\Proxy;
use Klxm\Maps\ThemeManager;

use function microtime;

/**
 * Pre-fills the proxy cache with the style and the tiles of an area – through the proxy (whitelist, redirects,
 * upstream pause), never more than WarmArea::MAX_TILES tiles per area, never from hosts that forbid bulk downloads
 * (StyleTiles::NO_PREFILL_HOSTS). Tiles already fresh in the cache are skipped, so an interrupted run continues
 * where it stopped when started again.
 */
final class TileWarmer
{
    /**
     * @param float|null $seconds time budget (null = unlimited); the run stops after it and reports done = false
     * @return array{total: int, cached: int, fetched: int, failed: int, skipped: int, done: bool, error: string}
     *         error: '' | style | too_many | no_sources | upstream
     */
    public static function warm(WarmArea $area, ?float $seconds = null, int $cap = WarmArea::MAX_TILES): array
    {
        $result = ['total' => 0, 'cached' => 0, 'fetched' => 0, 'failed' => 0, 'skipped' => 0, 'done' => false, 'error' => ''];
        $started = microtime(true);
        $allowed = Proxy::allowedDomains();

        $style = '' !== $area->style ? $area->style : (string) MapsAddon::instance()->setting('default_style');
        $styleUrl = StyleTiles::styleUrl($style, ThemeManager::getBaseStyleMap());
        if (null === $styleUrl || !StyleTiles::mayPrefill($styleUrl) || !in_array(Proxy::warm($styleUrl, $allowed), ['cached', 'fetched'], true)) {
            return ['error' => 'style'] + $result;
        }
        $file = Proxy::cachedFile($styleUrl);
        $json = null !== $file ? json_decode((string) @file_get_contents($file), true) : null;
        $sources = is_array($json) ? StyleTiles::sources($json) : [];
        $sources = array_values(array_filter($sources, static fn (array $s): bool => StyleTiles::mayPrefill($s['tiles'][0])));
        if ([] === $sources) {
            return ['error' => 'no_sources'] + $result;
        }

        // plan: per source the bbox inside its bounds and the zoom range inside its own
        $plan = [];
        foreach ($sources as $source) {
            $bbox = StyleTiles::intersect($area->bbox, $source['bounds']);
            $min = max($area->minZoom, $source['minzoom']);
            $max = min($area->maxZoom, $source['maxzoom']);
            if (null === $bbox || $min > $max) {
                continue;
            }
            $plan[] = [$source, $bbox, $min, $max];
            $result['total'] += TileMath::count($bbox, $min, $max);
        }
        if ($result['total'] > $cap) {
            return ['error' => 'too_many'] + $result;
        }

        foreach ($plan as [$source, $bbox, $min, $max]) {
            try {
                foreach (TileMath::tiles($bbox, $min, $max, $cap) as $t) {
                    if (null !== $seconds && microtime(true) - $started > $seconds) {
                        return $result;
                    }
                    $url = TileMath::url(StyleTiles::template($source['tiles'], $t['x'], $t['y']), $t['z'], $t['x'], $t['y'], $source['scheme']);
                    if (null === $url) {
                        ++$result['skipped'];
                        continue;
                    }
                    $status = Proxy::warm($url, $allowed);
                    if ('paused' === $status) {
                        // the provider fails or limits us: stop, the next run continues
                        return ['error' => 'upstream'] + $result;
                    }
                    match ($status) {
                        'cached' => ++$result['cached'],
                        'fetched' => ++$result['fetched'],
                        'forbidden' => ++$result['skipped'],
                        default => ++$result['failed'],
                    };
                }
            } catch (InvalidArgumentException) {
                return ['error' => 'too_many'] + $result;
            }
        }
        $result['done'] = true;

        return $result;
    }

    /**
     * Areas of the setting cache_warm_areas.
     *
     * @return list<WarmArea>
     */
    public static function areas(): array
    {
        $areas = [];
        foreach ((array) MapsAddon::instance()->setting('cache_warm_areas') as $data) {
            $area = is_array($data) ? WarmArea::fromArray($data) : null;
            if (null !== $area) {
                $areas[] = $area;
            }
        }

        return $areas;
    }
}
