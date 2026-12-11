<?php

namespace Klxm\Maps;

use Redaxo\Core\Core;
use Redaxo\Core\Filesystem\Path;

use function dirname;
use function is_array;
use function is_string;

/**
 * Small HTTP helper for server-side requests (geocoding, routing): short timeouts, a host that failed is not asked
 * again for a few minutes (a page must never hang), answers cached as JSON in the addon cache.
 */
final class Http
{
    private const int PAUSE = 300;

    /** JSON of a GET request; null on errors, timeouts or a paused host. $ttl > 0: cached for so many seconds. */
    public static function getJson(string $url, int $timeout = 5, int $ttl = 0, ?callable $beforeRequest = null): ?array
    {
        $cache = Path::addonCache('maps', 'http/' . substr(md5($url), 0, 2) . '/' . md5($url) . '.json');
        if ($ttl > 0 && is_file($cache) && time() - (int) @filemtime($cache) < $ttl) {
            $data = json_decode((string) @file_get_contents($cache), true);
            if (is_array($data)) {
                return $data;
            }
        }

        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        $pause = Path::addonCache('maps', 'http-pause/' . md5($host));
        if (is_file($pause) && time() - (int) @filemtime($pause) < self::PAUSE) {
            return null;
        }
        if (null !== $beforeRequest) {
            $beforeRequest();
        }

        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_ENCODING => '',
            CURLOPT_USERAGENT => self::userAgent(),
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
        ]);
        $raw = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        unset($ch);

        if (200 !== $code || !is_string($raw)) {
            if (0 === $code || 429 === $code || $code >= 500) {
                self::touch($pause);
            }

            return null;
        }
        $data = json_decode($raw, true);
        if (!is_array($data)) {
            return null;
        }
        if ($ttl > 0) {
            self::write($cache, $raw);
        }

        return $data;
    }

    /**
     * User agent for the public services (Nominatim usage policy): addon name and the host of the site – no personal
     * data.
     */
    public static function userAgent(): string
    {
        return 'REDAXO-Maps/1.0 (+' . self::siteHost() . ')';
    }

    /** Host of the site (https://example.org/), empty on the console without a configured base url */
    public static function siteHost(): string
    {
        $base = Core::getProject()->baseUrl;
        if (null === $base && Core::hasRequest()) {
            $request = Core::getRequest();
            $base = $request->getSchemeAndHttpHost() . '/';
        }
        if (null === $base) {
            return 'https://redaxo.org/';
        }
        $parts = parse_url($base);

        return ($parts['scheme'] ?? 'https') . '://' . ($parts['host'] ?? 'localhost') . (isset($parts['port']) ? ':' . $parts['port'] : '') . '/';
    }

    /** Write a file atomically (temporary file + rename) – parallel readers never get half a file */
    public static function write(string $file, string $content): void
    {
        $dir = dirname($file);
        if (!is_dir($dir)) {
            @mkdir($dir, 0o777, true);
        }
        $tmp = $dir . '/.' . basename($file) . '.' . bin2hex(random_bytes(4)) . '.tmp';
        if (false === @file_put_contents($tmp, $content) || !@rename($tmp, $file)) {
            @unlink($tmp);
        }
    }

    private static function touch(string $file): void
    {
        if (!is_dir(dirname($file))) {
            @mkdir(dirname($file), 0o777, true);
        }
        @touch($file);
    }
}
