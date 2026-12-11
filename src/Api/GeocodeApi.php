<?php

namespace Klxm\Maps\Api;

use Klxm\Maps\Geo;
use Override;
use Redaxo\Core\ApiFunction\ApiFunction;
use Redaxo\Core\ApiFunction\AsApiFunction;
use Redaxo\Core\ApiFunction\Result;
use Redaxo\Core\Core;
use Redaxo\Core\Security\BackendLogin;

/**
 * Address search of the own server for the picker: index.php?rex-api-call=maps_geocode&q=…&lang=de → [{label, lat, lng}].
 * Only for logged-in backend users (also in the frontend, e.g. a frontend editor) – Nominatim allows no bulk requests.
 */
#[AsApiFunction('maps_geocode')]
final class GeocodeApi extends ApiFunction
{
    protected bool $published = true;
    protected bool $requiresCsrfProtection = false;

    #[Override]
    public function execute(): Result
    {
        $user = Core::getUser() ?? BackendLogin::createUser();
        if (PHP_SESSION_ACTIVE === session_status()) {
            session_write_close();
        }
        if (null === $user) {
            JsonResponse::send(['error' => 'Unauthorized'], 401);
        }
        $results = [];
        foreach (Geo::geocode((string) ($_GET['q'] ?? ''), (string) ($_GET['lang'] ?? '') ?: null, (int) ($_GET['limit'] ?? 5)) as $r) {
            $results[] = ['label' => $r->label, 'lat' => $r->point->lat, 'lng' => $r->point->lng];
        }
        JsonResponse::send($results, 200, ['Cache-Control' => 'private, max-age=3600']);
    }
}
