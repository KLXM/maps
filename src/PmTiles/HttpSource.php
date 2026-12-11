<?php

namespace Klxm\Maps\PmTiles;

use CurlHandle;
use Klxm\Maps\Http;
use Override;
use RuntimeException;

use function curl_init;
use function curl_setopt_array;
use function is_string;
use function preg_match;
use function strlen;

/**
 * PMTiles archive behind an https URL, read with HTTP range requests (no redirects are followed). The ETag of the
 * first answer is remembered: when the archive changes on the server while an extract runs, the next read fails
 * instead of mixing two versions.
 */
final class HttpSource implements Source
{
    private ?CurlHandle $curl = null;

    /** Total size of the archive (from Content-Range), null before the first read */
    public private(set) ?int $size = null;

    public function __construct(
        public readonly string $url,
        /** ETag the archive must have ('' = take the one of the first answer) */
        public private(set) string $etag = '',
        private readonly int $timeout = 120,
    ) {
        if (1 !== preg_match('~^https://[^/\s?#@]+/\S*$~i', $url)) {
            throw new RuntimeException('PMTiles: only https URLs are allowed as source');
        }
    }

    #[Override]
    public function read(int $offset, int $length): string
    {
        if ($length <= 0) {
            return '';
        }
        $this->curl ??= curl_init();
        $headers = [];
        curl_setopt_array($this->curl, [
            CURLOPT_URL => $this->url,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT => $this->timeout,
            CURLOPT_USERAGENT => self::userAgent(),
            CURLOPT_HTTPHEADER => ['Range: bytes=' . $offset . '-' . ($offset + $length - 1), 'Accept-Encoding: identity'],
            CURLOPT_HEADERFUNCTION => static function ($ch, string $line) use (&$headers): int {
                $parts = explode(':', $line, 2);
                if (2 === \count($parts)) {
                    $headers[strtolower(trim($parts[0]))] = trim($parts[1]);
                }

                return strlen($line);
            },
        ]);
        $body = curl_exec($this->curl);
        $code = (int) curl_getinfo($this->curl, CURLINFO_HTTP_CODE);
        if (!is_string($body)) {
            throw new RuntimeException('PMTiles: request failed: ' . curl_error($this->curl));
        }
        if (206 !== $code) {
            // a 200 answer is only usable when it is the whole (small) archive
            if (200 === $code && 0 === $offset && strlen($body) <= $length) {
                $this->size = strlen($body);

                return $body;
            }
            throw new RuntimeException('PMTiles: the source answered HTTP ' . $code . ' (range requests are required)');
        }
        if (1 === preg_match('~bytes\s+(\d+)-(\d+)/(\d+)~', $headers['content-range'] ?? '', $m)) {
            if ((int) $m[1] !== $offset) {
                throw new RuntimeException('PMTiles: unexpected Content-Range from the source');
            }
            $this->size = (int) $m[3];
        }
        $etag = (string) ($headers['etag'] ?? '');
        if (!str_starts_with($etag, 'W/') && '' !== $etag) {
            if ('' === $this->etag) {
                $this->etag = $etag;
            } elseif ($etag !== $this->etag) {
                throw new RuntimeException('PMTiles: the source archive changed during the extract');
            }
        }

        return $body;
    }

    private static function userAgent(): string
    {
        try {
            return Http::userAgent();
        } catch (\Throwable) {
            // outside a REDAXO request (tests, scripts)
            return 'REDAXO-Maps/1.0';
        }
    }

    #[Override]
    public function describe(): string
    {
        return $this->url;
    }
}
