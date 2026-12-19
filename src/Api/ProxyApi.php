<?php

namespace Klxm\Maps\Api;

use Klxm\Maps\MapsProxySource;
use Klxm\Proxy\Proxy;
use Override;
use Redaxo\Core\ApiFunction\ApiFunction;
use Redaxo\Core\ApiFunction\AsApiFunction;
use Redaxo\Core\ApiFunction\Result;

use const PHP_SESSION_ACTIVE;

/**
 * Old address of the maps proxy (index.php?rex-api-call=maps_proxy&target_url=…), kept for pages and scripts cached
 * before beta.9: answers through the source "maps" of the central proxy (klxm/proxy). New code uses
 * index.php?rex-api-call=proxy&source=maps&url=….
 *
 * @deprecated since 1.0.0-beta.9, removed with 1.0.0
 */
#[AsApiFunction('maps_proxy')]
final class ProxyApi extends ApiFunction
{
    protected bool $published = true;
    protected bool $requiresCsrfProtection = false;

    #[Override]
    public function execute(): Result
    {
        if (PHP_SESSION_ACTIVE === session_status()) {
            session_write_close();
        }
        Proxy::send(Proxy::reply(MapsProxySource::NAME, (string) ($_GET['target_url'] ?? ''), $_SERVER));
    }
}
