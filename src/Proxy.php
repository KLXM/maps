<?php

namespace Klxm\Maps;

use Redaxo\Core\ExtensionPoint\Extension;
use Redaxo\Core\ExtensionPoint\ExtensionPoint;
use Redaxo\Core\Filesystem\File;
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

    /** @var array<string,string> MIME-Type → Extension (für Content-Type-Erkennung ohne URL-Extension) */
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

    /** Upstream gilt nach einem Fehler so lange als gestört (Sekunden) – Anfragen gehen dann nicht mehr hinaus */
    private const FAIL_PAUSE = 30;
    /** Höchstgröße einer Antwort (Bytes) – größere Antworten werden abgebrochen */
    private const MAX_BYTES = 25 * 1024 * 1024;
    /** Größte JSON-Datei, die als Style geprüft und korrigiert wird */
    private const STYLE_MAX_BYTES = 3 * 1024 * 1024;
    /** Ausdrücke ohne Zahlenwerte als Argumente (Vergleiche, Bedingungen, Text) */
    private const GUARD_SKIP = ['==', '!=', '<', '<=', '>', '>=', '!', 'all', 'any', 'none', 'has', '!has', 'in', '!in',
        'to-boolean', 'to-string', 'typeof', 'geometry-type', 'id', 'properties', 'feature-state', 'zoom', 'literal',
        'within', 'distance', 'is-supported-script', 'collator', 'format', 'image', 'number-format', 'concat',
        'downcase', 'upcase', 'resolved-locale', 'at', 'index-of', 'slice', 'length'];

    /** Default list of allowed address prefixes */
    public const array DOMAINS = [
        // OpenFreeMap – Vektorkacheln, Styles, Fonts (Hauptanbieter)
        'https://tiles.openfreemap.org/',
        // VersaTiles – kostenlose Vektorkarten (OSM, Betrieb in Deutschland)
        'https://tiles.versatiles.org/',
        // basemap.de (BKG) – amtliche Vektorkarte Deutschland
        'https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/',
        'https://sgx.geodatenzentrum.de/wms_basemapde_schummerung',
        // OSM Nominatim – Adresssuche im Picker
        'https://nominatim.openstreetmap.org/',
        // Raw GitHub – statische Länder-Landflächen (GeoJSON)
        'https://raw.githubusercontent.com/',
        // GitHub raw-Redirects (u. a. aus geoBoundaries-Metadaten)
        'https://github.com/',
        // geoBoundaries API – liefert Download-Links für ADM0-Landflächen
        'https://www.geoboundaries.org/',
        // OSRM – Open Source Routing Machine (driving/walking/cycling)
        'https://router.project-osrm.org/',
        // OSM-Routing-Server: Fahrrad- und Fußgänger-Profile (via OSRM)
        'https://routing.openstreetmap.de/',
        // Transitous – ÖPNV-Routing (Motis2-API, Europa-weit)
        'https://api.transitous.org/',
        // MapTiler Cloud – Tiles, Styles, Georeferenzierung
        'https://api.maptiler.com/',
        // Stadia Maps (ex-Stamen) – Vektor- und Raster-Stile
        'https://tiles.stadiamaps.com/',
        // Protomaps CDN – Schriftarten (über PMTiles-Setup)
        'https://cdn.protomaps.com/',
        // OpenSTreetMap Community-Raster-Tiles
        'https://tile.openstreetmap.org/',
        // OSM-Tile-Spiegel
        'https://a.tile.openstreetmap.org/',
        'https://b.tile.openstreetmap.org/',
        'https://c.tile.openstreetmap.org/',
        // Overpass API – OSM-Datenabfragen (POI, Umgebungssuche)
        'https://overpass-api.de/',
        'https://lz4.overpass-api.de/',
        'https://z.overpass-api.de/',
        // Bright Sky – amtliche DWD-Wetterdaten (kostenlos, kein API-Key, Server in Deutschland)
        'https://api.brightsky.dev/',
        // Open-Meteo – weltweite Wettervorhersage (kostenlos, kein API-Key, Open-Source)
        'https://api.open-meteo.com/',
        // Esri ArcGIS Online – Satellitenbilder (World Imagery)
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
            if ('' === $line || str_starts_with($line, '#') || 1 !== preg_match('#^https?://[^/\s?#]+(/[^\s?#]*)?$#i', $line)) {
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

        $hash = md5($targetUrl);
        $cacheBase = Path::addonCache('maps', 'proxy/' . substr($hash, 0, 2) . '/' . substr($hash, 2, 2) . '/' . $hash);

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
            if ('json' === strtolower($ext)) {
                self::sanitizeCachedStyleJsonFile($cached[0]);
            }
            if (time() - (int) @filemtime($cached[0]) < $ttl) {
                self::serveFile($cached[0], $ext, $ttl);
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

    /** Darf der Proxy diese Adresse abrufen? Nur https/http-Adressen, die mit einer erlaubten Domain beginnen. */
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
     * Wie lange eine Antwort im Cache gilt (Sekunden): Kacheln, Schriften, Styles lange; Suche, Routen, Wetter kurz.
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
            str_ends_with($host, 'tile.openstreetmap.org') => self::tileTtl(),
            default => 86400,
        };
    }

    /** Lifetime of tiles, fonts and styles: setting cache_ttl (days) */
    private static function tileTtl(): int
    {
        return max(1, min(365, (int) MapsAddon::instance()->setting('cache_ttl'))) * 86400;
    }

    /** Einen zufälligen Cache-Unterordner aufräumen: Dateien älter als 60 Tage, liegengebliebene Temp-Dateien */
    private static function cleanupRandomDir(): void
    {
        $dir = Path::addonCache('maps', 'proxy/' . bin2hex(random_bytes(1)) . '/' . bin2hex(random_bytes(1)));
        if (!is_dir($dir)) {
            return;
        }
        $now = time();
        foreach ((array) @scandir($dir) as $name) {
            if (!is_string($name) || '.' === $name || '..' === $name) {
                continue;
            }
            $file = $dir . '/' . $name;
            $age = $now - (int) @filemtime($file);
            if (is_file($file) && ($age > 60 * 86400 || (str_ends_with($name, '.tmp') && $age > 3600))) {
                @unlink($file);
            }
        }
    }

    private static function fetchAndCache(string $url, string $cacheBase, array $allowedDomains, int $ttl, ?string $stale): never
    {
        // PHP dekodiert GET-Parameter automatisch – Leerzeichen und Sonderzeichen
        // müssen vor dem cURL-Aufruf re-enkodiert werden, sonst lehnt der Server ab.
        // Robuster Ansatz: Leerzeichen mit preg_replace_callback gezielt enkodieren,
        // ohne andere bereits korrekt enkodierte Sequenzen zu doppelt-enkodieren.
        // OFM nutzt Komma als Fontstack-Trennzeichen: /fonts/Font A,Font B/0-255.pbf
        // Komma ist gültiges Sub-Delimiter (RFC 3986) und darf im Pfad bleiben.
        $safeUrl = preg_replace_callback(
            '/ /',  // nur echte Leerzeichen (kommen durch PHP-Decodierung von %20)
            static fn () => '%20',
            $url
        );
        // Zusätzlich den Pfad-Teil mit parse_url normalisieren, falls vorhanden
        $parts = parse_url($safeUrl);
        if (is_array($parts) && isset($parts['path'])) {
            $encodedPath = implode('/', array_map(static function (string $s): string {
                // Nur noch verbliebene Nicht-ASCII und unsafe Zeichen enkodieren.
                // %XX bereits kodierte Sequenzen bleiben unberührt (rawurlencode würde sie doppelt kodieren).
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

        // Upstream gerade gestört: sofort antworten statt einen PHP-Prozess bis zum Timeout zu belegen
        if (self::upstreamPaused($host)) {
            if (null !== $stale) {
                self::serveFile($stale, pathinfo($stale, PATHINFO_EXTENSION), 300);
            }
            self::fail(Response::HTTP_SERVICE_UNAVAILABLE, 'Proxy upstream temporarily unavailable.', ['Retry-After' => (string) self::FAIL_PAUSE]);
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
        // Weiterleitungen selbst verfolgen: jedes Ziel muss wieder auf der Positivliste stehen (kein Umweg auf fremde Hosts)
        curl_setopt($ch, CURLOPT_FOLLOWLOCATION, false);
        // CURLOPT_ENCODING = '' lässt cURL gzip/brotli automatisch dekomprimieren
        // ohne das schickt CloudFlare komprimierte Daten, MapLibre kann sie nicht parsen
        curl_setopt($ch, CURLOPT_ENCODING, '');
        // Kurze Zeitlimits: ein langsamer Upstream darf keine PHP-Prozesse blockieren (Overpass rechnet länger)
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
        // curl_close() hat seit PHP 8.0 keine Wirkung und ist ab PHP 8.5 deprecated – Handle wird automatisch freigegeben
        unset($ch);

        if ($httpCode !== 200 || false === $content) {
            // Zeitüberschreitung, Verbindungsfehler oder Serverfehler: Upstream kurz pausieren
            // (Overpass nicht: dort heißt ein Timeout meist nur „zu große Abfrage“)
            if (!$isOverpassInterpreter && (0 === $httpCode || 429 === $httpCode || $httpCode >= 500)) {
                self::pauseUpstream($host);
            }
            // abgelaufene Fassung ist besser als ein Fehler
            if (null !== $stale) {
                self::serveFile($stale, pathinfo($stale, PATHINFO_EXTENSION), 300);
            }
            $status = ($httpCode >= 400 && $httpCode <= 599) ? $httpCode : 502;
            self::fail($status . ' Proxy upstream failed', "Proxy upstream failed (HTTP $httpCode).");
        }

        // Content-Type ohne Charset etc. extrahieren
        $contentType = strtolower(trim((string) strtok($rawContentType, ';')));

        // Extension aus Content-Type ableiten
        $ext = self::CT_TO_EXT[$contentType] ?? '';

        // Fallback: Extension aus URL-Pfad
        if ('' === $ext) {
            $urlExt = strtolower(pathinfo(parse_url($url, PHP_URL_PATH) ?? '', PATHINFO_EXTENSION));
            if ('' !== $urlExt && isset(self::MIME_MAP[$urlExt])) {
                $ext = $urlExt;
            }
        }

        // Letzter Fallback
        if ('' === $ext) {
            $ext = 'bin';
        }

        if ('json' === $ext) {
            $content = self::sanitizeStyleJsonString((string) $content);
        }

        // andere Endung als die abgelaufene Fassung: alte Datei entfernen
        if (null !== $stale && $stale !== $cacheBase . '.' . $ext) {
            @unlink($stale);
        }
        $cacheFile = $cacheBase . '.' . $ext;
        self::writeAtomic($cacheFile, (string) $content);

        self::serveFile($cacheFile, $ext, $ttl);
    }

    private static function serveFile(string $filePath, string $ext, int $maxAge = 604800): never
    {
        $contentType = self::MIME_MAP[$ext] ?? 'application/octet-stream';

        Response::cleanOutputBuffers();
        // browser cache like the server cache (at most 7 days): search, routes and weather stay current
        Response::sendCacheControl('public, max-age=' . min($maxAge, 604800));
        Response::setHeader('Access-Control-Allow-Origin', '*');
        Response::setHeader('X-Content-Type-Options', 'nosniff');
        Response::sendFile($filePath, $contentType);
        exit;
    }

    /** Datei atomar schreiben (temporär + umbenennen) – parallele Leser bekommen nie eine halbe Datei */
    private static function writeAtomic(string $file, string $content): void
    {
        $dir = dirname($file);
        if (!is_dir($dir)) {
            @mkdir($dir, 0777, true);
        }
        // Punkt vorn: passt nicht auf das Suchmuster des Caches (hash.*)
        $tmp = $dir . '/.' . basename($file) . '.' . bin2hex(random_bytes(4)) . '.tmp';
        if (false === @file_put_contents($tmp, $content) || !@rename($tmp, $file)) {
            @unlink($tmp);
        }
    }

    private static function pauseFile(string $host): string
    {
        return Path::addonCache('maps', 'proxy/_paused/' . md5($host));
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

    private static function sanitizeCachedStyleJsonFile(string $filePath): void
    {
        // Nur kleine Dateien prüfen (Styles sind ein paar hundert KB, GeoJSON kann groß sein)
        if ((int) @filesize($filePath) > self::STYLE_MAX_BYTES) {
            return;
        }
        $raw = File::get($filePath);
        // Reparatur nur nötig, wenn die Datei noch mehrfach eingewickelte Ausdrücke enthält (ältere Fassungen)
        if (!is_string($raw) || !str_contains($raw, '["coalesce",["coalesce"')) {
            return;
        }
        if (!is_string($raw) || '' === $raw) {
            return;
        }

        // Korrektur ist idempotent: alte, mehrfach eingewickelte Einträge werden einmal repariert, danach bleibt die Datei
        $sanitized = self::sanitizeStyleJsonString($raw);
        if ($sanitized !== $raw) {
            self::writeAtomic($filePath, $sanitized);
        }
    }

    public static function sanitizeStyleJsonString(string $raw): string
    {
        // Nur echte Style-Dokumente: klein genug und mit layers/sources – große GeoJSON-Antworten gar nicht dekodieren
        if (strlen($raw) > self::STYLE_MAX_BYTES || !str_contains($raw, '"layers"') || !str_contains($raw, '"sources"')) {
            return $raw;
        }
        $data = json_decode($raw, true);
        if (!is_array($data)) {
            return $raw;
        }

        // Nur echte Style-Dokumente anpassen (nicht Geocoder-/Routing-JSON etc.).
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

    private static function isLikelyNumericStyleProperty(string $prop): bool
    {
        return (bool) preg_match('/(width|radius|opacity|size|height|base|blur|offset|padding|gap|spacing|max-width|line-height|letter-spacing|rotate)$/i', $prop);
    }

    /**
     * Rekursiv: null → 0 und ['get', …] → ['coalesce', ['get', …], 0] für numerische Style-Expressions.
     *
     * Idempotent (wie vmGuardGets() in vectormaps.js): Ein get direkt in einem coalesce ist schon abgesichert und
     * bleibt; verschachtelte coalesce werden eingeebnet, ein früher angehängter Fallback 0 mitten in der Kette
     * entfällt, Argumente hinter dem ersten festen Wert ebenso. Mehrfacher Aufruf ändert nichts mehr, und früher
     * mehrfach eingewickelte Styles im Cache werden wieder gerade.
     */
    public static function sanitizeNumericStyleExpression(mixed $value): mixed
    {
        if (null === $value) {
            return 0;
        }
        if (!is_array($value)) {
            return $value;
        }
        // Objekte (z. B. alte Stops-Funktionen) und Listen ohne Operator: nur die Werte bearbeiten
        if (!array_is_list($value) || [] === $value || !is_string($value[0])) {
            return array_map(self::sanitizeNumericStyleExpression(...), $value);
        }
        $op = $value[0];
        if ('get' === $op) {
            return ['coalesce', $value, 0];
        }
        // Vergleiche, Bedingungen, Text: keine Zahlenwerte – nichts absichern
        if (in_array($op, self::GUARD_SKIP, true)) {
            return $value;
        }
        // nur Ausgabewerte absichern – Eingaben, Bedingungen und Stufen bleiben (wie vmGuardGets() in vectormaps.js)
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
        // hinter dem ersten festen Wert wird nichts mehr ausgewertet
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
