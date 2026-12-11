<?php

namespace Klxm\Maps\Api;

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
        // no browser cache: changes of a theme apply at once
        JsonResponse::send(['name' => $theme['name'] ?? '', 'base_style' => $theme['base_style'] ?? 'liberty', 'colors' => $theme['colors'] ?? []]);
    }
}
