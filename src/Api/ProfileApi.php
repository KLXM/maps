<?php

namespace Klxm\Maps\Api;

use Klxm\Maps\Profile\Profiles;
use Klxm\Maps\Proxy;
use Klxm\Maps\Source\Sources;
use Override;
use Redaxo\Core\ApiFunction\ApiFunction;
use Redaxo\Core\ApiFunction\AsApiFunction;
use Redaxo\Core\ApiFunction\Result;

/**
 * Attributes of a map profile as JSON, for maps created in the browser (<vectormap profile="…"> added by script):
 * index.php?rex-api-call=maps_profile&name=… (public). Maps in the HTML of a page are expanded on the server, they
 * never call this endpoint. Only attributes and picker defaults leave the server, no descriptions.
 */
#[AsApiFunction('maps_profile')]
final class ProfileApi extends ApiFunction
{
    protected bool $published = true;
    protected bool $requiresCsrfProtection = false;

    #[Override]
    public function execute(): Result
    {
        if (PHP_SESSION_ACTIVE === session_status()) {
            session_write_close();
        }
        $profile = Profiles::get((string) ($_GET['name'] ?? ''));
        if (null === $profile) {
            JsonResponse::send(['error' => 'Profile not found'], 404);
        }
        $data = ['name' => $profile->name, 'attributes' => (object) Sources::expandAttributes($profile->attributes), 'picker' => (object) $profile->pickerOptions()];
        $etag = '"' . md5((string) json_encode($data)) . '"';
        $headers = ['ETag' => $etag, 'Cache-Control' => 'public, no-cache'];
        if (Proxy::etagMatches((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''), $etag)) {
            JsonResponse::notModified($headers);
        }
        JsonResponse::send($data, 200, $headers);
    }
}
