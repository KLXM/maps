<?php

namespace Klxm\Maps;

use Redaxo\Core\Core;

use function dirname;

/**
 * Helpers for requests to the providers (the requests themselves go through the central proxy, MapsProxySource):
 * user agent, host of the site, atomic writes.
 */
final class Http
{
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
}
