<?php

namespace Klxm\Maps\Api;

use Klxm\Maps\Proxy;
use Klxm\Maps\Source\Source;
use Klxm\Maps\Source\Sources;
use Override;
use Redaxo\Core\ApiFunction\ApiFunction;
use Redaxo\Core\ApiFunction\AsApiFunction;
use Redaxo\Core\ApiFunction\Result;
use Throwable;

/**
 * Places of a configured source as GeoJSON (public, read only): index.php?rex-api-call=maps_source&name=…
 * Only sources configured by admins (#[AsMapsSource], backend page "Datenquellen") – the request names nothing but
 * the source, never a table or a column.
 */
#[AsApiFunction('maps_source')]
final class SourceApi extends ApiFunction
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
        $source = Source::isValidName($name) ? Sources::get($name) : null;
        if (null === $source) {
            JsonResponse::send(['error' => 'Source not found'], 404);
        }
        try {
            $data = Sources::geoJson($source);
        } catch (Throwable) {
            // details only in the backend (page "Datenquellen"), never to visitors
            JsonResponse::send(['error' => 'Source not available'], 500);
        }
        $etag = '"' . md5((string) json_encode($data)) . '"';
        $headers = ['ETag' => $etag, 'Cache-Control' => 'public, max-age=60, stale-while-revalidate=300'];
        if (Proxy::etagMatches((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''), $etag)) {
            JsonResponse::notModified($headers);
        }
        JsonResponse::send($data, 200, $headers);
    }
}
