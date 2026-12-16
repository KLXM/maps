<?php

namespace Klxm\Maps;

use Redaxo\Core\ExtensionPoint\Extension;
use Redaxo\Core\ExtensionPoint\ExtensionPoint;
use Redaxo\Core\Filesystem\Path;
use Redaxo\Core\Http\Response;

/**
 * Proxy for map styles, tiles, fonts, search, routing and weather: the browser only talks to the own server, the
 * server fetches from a list of allowed addresses (extensible: setting proxy_extra_domains, extension point
 * MAPS_PROXY_DOMAINS) and caches the answers in the addon cache. Endpoint: index.php?rex-api-call=maps_proxy&target_url=…
 */
final class Proxy
{
    /** @var array<string,string> Extension → MIME-Type */
    private const MIME_MAP = [
        'pbf'  => 'application/vnd.mapbox-vector-tile',
        'mvt'  => 'application/vnd.mapbox-vector-tile',
        'json' => 'application/json',
        'png'  => 'image/png',
        'jpg'  => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'gif'  => 'image/gif',
        'webp' => 'image/webp',
    ];

    /** @var array<string,string> MIME type → extension (detection for URLs without an extension) */
    private const CT_TO_EXT = [
        'application/vnd.mapbox-vector-tile' => 'pbf',
        'application/x-protobuf'             => 'pbf',
        'application/json'                   => 'json',
        'text/javascript'                    => 'json',
        'application/javascript'             => 'json',
        'image/png'                          => 'png',
        'image/jpeg'                         => 'jpg',
        'image/webp'                         => 'webp',
        'image/gif'                          => 'gif',
    ];

    /** After an upstream failure, no requests go out to that host for this many seconds */
    private const FAIL_PAUSE = 30;
    /** Maximum response size (bytes); larger answers are aborted */
    private const MAX_BYTES = 25 * 1024 * 1024;
    /** Largest JSON document that is checked and fixed as a style */
    private const STYLE_MAX_BYTES = 3 * 1024 * 1024;
    /** Expressions without numeric arguments (comparisons, conditions, text) */
    private const GUARD_SKIP = ['==', '!=', '<', '<=', '>', '>=', '!', 'all', 'any', 'none', 'has', '!has', 'in', '!in',
        'to-boolean', 'to-string', 'typeof', 'geometry-type', 'id', 'properties', 'feature-state', 'zoom', 'literal',
        'within', 'distance', 'is-supported-script', 'collator', 'format', 'image', 'number-format', 'concat',
        'downcase', 'upcase', 'resolved-locale', 'at', 'index-of', 'slice', 'length'];

    /** Default list of allowed address prefixes */
    public const array DOMAINS = [
        // OpenFreeMap: vector tiles, styles, fonts (main provider)
        'https://tiles.openfreemap.org/',
        // VersaTiles: free vector maps (OSM, hosted in Germany)
        'https://tiles.versatiles.org/',
        // basemap.de (BKG): official German vector map
        'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/',
        'https://sgx.geodatenzentrum.de/wms_basemapde_schummerung',
        // OSM Nominatim: address search
        'https://nominatim.openstreetmap.org/',
        // Raw GitHub: static country outlines (GeoJSON)
        'https://raw.githubusercontent.com/',
        // GitHub raw redirects (e.g. from geoBoundaries metadata)
        'https://github.com/',
        // geoBoundaries API: download links for ADM0 outlines
        'https://www.geoboundaries.org/',
        // OSRM: Open Source Routing Machine (driving/walking/cycling)
        'https://router.project-osrm.org/',
        // OSM routing servers: bike and foot profiles (OSRM)
        'https://routing.openstreetmap.de/',
        // Transitous: public transport routing (MOTIS 2 API, Europe)
        'https://api.transitous.org/',
        // MapTiler Cloud: tiles, styles, geocoding
        'https://api.maptiler.com/',
        // Stadia Maps (formerly Stamen): vector and raster styles
        'https://tiles.stadiamaps.com/',
        // Protomaps CDN: fonts (PMTiles setups)
        'https://cdn.protomaps.com/',
        // Protomaps basemap assets: glyph ranges of local maps that are not bundled (non-Latin scripts)
        'https://protomaps.github.io/basemaps-assets/',
        // OpenStreetMap community raster tiles
        'https://tile.openstreetmap.org/',
        // OSM tile mirrors
        'https://a.tile.openstreetmap.org/',
        'https://b.tile.openstreetmap.org/',
        'https://c.tile.openstreetmap.org/',
        // Overpass API: OSM data queries (POI, nearby search)
        'https://overpass-api.de/',
        'https://lz4.overpass-api.de/',
        'https://z.overpass-api.de/',
        // Bright Sky: official DWD weather data (free, no key, hosted in Germany)
        'https://api.brightsky.dev/',
        // Open-Meteo: worldwide forecast (free, no key, open source)
        'https://api.open-meteo.com/',
        // Esri ArcGIS Online: satellite imagery (World Imagery)
        'https://server.arcgisonline.com/',
        'https://services.arcgisonline.com/',
        ];

