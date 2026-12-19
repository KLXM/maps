<?php

namespace Klxm\Maps;

use Klxm\Proxy\AsProxySource;
use Klxm\Proxy\Proxy as CentralProxy;
use Klxm\Proxy\ProxyRequest;
use Klxm\Proxy\ProxySource;
use Klxm\Proxy\ProxySourceBuilder;
use Klxm\Proxy\Storage;
use Override;
use Redaxo\Core\ExtensionPoint\Extension;
use Redaxo\Core\ExtensionPoint\ExtensionPoint;
use Redaxo\Core\Translation\I18n;

use function in_array;
use function is_array;
use function is_string;

/**
 * Source "maps" of the central proxy (klxm/proxy): styles, tiles, fonts, search, routes and weather. The browser
 * only talks to the own server (index.php?rex-api-call=proxy&source=maps&url=…), the server fetches from the
 * addresses of ProxyRules::DOMAINS, the setting proxy_extra_domains and the extension points MAPS_PROXY_DOMAINS and
 * PROXY_SOURCE. Answers are kept in the data folder (pre-filled tiles survive cache:clear).
 *
 * @internal
 */
#[AsProxySource(self::NAME, label: 'maps')]
final class MapsProxySource implements ProxySource
{
    public const string NAME = 'maps';

    private const array OVERPASS = ['overpass-api.de', 'lz4.overpass-api.de', 'z.overpass-api.de'];

    #[Override]
    public function configure(ProxySourceBuilder $s): void
    {
        $addon = MapsAddon::instance();
        $tileTtl = max(1, min(365, (int) $addon->setting('cache_ttl'))) * 86400;
        $domains = [...ProxyRules::DOMAINS, ...ProxyRules::normalizeDomains((array) $addon->setting('proxy_extra_domains'))];
        // older extension point of maps, still supported (new: PROXY_SOURCE of klxm/proxy)
        $domains = (array) Extension::dispatch(new ExtensionPoint('MAPS_PROXY_DOMAINS', $domains));

        $s->allow(...array_filter($domains, is_string(...)))
            ->label(I18n::msg('maps_proxy_label'))
            ->description(I18n::msg('maps_proxy_source'))
            ->header('User-Agent', Http::userAgent())
            ->types('application/x-protobuf', 'application/vnd.mapbox-vector-tile', 'application/json', 'application/geo+json',
                'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'text/plain')
            ->maxBytes(25 * 1024 * 1024)
            ->ttl(static fn (string $url): int => ProxyRules::ttlFor($url, $tileTtl))
            ->browserCache(ProxyRules::browserCache(...))
            ->storage(Storage::Data)
            ->maxAge(max(1, (int) $addon->setting('cache_max_age')))
            ->maxSize(max(0, (int) $addon->setting('cache_max_size')))
            // a map loads dozens of tiles per view: generous, the cache answers most of them anyway
            ->rateLimit(6000)
            ->request(self::request(...))
            ->process(self::process(...));
    }

    /** Overpass queries go out as POST (long queries), Nominatim with referer and at most one request per second */
    public static function request(string $url): ?ProxyRequest
    {
        $parts = parse_url($url);
        $host = strtolower((string) ($parts['host'] ?? ''));
        $path = (string) ($parts['path'] ?? '');
        if (in_array($host, self::OVERPASS, true) && '/api/interpreter' === $path) {
            parse_str((string) ($parts['query'] ?? ''), $query);
            $data = $query['data'] ?? null;
            if (is_string($data) && '' !== $data) {
                // a timeout usually means "query too large", not a failing server: no pause
                return new ProxyRequest('https://' . $host . $path, 'POST', 'data=' . rawurlencode($data),
                    ['Content-Type' => 'application/x-www-form-urlencoded'], 25, pauseOnFailure: false);
            }
        }
        if ('nominatim.openstreetmap.org' === $host) {
            return new ProxyRequest($url, headers: ['Referer' => Http::siteHost()], timeout: 8, minInterval: 1.0);
        }

        return null;
    }

    /** Styles: fix numeric expressions, put the TileJSON of the sources into the style (one round trip less) */
    public static function process(string $body, string $type, string $url): string
    {
        if (!str_contains($type, 'json')) {
            return $body;
        }
        $body = ProxyRules::sanitizeStyleJsonString($body);

        return ProxyRules::inlineTileJson($body, static function (string $tileJsonUrl): ?array {
            $json = CentralProxy::get($tileJsonUrl, self::NAME)?->json();

            return is_array($json) ? $json : null;
        });
    }
}
