<?php

namespace Klxm\Maps\Api;

use Klxm\Maps\Point;
use Klxm\Maps\Proxy;
use Klxm\Maps\Svg\SvgMaps;
use Override;
use Redaxo\Core\ApiFunction\ApiFunction;
use Redaxo\Core\ApiFunction\AsApiFunction;
use Redaxo\Core\ApiFunction\Result;
use Redaxo\Core\Http\Response;

use function is_array;
use function is_string;
use function md5;

/**
 * Map as SVG image (public): index.php?rex-api-call=maps_svg&q=…&s=… – only addresses signed by this server
 * (Maps::staticUrl(), Maps::staticImage()), so nobody can make the server render arbitrary maps. Street maps or region
 * groups, ETag/304, cached in the addon cache; a restrictive CSP for the SVG document itself.
 */
#[AsApiFunction('maps_svg')]
final class SvgApi extends ApiFunction
{
    protected bool $published = true;
    protected bool $requiresCsrfProtection = false;

    #[Override]
    public function execute(): Result
    {
        if (PHP_SESSION_ACTIVE === session_status()) {
            session_write_close();
        }
        $params = SvgMaps::verify((string) ($_GET['q'] ?? ''), (string) ($_GET['s'] ?? ''));
        if (null === $params) {
            JsonResponse::send(['error' => 'Invalid signature'], 403);
        }
        $etag = '"' . md5(SvgMaps::VERSION . '|' . (string) ($_GET['q'] ?? '')) . '-' . (int) (time() / SvgMaps::TTL) . '"';
        $headers = [
            'ETag' => $etag,
            'Cache-Control' => 'public, max-age=86400',
            'X-Content-Type-Options' => 'nosniff',
            // the SVG is a document of its own: no scripts, only its own style element (dark mode)
            'Content-Security-Policy' => "default-src 'none'; style-src 'unsafe-inline'",
        ];
        if (Proxy::etagMatches((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''), $etag)) {
            JsonResponse::notModified($headers);
        }

        $svg = null;
        if ('regions' === ($params['kind'] ?? '') && is_string($params['key'] ?? null)) {
            $svg = SvgMaps::regions($params['key'], [
                'width' => $params['w'] ?? 800,
                'height' => ($params['h'] ?? 0) > 0 ? $params['h'] : null,
                'theme' => $params['t'] ?? 'auto',
                'dark' => 1 === ($params['d'] ?? 0),
                'background' => 1 === ($params['bg'] ?? 0),
                'labels' => 1 === ($params['l'] ?? 1),
                'place_labels' => 1 === ($params['pl'] ?? 1),
                'links' => 1 === ($params['links'] ?? 1),
                'print' => 1 === ($params['p'] ?? 0),
                'title' => (string) ($params['title'] ?? ''),
            ]);
        } elseif ('street' === ($params['kind'] ?? '') && Point::isValid((float) ($params['lat'] ?? 999), (float) ($params['lng'] ?? 999))) {
            $svg = SvgMaps::street(
                new Point((float) $params['lat'], (float) $params['lng']),
                (float) ($params['z'] ?? 14),
                (int) ($params['w'] ?? 800),
                (int) ($params['h'] ?? 450),
                is_array($params['t'] ?? null) || is_string($params['t'] ?? null) ? $params['t'] : 'auto',
                is_array($params['m'] ?? null) ? $params['m'] : [],
                [
                    'dark' => match ($params['d'] ?? 0) { 1 => true, 2 => 'auto', default => false },
                    'labels' => 1 === ($params['l'] ?? 1),
                    'print' => 1 === ($params['p'] ?? 0),
                    'language' => (string) ($params['lang'] ?? ''),
                    'title' => (string) ($params['title'] ?? ''),
                ],
            );
        }
        if (null === $svg) {
            JsonResponse::send(['error' => 'Not found'], 404);
        }

        Response::cleanOutputBuffers();
        http_response_code(200);
        header('Content-Type: image/svg+xml; charset=utf-8');
        foreach ($headers as $name => $value) {
            header($name . ': ' . $value);
        }
        echo $svg;
        exit;
    }
}
