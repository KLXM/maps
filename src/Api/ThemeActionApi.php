<?php

namespace Klxm\Maps\Api;

use Klxm\Maps\MapsAddon;
use Klxm\Maps\ThemeManager;
use Override;
use Redaxo\Core\ApiFunction\ApiFunction;
use Redaxo\Core\ApiFunction\AsApiFunction;
use Redaxo\Core\ApiFunction\Result;
use Redaxo\Core\Core;
use Redaxo\Core\Http\Request;
use Redaxo\Core\Security\CsrfToken;

/**
 * Save, delete, import and list custom themes (theme editor): backend only, permission maps[], CSRF token of this
 * api function (ThemeActionApi::getUrlParams()). POST: action=save|delete|import|list, name, base_style, colors[…], json.
 */
#[AsApiFunction('maps_theme_action')]
final class ThemeActionApi extends ApiFunction
{
    protected bool $published = false;
    // checked here, so that the answer is JSON instead of the default message of the api functions
    protected bool $requiresCsrfProtection = false;

    #[Override]
    public function execute(): Result
    {
        $user = Core::getUser();
        if (null === $user || !$user->hasPerm(MapsAddon::PERM)) {
            JsonResponse::send(['success' => false, 'error' => 'Forbidden'], 403);
        }
        if (!CsrfToken::factory(self::class)->isValid()) {
            JsonResponse::send(['success' => false, 'error' => 'CSRF token invalid'], 403);
        }

        $name = Request::post('name', 'string', '');
        switch (Request::post('action', 'string', '')) {
            case 'save':
                $colors = [];
                foreach ((array) Request::post('colors', 'array', []) as $k => $v) {
                    if (is_string($k) && is_string($v)) {
                        $colors[$k] = $v;
                    }
                }
                $ok = ThemeManager::saveTheme($name, $colors, Request::post('base_style', 'string', 'liberty'), Request::post('dark', 'string', ''));
                JsonResponse::send(['success' => $ok, 'name' => ThemeManager::sanitizeName($name)]);

            case 'delete':
                JsonResponse::send(['success' => ThemeManager::deleteTheme($name)]);

            case 'import':
                $stored = ThemeManager::import(Request::post('json', 'string', ''), $name);
                JsonResponse::send(['success' => null !== $stored, 'name' => (string) $stored], null === $stored ? 400 : 200);

            case 'list':
                JsonResponse::send(ThemeManager::getCustomThemes());

            default:
                JsonResponse::send(['success' => false, 'error' => 'Unknown action'], 400);
        }
    }
}
