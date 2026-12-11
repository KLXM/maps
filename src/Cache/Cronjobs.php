<?php

namespace Klxm\Maps\Cache;

use Redaxo\Core\Cronjob\AsCronjob;
use RuntimeException;

/**
 * Cronjobs of the proxy cache (core: console cronjob:run, env var REX_CRONJOBS).
 */
final class Cronjobs
{
    /** Delete stale temp files, files older than cache_max_age and the oldest ones above cache_max_size */
    #[AsCronjob('maps_cache_cleanup', '30 3 * * *')]
    public static function cleanup(): string
    {
        $deleted = ProxyCache::clean();

        return $deleted['files'] . ' files deleted (' . ProxyCache::formatBytes($deleted['bytes'], '.', ',') . ')';
    }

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
