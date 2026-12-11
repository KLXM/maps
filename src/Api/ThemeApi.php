<?php

namespace Klxm\Maps\Api;

use Klxm\Maps\Proxy;
use Klxm\Maps\ThemeManager;
use Override;
use Redaxo\Core\ApiFunction\ApiFunction;
use Redaxo\Core\ApiFunction\AsApiFunction;
use Redaxo\Core\ApiFunction\Result;

/** A custom theme as JSON (colours and base style only): index.php?rex-api-call=maps_theme&name=… (public) */
#[AsApiFunction('maps_theme')]
final class ThemeApi extends ApiFunction
{
    protected bool $published = true;
    protected bool $requiresCsrfProtection = false;

    #[Override]
    public function execute(): Result
    {
        if (PHP_SESSION_ACTIVE === session_status()) {
            session_write_close();
        }
        $theme = ThemeManager::getTheme((string) ($_GET['name'] ?? ''));
        if (null === $theme) {
            JsonResponse::send(['error' => 'Theme not found'], 404);
        }
        // the URL carries the version of the theme (v=…, see Maps::jsConfig()): long browser cache, otherwise revalidate
        $data = ['name' => $theme['name'] ?? '', 'base_style' => $theme['base_style'] ?? 'liberty', 'colors' => $theme['colors'] ?? []];
        if (is_string($theme['dark'] ?? null) && '' !== $theme['dark']) {
            $data['dark'] = $theme['dark'];
        }
        $etag = '"' . md5((string) json_encode($data)) . '"';
        $headers = ['ETag' => $etag, 'Cache-Control' => isset($_GET['v']) ? 'public, max-age=31536000, immutable' : 'public, no-cache'];
        if (Proxy::etagMatches((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''), $etag)) {
            JsonResponse::notModified($headers);
        }
        JsonResponse::send($data, 200, $headers);
    }
}
