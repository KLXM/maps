<?php

namespace Klxm\Maps\Cache;

use FilesystemIterator;
use Klxm\Maps\MapsAddon;
use Klxm\Maps\Proxy;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use Redaxo\Core\Filesystem\Dir;
use SplFileInfo;
use Throwable;

/**
 * The proxy cache on disk (addon cache, folder proxy/): size, cleaning, clearing. Used by the backend page "Cache",
 * the cronjob maps_cache_cleanup and the console commands maps:cache:*.
 */
final class ProxyCache
{
    /**
     * Number of files, bytes and the oldest/newest change.
     *
     * @return array{files: int, bytes: int, oldest: int|null, newest: int|null}
     */
    public static function stats(): array
    {
        $stats = ['files' => 0, 'bytes' => 0, 'oldest' => null, 'newest' => null];
        foreach (self::entries() as $e) {
            ++$stats['files'];
            $stats['bytes'] += $e['size'];
            $stats['oldest'] = null === $stats['oldest'] ? $e['mtime'] : min($stats['oldest'], $e['mtime']);
            $stats['newest'] = null === $stats['newest'] ? $e['mtime'] : max($stats['newest'], $e['mtime']);
        }

        return $stats;
    }

    /**
     * Delete stale temp files, files older than max age and the oldest files above the max size.
     *
     * @param int|null $maxAgeDays default: setting cache_max_age
     * @param int|null $maxMegabytes default: setting cache_max_size (0 = no limit)
     * @return array{files: int, bytes: int} deleted
     */
    public static function clean(?int $maxAgeDays = null, ?int $maxMegabytes = null): array
    {
        $addon = MapsAddon::instance();
        $maxAgeDays ??= (int) $addon->setting('cache_max_age');
        $maxMegabytes ??= (int) $addon->setting('cache_max_size');
        $entries = self::entries();
        $sizes = array_column($entries, 'size', 'path');
        $deleted = ['files' => 0, 'bytes' => 0];
        foreach (CacheCleanup::select($entries, time(), $maxAgeDays, $maxMegabytes * 1024 * 1024) as $path) {
            if (@unlink($path)) {
                ++$deleted['files'];
                $deleted['bytes'] += $sizes[$path] ?? 0;
            }
        }

        return $deleted;
    }

    /** Delete the whole proxy cache: renamed first (the proxy sees an empty cache at once), then deleted */
    public static function clear(): bool
    {
        $dir = rtrim(Proxy::cacheDir(), '/');
        if (!is_dir($dir)) {
            return true;
        }
        $trash = $dir . '-old-' . bin2hex(random_bytes(3));

        return Dir::delete(@rename($dir, $trash) ? $trash : $dir);
    }

    /** "1,5 MB" */
    public static function formatBytes(int $bytes, string $decimal = ',', string $thousands = '.'): string
    {
        return match (true) {
            $bytes >= 1_073_741_824 => number_format($bytes / 1_073_741_824, 2, $decimal, $thousands) . ' GB',
            $bytes >= 1_048_576 => number_format($bytes / 1_048_576, 1, $decimal, $thousands) . ' MB',
            default => number_format($bytes / 1024, 0, $decimal, $thousands) . ' KB',
        };
    }

    /**
     * Files of the cache (without the upstream pause markers).
     *
     * @return list<array{path: string, size: int, mtime: int}>
     */
    private static function entries(): array
    {
        $dir = rtrim(Proxy::cacheDir(), '/');
        if (!is_dir($dir)) {
            return [];
        }
        $entries = [];
        try {
            $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS));
            /** @var SplFileInfo $file */
            foreach ($it as $file) {
                if (!$file->isFile() || str_contains($file->getPathname(), '/_paused/')) {
                    continue;
                }
                $entries[] = ['path' => $file->getPathname(), 'size' => (int) $file->getSize(), 'mtime' => (int) $file->getMTime()];
            }
        } catch (Throwable) {
            // files vanish while the proxy cleans up: take what was found
        }

        return $entries;
    }
}
