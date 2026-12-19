<?php

namespace Klxm\Maps\Cache;

use Redaxo\Core\Cronjob\AsCronjob;
use RuntimeException;

/**
 * Cronjob of maps (core: console cronjob:run, env var REX_CRONJOBS). Cleaning the cache is the cronjob proxy_cleanup
 * of klxm/proxy.
 */
final class Cronjobs
{
    /** Pre-fill the areas of the setting cache_warm_areas (nothing to do without areas) */
    #[AsCronjob('maps_cache_warm', '0 4 * * 0')]
    public static function warm(): string
    {
        $areas = TileWarmer::areas();
        if ([] === $areas) {
            return 'no areas configured';
        }
        $lines = [];
        $failed = false;
        foreach ($areas as $area) {
            $r = TileWarmer::warm($area);
            $lines[] = $area->name . ': ' . ('' !== $r['error'] ? 'error ' . $r['error'] . ', ' : '')
                . $r['fetched'] . ' fetched, ' . $r['cached'] . ' already cached, ' . $r['failed'] . ' failed of ' . $r['total'];
            $failed = $failed || '' !== $r['error'];
        }
        if ($failed) {
            throw new RuntimeException(implode('; ', $lines));
        }

        return implode('; ', $lines);
    }
}