    /** Allowed address prefixes: defaults, setting proxy_extra_domains, extension point MAPS_PROXY_DOMAINS */
    public static function allowedDomains(): array
    {
        $domains = [...self::DOMAINS, ...self::normalizeDomains((array) MapsAddon::instance()->setting('proxy_extra_domains'))];

        // other addons add addresses:
        // Extension::register('MAPS_PROXY_DOMAINS', fn (ExtensionPoint $ep) => [...$ep->subject, 'https://tiles.example.org/']);
        return (array) Extension::dispatch(new ExtensionPoint('MAPS_PROXY_DOMAINS', $domains));
    }

    /**
     * Clean list of extra domains: only http(s) addresses with a host, always ending with "/" (so that
     * https://example.org does not allow https://example.org.evil.com).
     *
     * @param array<mixed> $lines
     * @return list<string>
     */
    public static function normalizeDomains(array $lines): array
    {
        $out = [];
        foreach ($lines as $line) {
            if (!is_string($line)) {
                continue;
            }
            $line = trim($line);
            if ('' === $line || str_starts_with($line, '#') || 1 !== preg_match('~^https?://[^/\s?#@]+(/[^\s?#]*)?$~i', $line)) {
                continue;
            }
            if (!str_ends_with($line, '/')) {
                $line .= '/';
            }
            $out[] = $line;
        }

        return array_values(array_unique($out));
    }

    /** Handle a proxy request (ProxyApi): serve from the cache or fetch, then exit */
    public static function handle(string $targetUrl): never
    {
        // never lock the session: maps load many tiles in parallel
        if (PHP_SESSION_ACTIVE === session_status()) {
            session_write_close();
        }
        if ('' === $targetUrl) {
            self::fail(Response::HTTP_BAD_REQUEST, 'Missing target_url.');
        }

        $allowedDomains = self::allowedDomains();
        if (!self::isAllowed($targetUrl, $allowedDomains)) {
            self::fail(Response::HTTP_FORBIDDEN, 'URL not allowed by proxy.');
        }

        $cacheBase = self::cacheBase($targetUrl);

        // clean up now and then: one random subfolder per 200 requests
        if (1 === random_int(1, 200)) {
            self::cleanupRandomDir();
        }

        $ttl = self::ttlFor($targetUrl);

        // the extension is only known after the fetch (OpenFreeMap has none in its URLs)
        $cached = glob($cacheBase . '.*');
        $stale = null;
        if (is_array($cached) && [] !== $cached && is_file($cached[0])) {
            $ext = pathinfo($cached[0], PATHINFO_EXTENSION);
            if (time() - (int) @filemtime($cached[0]) < $ttl) {
                self::serveFile($cached[0], $ext, self::browserCache($targetUrl, $ext, $ttl));
            }
            // expired: fetch again – if that fails, serve the old version
            $stale = $cached[0];
        }

        self::fetchAndCache($targetUrl, $cacheBase, $allowedDomains, $ttl, $stale);
    }

    private static function fail(string $status, string $message, array $headers = []): never
    {
        Response::cleanOutputBuffers();
        http_response_code((int) $status);
        foreach ($headers as $name => $value) {
            header($name . ': ' . $value);
        }
        header('Content-Type: text/plain; charset=utf-8');
        header('Cache-Control: no-store');
        echo $message;
        exit;
    }

