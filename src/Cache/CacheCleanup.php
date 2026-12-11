<?php

namespace Klxm\Maps\Cache;

use function str_ends_with;
use function usort;

/**
 * Which files of the proxy cache to delete. Pure.
 * 1. stale temp files (older than an hour), 2. files older than $maxAgeDays, 3. the oldest files until the cache
 * fits into $maxBytes (0 = no limit).
 */
final class CacheCleanup
{
    public const int TMP_AGE = 3600;

    /**
     * @param list<array{path: string, size: int, mtime: int}> $entries
     * @return list<string> paths to delete
     */
    public static function select(array $entries, int $now, int $maxAgeDays, int $maxBytes = 0): array
    {
        $delete = [];
        $keep = [];
        $total = 0;
        foreach ($entries as $e) {
            $age = $now - $e['mtime'];
            if ((str_ends_with($e['path'], '.tmp') && $age > self::TMP_AGE) || ($maxAgeDays > 0 && $age > $maxAgeDays * 86400)) {
                $delete[] = $e['path'];
                continue;
            }
            $keep[] = $e;
            $total += $e['size'];
        }
        if ($maxBytes > 0 && $total > $maxBytes) {
            // oldest first; same age: larger first
            usort($keep, static fn (array $a, array $b): int => [$a['mtime'], -$a['size']] <=> [$b['mtime'], -$b['size']]);
            foreach ($keep as $e) {
                if ($total <= $maxBytes) {
                    break;
                }
                $delete[] = $e['path'];
                $total -= $e['size'];
            }
        }

        return $delete;
    }
}
