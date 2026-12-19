<?php

namespace Klxm\Maps\Api;

use Klxm\Maps\Offline;
use Override;
use Redaxo\Core\ApiFunction\ApiFunction;
use Redaxo\Core\ApiFunction\AsApiFunction;
use Redaxo\Core\ApiFunction\Result;
use Redaxo\Core\Http\Response;

/**
 * Local PMTiles archive with HTTP range requests (public): index.php?rex-api-call=maps_pmtiles&name=<archive>&v=…
 *
 * Own range handling instead of Response::sendFile(): exactly the requested bytes, strong ETag (the PMTiles reader
 * checks it), 304 for revalidation, never compressed by PHP or the web server (Cache-Control: no-transform,
 * no-gzip). With the version in the URL the browser may cache the ranges for a long time.
 */
#[AsApiFunction('maps_pmtiles')]
final class PmTilesApi extends ApiFunction
{
    protected bool $published = true;
    protected bool $requiresCsrfProtection = false;

    #[Override]
    public function execute(): Result
    {
        if (PHP_SESSION_ACTIVE === session_status()) {
            session_write_close();
        }
        $name = (string) ($_GET['name'] ?? '');
        if (!Offline::exists($name)) {
            JsonResponse::send(['error' => 'Not found'], 404);
        }
        $versioned = isset($_GET['v']) && $_GET['v'] === Offline::version($name);
        self::send(Offline::path($name), $versioned ? 'public, max-age=31536000, immutable, no-transform' : 'public, max-age=300, no-transform');
    }

    /** Send a file or one byte range of it, then exit */
    public static function send(string $file, string $cacheControl): never
    {
        Response::cleanOutputBuffers();
        if (function_exists('apache_setenv')) {
            @apache_setenv('no-gzip', '1');
        }
        @ini_set('zlib.output_compression', '0');
        $size = (int) filesize($file);
        $etag = Offline::etag($file);
        header('Content-Type: application/vnd.pmtiles');
        header('Accept-Ranges: bytes');
        header('ETag: ' . $etag);
        header('Cache-Control: ' . $cacheControl);
        header('Last-Modified: ' . gmdate('D, d M Y H:i:s', (int) filemtime($file)) . ' GMT');
        header('X-Content-Type-Options: nosniff');
        // nginx: do not buffer large ranges in temp files
        header('X-Accel-Buffering: no');

        $ifNoneMatch = (string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '');
        if ('' !== $ifNoneMatch && \Klxm\Proxy\Proxy::etagMatches($ifNoneMatch, $etag)) {
            http_response_code(304);
            exit;
        }

        $range = self::parseRange((string) ($_SERVER['HTTP_RANGE'] ?? ''), $size);
        // If-Range with another version: the whole file (RFC 9110)
        $ifRange = (string) ($_SERVER['HTTP_IF_RANGE'] ?? '');
        if ('' !== $ifRange && $ifRange !== $etag) {
            $range = null;
        }
        if (false === $range) {
            http_response_code(416);
            header('Content-Range: bytes */' . $size);
            exit;
        }
        [$start, $end] = $range ?? [0, $size - 1];
        $length = $size > 0 ? $end - $start + 1 : 0;
        if (null !== $range) {
            http_response_code(206);
            header('Content-Range: bytes ' . $start . '-' . $end . '/' . $size);
        }
        header('Content-Length: ' . $length);
        if ('HEAD' === ($_SERVER['REQUEST_METHOD'] ?? 'GET') || 0 === $length) {
            exit;
        }
        $handle = fopen($file, 'rb');
        if (false === $handle) {
            exit;
        }
        fseek($handle, $start);
        $left = $length;
        while ($left > 0 && !feof($handle)) {
            $chunk = fread($handle, min(65536, $left));
            if (false === $chunk || '' === $chunk) {
                break;
            }
            echo $chunk;
            $left -= strlen($chunk);
            if (1 === connection_aborted()) {
                break;
            }
        }
        fclose($handle);
        exit;
    }

    /**
     * First range of a Range header: [start, end] (inclusive, clamped to the file), null = no (usable) Range header,
     * false = not satisfiable.
     *
     * @return array{0: int, 1: int}|false|null
     */
    public static function parseRange(string $header, int $size): array|false|null
    {
        if (1 !== preg_match('/^\s*bytes\s*=\s*(\d*)\s*-\s*(\d*)\s*(,|$)/i', $header, $m) || ('' === $m[1] && '' === $m[2])) {
            return null;
        }
        if ('' === $m[1]) {
            // suffix: the last n bytes
            $n = (int) $m[2];
            if (0 === $n || 0 === $size) {
                return false;
            }

            return [max(0, $size - $n), $size - 1];
        }
        $start = (int) $m[1];
        if ($start >= $size) {
            return false;
        }
        $end = '' === $m[2] ? $size - 1 : min((int) $m[2], $size - 1);

        return $end < $start ? null : [$start, $end];
    }
}
