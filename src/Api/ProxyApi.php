<?php

namespace Klxm\Maps\Api;

use Klxm\Maps\Proxy;
use Override;
use Redaxo\Core\ApiFunction\ApiFunction;
use Redaxo\Core\ApiFunction\AsApiFunction;
use Redaxo\Core\ApiFunction\Result;

/** Proxy for styles, tiles, fonts, search and routing: index.php?rex-api-call=maps_proxy&target_url=… (public) */
#[AsApiFunction('maps_proxy')]
final class ProxyApi extends ApiFunction
{
    protected bool $published = true;
    protected bool $requiresCsrfProtection = false;

    #[Override]
    public function execute(): Result
    {
        Proxy::handle((string) ($_GET['target_url'] ?? ''));
    }
}
