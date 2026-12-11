<?php

namespace Klxm\Maps\Api;

use Klxm\Maps\Proxy;
use Klxm\Maps\RegionGroupManager;
use Override;
use Redaxo\Core\ApiFunction\ApiFunction;
use Redaxo\Core\ApiFunction\AsApiFunction;
use Redaxo\Core\ApiFunction\Result;
use Redaxo\Core\Http\Response;

/**
 * Region groups (public, read only): index.php?rex-api-call=maps_regions&key=…&action=geojson|get
 * geojson: the FeatureCollection for <vectormap geojson="…">, get: data of the group (regions editor).
 */
#[AsApiFunction('maps_regions')]
final class RegionsApi extends ApiFunction
{
    protected bool $published = true;
    protected bool $requiresCsrfProtection = false;

    #[Override]
    public function execute(): Result
    {
        // public read endpoint: never lock the session
        if (PHP_SESSION_ACTIVE === session_status()) {
            session_write_close();
        }
        $action = (string) ($_GET['action'] ?? 'geojson');
        $key = RegionGroupManager::sanitizeKey((string) ($_GET['key'] ?? ''));
        if ('' === $key) {
            JsonResponse::send(['error' => 'Missing key'], 400);
        }
        if (!in_array($action, ['geojson', 'get'], true)) {
            JsonResponse::send(['error' => 'Unknown action'], 400);
        }

        // unchanged since the last request: 304 without decoding the (large) file
        $file = RegionGroupManager::file($key);
        if (null === $file) {
            JsonResponse::send(['error' => 'Group not found'], 404);
        }
        $etag = '"' . md5($key . '|' . $action . '|' . filemtime($file) . '|' . filesize($file)) . '"';
        $cache = ['ETag' => $etag, 'Cache-Control' => 'public, max-age=300', 'Access-Control-Allow-Origin' => '*'];
        if (Proxy::etagMatches((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''), $etag)) {
            Response::cleanOutputBuffers();
            http_response_code(304);
            foreach ($cache as $k => $v) {
                header($k . ': ' . $v);
            }
            exit;
        }

        $item = RegionGroupManager::get($key) ?? [];
        $empty = ['type' => 'FeatureCollection', 'features' => []];
        if ('geojson' === $action) {
            JsonResponse::send($item['geojson'] ?? $empty, 200, $cache);
        }

        JsonResponse::send([
            'key' => (string) ($item['key'] ?? $key),
            'name' => (string) ($item['name'] ?? $key),
            'description' => (string) ($item['description'] ?? ''),
            'region_count' => (int) ($item['region_count'] ?? 0),
            'city_count' => (int) ($item['city_count'] ?? 0),
            'area_total_km2' => (float) ($item['area_total_km2'] ?? 0),
            'updated_at' => (string) ($item['updated_at'] ?? ''),
            'payload' => $item['payload'] ?? ['regions' => []],
            'geojson' => $item['geojson'] ?? $empty,
        ], 200, $cache);
    }
}