    /** May the proxy fetch this URL? Only URLs starting with an allowed prefix, no control characters or backslashes. */
    public static function isAllowed(string $url, array $allowedDomains): bool
    {
        foreach ($allowedDomains as $domain) {
            if (is_string($domain) && '' !== $domain && 1 !== preg_match('/[\x00-\x1f\\\\]/', $url) && str_starts_with($url, $domain)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Server cache lifetime (seconds): tiles and fonts long, styles a day, search, routes and weather short.
     */
    public static function ttlFor(string $url): int
    {
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));

        return match (true) {
            in_array($host, ['api.brightsky.dev', 'api.open-meteo.com'], true) => 900,
            in_array($host, ['router.project-osrm.org', 'routing.openstreetmap.de', 'api.transitous.org'], true),
            str_contains($host, 'overpass-api.de') => 3600,
            'nominatim.openstreetmap.org' === $host => 86400,
            in_array($host, ['raw.githubusercontent.com', 'github.com', 'www.geoboundaries.org'], true) => 7 * 86400,
            in_array($host, ['tiles.openfreemap.org', 'tiles.versatiles.org', 'sgx.geodatenzentrum.de', 'api.maptiler.com', 'tiles.stadiamaps.com', 'cdn.protomaps.com',
                'server.arcgisonline.com', 'services.arcgisonline.com'], true),
            str_ends_with($host, 'tile.openstreetmap.org') => self::isTileAsset($url) ? self::tileTtl() : 86400,
            default => 86400,
        };
    }

    /**
     * Tiles, glyphs and sprites keep their URL for good; styles and TileJSON (no such extension) change when the
     * provider publishes a new tile set and must be refreshed daily.
     */
    public static function isTileAsset(string $url): bool
    {
        $path = strtolower((string) parse_url($url, PHP_URL_PATH));

        return 1 === preg_match('#\.(pbf|mvt|png|jpe?g|webp|gif)$#', $path) || str_contains($path, '/fonts/') || str_contains($path, '/sprites/') || str_contains($path, '/tile/');
    }

    /** Lifetime of tiles, fonts and sprites: setting cache_ttl (days) */
    private static function tileTtl(): int
    {
        return max(1, min(365, (int) MapsAddon::instance()->setting('cache_ttl'))) * 86400;
    }

    /** Clean one random cache subfolder: files older than the setting cache_max_age (days) and stale temp files */
    private static function cleanupRandomDir(): void
    {
        $dir = Path::addonData('maps', 'proxy/' . bin2hex(random_bytes(1)) . '/' . bin2hex(random_bytes(1)));
        if (!is_dir($dir)) {
            return;
        }
        $now = time();
        $maxAge = max(1, (int) MapsAddon::instance()->setting('cache_max_age')) * 86400;
        foreach ((array) @scandir($dir) as $name) {
            if (!is_string($name) || '.' === $name || '..' === $name) {
                continue;
            }
            $file = $dir . '/' . $name;
            $age = $now - (int) @filemtime($file);
            if (is_file($file) && ($age > $maxAge || (str_ends_with($name, '.tmp') && $age > 3600))) {
                @unlink($file);
            }
        }
    }

    /** Path of the cache entry of a URL without extension (the extension follows the content type) */
    public static function cacheBase(string $url): string
    {
        $hash = md5($url);

        return Path::addonData('maps', 'proxy/' . substr($hash, 0, 2) . '/' . substr($hash, 2, 2) . '/' . $hash);
    }

    /** Folder of the proxy cache */
    public static function cacheDir(): string
    {
        return Path::addonData('maps', 'proxy');
    }

    /** Cached file of a URL (fresh or expired), null if none */
    public static function cachedFile(string $url): ?string
    {
        $cached = glob(self::cacheBase($url) . '.*');

        return is_array($cached) && [] !== $cached && is_file($cached[0]) ? $cached[0] : null;
    }

    /**
     * Put a URL into the cache without serving it (pre-filling, cronjob): same whitelist, redirects, upstream pause
     * and processing as a request of the browser.
     *
     * @param list<string>|null $allowedDomains default: allowedDomains()
     * @return 'cached'|'fetched'|'failed'|'forbidden'|'paused'
     */
    public static function warm(string $url, ?array $allowedDomains = null): string
    {
        $allowedDomains ??= self::allowedDomains();
        if (!self::isAllowed($url, $allowedDomains)) {
            return 'forbidden';
        }
        $stale = self::cachedFile($url);
        if (null !== $stale && time() - (int) @filemtime($stale) < self::ttlFor($url)) {
            return 'cached';
        }
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        if (self::upstreamPaused($host)) {
            return 'paused';
        }
        $result = self::download($url, $allowedDomains);
        if (200 !== $result['code'] || false === $result['content']) {
            if (0 === $result['code'] || 429 === $result['code'] || $result['code'] >= 500) {
                self::pauseUpstream($host);
            }

            return 'failed';
        }
        self::store($url, self::cacheBase($url), (string) $result['content'], $result['contentType'], $stale, $allowedDomains);

        return 'fetched';
    }

    /**
     * Content of a URL for the server itself (vector tiles of Maps::static()): through warm() – same whitelist, cache
     * and upstream pause as the browser – then from the cache; an expired copy if the upstream fails. Null if the
     * URL is not allowed or nothing is cached.
     */
    public static function fetch(string $url): ?string
    {
        if ('forbidden' === self::warm($url)) {
            return null;
        }
        $file = self::cachedFile($url);
        $content = null !== $file ? @file_get_contents($file) : false;

        return is_string($content) ? $content : null;
    }

    private static function fetchAndCache(string $url, string $cacheBase, array $allowedDomains, int $ttl, ?string $stale): never
    {
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        // upstream currently failing: answer at once instead of blocking a PHP process until the timeout
        if (self::upstreamPaused($host)) {
            if (null !== $stale) {
                self::serveFile($stale, pathinfo($stale, PATHINFO_EXTENSION), 'public, max-age=300');
            }
            self::fail(Response::HTTP_SERVICE_UNAVAILABLE, 'Proxy upstream temporarily unavailable.', ['Retry-After' => (string) self::FAIL_PAUSE]);
        }

        $result = self::download($url, $allowedDomains);
        $httpCode = $result['code'];
        $content = $result['content'];

        if ($httpCode !== 200 || false === $content) {
            // timeout, connection or server error: pause the upstream briefly
            // (not Overpass: a timeout there usually means "query too large")
            if (!$result['overpass'] && (0 === $httpCode || 429 === $httpCode || $httpCode >= 500)) {
                self::pauseUpstream($host);
            }
            // an expired copy is better than an error
            if (null !== $stale) {
                self::serveFile($stale, pathinfo($stale, PATHINFO_EXTENSION), 'public, max-age=300');
            }
            $status = ($httpCode >= 400 && $httpCode <= 599) ? $httpCode : 502;
            self::fail($status . ' Proxy upstream failed', "Proxy upstream failed (HTTP $httpCode).");
        }

        [$cacheFile, $ext] = self::store($url, $cacheBase, (string) $content, $result['contentType'], $stale, $allowedDomains);

        self::serveFile($cacheFile, $ext, self::browserCache($url, $ext, $ttl));
    }

    /**
     * Fetch a URL from upstream (redirects only to allowed addresses).
     *
     * @return array{code: int, content: string|false, contentType: string, overpass: bool}
     */
    private static function download(string $url, array $allowedDomains): array
    {
        // PHP decodes GET parameters: re-encode spaces and unsafe characters before cURL, without double-encoding
        // existing %XX sequences. Commas stay (OFM font stacks: /fonts/Font A,Font B/0-255.pbf; RFC 3986 sub-delim).
        $safeUrl = preg_replace_callback(
            '/ /',  // only real spaces (from PHP decoding %20)
            static fn () => '%20',
            $url
        );
        // normalise the path as well
        $parts = parse_url($safeUrl);
        if (is_array($parts) && isset($parts['path'])) {
            $encodedPath = implode('/', array_map(static function (string $s): string {
                // encode remaining non-ASCII and unsafe characters only; %XX sequences stay untouched
                return preg_replace_callback('/[^A-Za-z0-9\-._~!$&\'()*+,;=:@%]/', static fn ($m) => rawurlencode($m[0]), $s) ?? $s;
            }, explode('/', $parts['path'])));
            $safeUrl = ($parts['scheme'] ?? 'https') . '://' . ($parts['host'] ?? '')
                . $encodedPath
                . (isset($parts['query']) ? '?' . $parts['query'] : '');
        }

        $parts = parse_url($safeUrl);
        $host = strtolower((string) ($parts['host'] ?? ''));
        $path = (string) ($parts['path'] ?? '');
        $query = (string) ($parts['query'] ?? '');

        $isOverpassInterpreter = in_array($host, ['overpass-api.de', 'lz4.overpass-api.de', 'z.overpass-api.de'], true)
            && $path === '/api/interpreter';

        $overpassQueryData = null;
        if ($isOverpassInterpreter && '' !== $query) {
            $queryParams = [];
            parse_str($query, $queryParams);
            if (isset($queryParams['data']) && is_string($queryParams['data']) && '' !== $queryParams['data']) {
                $overpassQueryData = $queryParams['data'];
            }
        }

        $ch = curl_init();
        $userAgent = Http::userAgent();
        $commonHeaders = ['Accept: */*'];
        if ($host === 'nominatim.openstreetmap.org') {
            $commonHeaders[] = 'Referer: ' . Http::siteHost();
        }

        curl_setopt($ch, CURLOPT_USERAGENT, $userAgent);
        if (null !== $overpassQueryData) {
            $overpassUrl = ($parts['scheme'] ?? 'https') . '://' . $host . $path;
            curl_setopt($ch, CURLOPT_URL, $overpassUrl);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_POSTFIELDS, 'data=' . $overpassQueryData);
            curl_setopt($ch, CURLOPT_HTTPHEADER, array_merge($commonHeaders, [
                'Content-Type: application/x-www-form-urlencoded',
            ]));
        } else {
            curl_setopt($ch, CURLOPT_URL, $safeUrl);
            curl_setopt($ch, CURLOPT_HTTPHEADER, $commonHeaders);
        }
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        // follow redirects manually: every target must be allowed again (no detour to foreign hosts)
        curl_setopt($ch, CURLOPT_FOLLOWLOCATION, false);
        // let cURL decode gzip/brotli; the cache stores plain content
        curl_setopt($ch, CURLOPT_ENCODING, '');
        // short timeouts: a slow upstream must not block PHP processes (Overpass needs longer)
        curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 3);
        curl_setopt($ch, CURLOPT_TIMEOUT, $isOverpassInterpreter ? 25 : 10);
        curl_setopt($ch, CURLOPT_NOPROGRESS, false);
        curl_setopt($ch, CURLOPT_PROGRESSFUNCTION, static fn ($r, int $dlTotal, int $dlNow): int => $dlNow > self::MAX_BYTES ? 1 : 0);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);

        $content = curl_exec($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        for ($hop = 0; $hop < 3 && $httpCode >= 300 && $httpCode < 400; ++$hop) {
            $next = (string) curl_getinfo($ch, CURLINFO_REDIRECT_URL);
            if ('' === $next || !str_starts_with($next, 'https://') || !self::isAllowed($next, $allowedDomains)) {
                break;
            }
            curl_setopt($ch, CURLOPT_URL, $next);
            curl_setopt($ch, CURLOPT_HTTPGET, true);
            $content = curl_exec($ch);
            $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        }
        $rawContentType = (string) curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
        // curl_close() is deprecated in PHP 8.5; the handle is freed automatically
        unset($ch);

        return ['code' => $httpCode, 'content' => $content, 'contentType' => $rawContentType, 'overpass' => $isOverpassInterpreter];
    }

    /**
     * Process (styles) and write a fetched answer into the cache.
     *
     * @return array{0: string, 1: string} cache file and extension
     */
    private static function store(string $url, string $cacheBase, string $content, string $rawContentType, ?string $stale, array $allowedDomains): array
    {
        // content type without charset
        $contentType = strtolower(trim((string) strtok($rawContentType, ';')));

        // extension from the content type
        $ext = self::CT_TO_EXT[$contentType] ?? '';

        // fallback: extension from the URL path
        if ('' === $ext) {
            $urlExt = strtolower(pathinfo(parse_url($url, PHP_URL_PATH) ?? '', PATHINFO_EXTENSION));
            if ('' !== $urlExt && isset(self::MIME_MAP[$urlExt])) {
                $ext = $urlExt;
            }
        }

        // last resort
        if ('' === $ext) {
            $ext = 'bin';
        }

        if ('json' === $ext) {
            $content = self::sanitizeStyleJsonString($content);
            // one round trip less for every map: TileJSON of the style's sources is put into the style
            $content = self::inlineTileJson($content, static fn (string $tileJsonUrl): ?array => self::isAllowed($tileJsonUrl, $allowedDomains)
                ? Http::getJson($tileJsonUrl, 5, 86400)
                : null);
        }

        // different extension than the expired copy: remove the old file
        if (null !== $stale && $stale !== $cacheBase . '.' . $ext) {
            @unlink($stale);
        }
        $cacheFile = $cacheBase . '.' . $ext;
        self::writeAtomic($cacheFile, $content);

        return [$cacheFile, $ext];
    }

    /** File extensions of tiles, glyphs and images: URLs are stable, content never changes within the cache time */
    private const TILE_EXT = ['pbf', 'mvt', 'png', 'jpg', 'jpeg', 'webp', 'gif'];
    /** Extensions worth compressing for the browser (images are compressed already) */
    private const GZIP_EXT = ['pbf', 'mvt', 'json'];

    /**
     * Cache-Control for the browser. Tiles, glyphs and images are immutable for the server cache time (max. 30 days),
     * so the browser never revalidates them. Styles and other JSON get at most one day and revalidate via ETag
     * (a style or TileJSON points to versioned tile sets, which must not be cached longer than upstream keeps them).
     */
    public static function browserCache(string $url, string $ext, int $ttl): string
    {
        $ext = strtolower($ext);
        if (in_array($ext, self::TILE_EXT, true) && $ttl >= 86400) {
            return 'public, max-age=' . min($ttl, 30 * 86400) . ', immutable';
        }

        return 'public, max-age=' . min($ttl, 86400) . ', stale-while-revalidate=86400';
    }

    /**
     * Does an If-None-Match header match this ETag? Weak comparison (RFC 9110, 13.1.2): lists, weak validators
     * (W/"…", e.g. after compression by the web server) and "*". The quoted tags are extracted instead of splitting
     * at commas, because an ETag may contain a comma.
     *
     * Same comparison as the core (`Response::sendEtag()`, redaxo/core#6868), which keeps it private: the JSON and SVG
     * endpoints use the core (`JsonResponse::etag()`), only the files of the proxy cache and PMTiles (file ETag,
     * ranges, `If-Range`) need it here.
     */
    public static function etagMatches(string $ifNoneMatch, string $etag): bool
    {
        if ('*' === trim($ifNoneMatch)) {
            return true;
        }
        preg_match_all('~(?:W/)?("[^"]*")~', $ifNoneMatch, $matches);
        preg_match('~(?:W/)?("[^"]*")~', $etag, $own);

        return isset($own[1]) && in_array($own[1], $matches[1], true);
    }

    /** Does the client accept gzip? */
    public static function acceptsGzip(string $acceptEncoding): bool
    {
        return 1 === preg_match('/(^|,)\s*gzip\s*(;\s*q=(?!0(\.0*)?\s*(,|$))[\d.]+)?\s*(,|$)/i', $acceptEncoding);
    }

    /**
     * Send a cached file: ETag/304 without reading the file, gzip copy for compressible types, ranges (PMTiles) via
     * the core. No session, no output buffering, nothing else is loaded.
     */
    private static function serveFile(string $filePath, string $ext, string $cacheControl): never
    {
        $ext = strtolower($ext);
        $contentType = self::MIME_MAP[$ext] ?? 'application/octet-stream';
        $size = (int) @filesize($filePath);
        $mtime = (int) @filemtime($filePath);
        $etag = '"' . dechex($mtime) . '-' . dechex($size) . '"';
        $gzip = in_array($ext, self::GZIP_EXT, true);

        Response::cleanOutputBuffers();
        header('Cache-Control: ' . $cacheControl);
        header('ETag: ' . $etag);
        header('Access-Control-Allow-Origin: *');
        header('X-Content-Type-Options: nosniff');
        if ($gzip) {
            header('Vary: Accept-Encoding');
        }

        if (self::etagMatches((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''), $etag)) {
            http_response_code(304);
            exit;
        }

        $range = (string) ($_SERVER['HTTP_RANGE'] ?? '');
        if ($gzip && '' === $range && $size > 512 && self::acceptsGzip((string) ($_SERVER['HTTP_ACCEPT_ENCODING'] ?? ''))) {
            $gzFile = self::gzipCopy($filePath, $mtime);
            if (null !== $gzFile) {
                header('Content-Type: ' . $contentType);
                header('Content-Encoding: gzip');
                header('Content-Length: ' . (int) filesize($gzFile));
                header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $mtime) . ' GMT');
                // the web server must not compress again
                if (function_exists('apache_setenv')) {
                    @apache_setenv('no-gzip', '1');
                }
                @ini_set('zlib.output_compression', '0');
                readfile($gzFile);
                exit;
            }
        }

        // ranges, images and clients without gzip: core file sender (Range support for PMTiles)
        Response::sendCacheControl($cacheControl);
        Response::sendFile($filePath, $contentType);
        exit;
    }

    /** Gzip copy next to the cached file (created once, renewed with the file); null if it does not pay off */
    private static function gzipCopy(string $filePath, int $mtime): ?string
    {
        $dir = dirname($filePath);
        // leading dot: never matched by the cache lookup (hash.*)
        $gzFile = $dir . '/.' . basename($filePath) . '.gz';
        if (is_file($gzFile) && (int) @filemtime($gzFile) >= $mtime) {
            return $gzFile;
        }
        $raw = @file_get_contents($filePath);
        if (!is_string($raw)) {
            return null;
        }
        // upstream tiles are sometimes stored gzipped already: never compress twice
        if (str_starts_with($raw, "\x1f\x8b")) {
            return null;
        }
        $packed = gzencode($raw, 6);
        if (!is_string($packed) || strlen($packed) >= strlen($raw)) {
            return null;
        }
        self::writeAtomic($gzFile, $packed);

        return is_file($gzFile) ? $gzFile : null;
    }

    /** Write atomically (temp file + rename): parallel readers never see half a file */
    private static function writeAtomic(string $file, string $content): void
    {
        $dir = dirname($file);
        if (!is_dir($dir)) {
            @mkdir($dir, 0777, true);
        }
        // leading dot: does not match the cache lookup pattern (hash.*)
        $tmp = $dir . '/.' . basename($file) . '.' . bin2hex(random_bytes(4)) . '.tmp';
        if (false === @file_put_contents($tmp, $content) || !@rename($tmp, $file)) {
            @unlink($tmp);
        }
    }

    private static function pauseFile(string $host): string
    {
        return Path::addonCache('maps', 'proxy-paused/' . md5($host));
    }

    private static function upstreamPaused(string $host): bool
    {
        $file = self::pauseFile($host);

        return is_file($file) && (time() - (int) @filemtime($file)) < self::FAIL_PAUSE;
    }

    private static function pauseUpstream(string $host): void
    {
        self::writeAtomic(self::pauseFile($host), (string) time());
    }

    public static function sanitizeStyleJsonString(string $raw): string
    {
        // only real style documents: small enough and with layers/sources; large GeoJSON is never decoded
        if (strlen($raw) > self::STYLE_MAX_BYTES || !str_contains($raw, '"layers"') || !str_contains($raw, '"sources"')) {
            return $raw;
        }
        $data = json_decode($raw, true);
        if (!is_array($data)) {
            return $raw;
        }

        // only style documents (not geocoder or routing JSON)
        if (!isset($data['version'], $data['layers'], $data['sources']) || !is_array($data['layers'])) {
            return $raw;
        }

        $changed = false;

        foreach ($data['layers'] as $layerIndex => $layer) {
            if (!is_array($layer)) {
                continue;
            }

            foreach (['paint', 'layout'] as $section) {
                if (!isset($layer[$section]) || !is_array($layer[$section])) {
                    continue;
                }

                foreach ($layer[$section] as $prop => $value) {
                    if (!self::isLikelyNumericStyleProperty((string) $prop)) {
                        continue;
                    }

                    $patched = self::sanitizeNumericStyleExpression($value);
                    if ($patched !== $value) {
                        $data['layers'][$layerIndex][$section][$prop] = $patched;
                        $changed = true;
                    }
                }
            }
        }

        if (!$changed) {
            return $raw;
        }

        $encoded = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        return is_string($encoded) ? $encoded : $raw;
    }

    /**
     * Replace `"url": "https://…/tilejson"` of vector and raster sources with the TileJSON fields (tiles, zoom range,
     * bounds, attribution), so MapLibre requests tiles directly after the style instead of fetching the TileJSON
     * first. Sources whose TileJSON cannot be fetched stay untouched.
     *
     * @param callable(string):?array $fetch
     */
    public static function inlineTileJson(string $raw, callable $fetch): string
    {
        if (strlen($raw) > self::STYLE_MAX_BYTES || !str_contains($raw, '"sources"') || !str_contains($raw, '"url"')) {
            return $raw;
        }
        $data = json_decode($raw, true);
        if (!is_array($data) || !isset($data['version'], $data['layers'], $data['sources']) || !is_array($data['sources'])) {
            return $raw;
        }
        $changed = false;
        foreach ($data['sources'] as $id => $source) {
            if (!is_array($source) || !in_array($source['type'] ?? '', ['vector', 'raster', 'raster-dem'], true)
                || !is_string($source['url'] ?? null) || isset($source['tiles'])
                || 1 !== preg_match('#^https://#i', $source['url'])) {
                continue;
            }
            $tileJson = $fetch($source['url']);
            if (!is_array($tileJson) || !isset($tileJson['tiles']) || !is_array($tileJson['tiles']) || [] === $tileJson['tiles']
                || [] !== array_filter($tileJson['tiles'], static fn (mixed $t): bool => !is_string($t) || 1 !== preg_match('#^https://#i', $t))) {
                continue;
            }
            unset($source['url']);
            $source['tiles'] = array_values($tileJson['tiles']);
            foreach (['minzoom', 'maxzoom', 'bounds', 'scheme', 'attribution', 'tileSize', 'encoding'] as $key) {
                if (!isset($source[$key]) && isset($tileJson[$key]) && (is_scalar($tileJson[$key]) || is_array($tileJson[$key]))) {
                    $source[$key] = $tileJson[$key];
                }
            }
            $data['sources'][$id] = $source;
            $changed = true;
        }
        if (!$changed) {
            return $raw;
        }
        $encoded = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);

        return is_string($encoded) ? $encoded : $raw;
    }

    private static function isLikelyNumericStyleProperty(string $prop): bool
    {
        return (bool) preg_match('/(width|radius|opacity|size|height|base|blur|offset|padding|gap|spacing|max-width|line-height|letter-spacing|rotate)$/i', $prop);
    }

    /**
     * Recursive: null → 0 and ['get', …] → ['coalesce', ['get', …], 0] for numeric style expressions.
     *
     * Idempotent (like vmGuardGets() in the JS component): a get directly inside a coalesce is already guarded;
     * nested coalesce expressions are flattened, a fallback 0 in the middle of the chain is dropped, and so are
     * arguments after the first constant value. Calling it again changes nothing.
     */
    public static function sanitizeNumericStyleExpression(mixed $value): mixed
    {
        if (null === $value) {
            return 0;
        }
        if (!is_array($value)) {
            return $value;
        }
        // objects (e.g. legacy stops functions) and lists without an operator: only process the values
        if (!array_is_list($value) || [] === $value || !is_string($value[0])) {
            return array_map(self::sanitizeNumericStyleExpression(...), $value);
        }
        $op = $value[0];
        if ('get' === $op) {
            return ['coalesce', $value, 0];
        }
        // comparisons, conditions, text: no numeric values, nothing to guard
        if (in_array($op, self::GUARD_SKIP, true)) {
            return $value;
        }
        // guard output values only; inputs, conditions and stops stay (like vmGuardGets())
        $last = count($value) - 1;
        $isOutput = match ($op) {
            'match' => static fn (int $i): bool => $i >= 3 && (1 === $i % 2 || $i === $last),
            'case' => static fn (int $i): bool => $i >= 2 && (0 === $i % 2 || $i === $last),
            'interpolate', 'interpolate-hcl', 'interpolate-lab' => static fn (int $i): bool => $i >= 4 && 0 === $i % 2,
            'step' => static fn (int $i): bool => $i >= 2 && 0 === $i % 2,
            'coalesce' => null,
            default => static fn (int $i): bool => $i >= 1,
        };
        if (null !== $isOutput) {
            $out = [];
            foreach ($value as $i => $entry) {
                $out[] = $isOutput($i) ? self::sanitizeNumericStyleExpression($entry) : $entry;
            }

            return $out;
        }

        $isGet = static fn (mixed $e): bool => is_array($e) && array_is_list($e) && 'get' === ($e[0] ?? null);
        $rest = array_slice($value, 1);
        $args = [];
        foreach ($rest as $i => $arg) {
            $done = $isGet($arg) ? $arg : self::sanitizeNumericStyleExpression($arg);
            if (is_array($done) && array_is_list($done) && 'coalesce' === ($done[0] ?? null)) {
                $inner = array_slice($done, 1);
                if ($i < count($rest) - 1 && count($inner) > 1 && 0 === end($inner)) {
                    array_pop($inner);
                }
                array_push($args, ...$inner);
            } else {
                $args[] = $done;
            }
        }
        // nothing after the first constant value is evaluated
        foreach ($args as $i => $arg) {
            if (!is_array($arg)) {
                $args = array_slice($args, 0, $i + 1);
                break;
            }
        }
        if ($isGet(end($args))) {
            $args[] = 0;
        }

        return ['coalesce', ...$args];
    }
}
