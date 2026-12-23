<?php

namespace Klxm\Maps;

use Override;
use Redaxo\Core\Addon\Addon;
use Redaxo\Core\Backend\Controller;
use Redaxo\Core\Backend\ExtensionPoint\BackendPageChecked;
use Redaxo\Core\Backend\MainPage;
use Redaxo\Core\Backend\Page;
use Redaxo\Core\ClassDiscovery;
use Redaxo\Core\Core;
use Redaxo\Core\ExtensionPoint\Extension;
use Redaxo\Core\ExtensionPoint\ExtensionPoint;
use Redaxo\Core\Http\ExtensionPoint\ResponseOutputFilter;
use Redaxo\Core\Security\Permission;
use Redaxo\Core\Translation\I18n;
use Redaxo\Core\View\Asset;

/**
 * Maps: vector maps with MapLibre GL for REDAXO 6 – every request runs through the own server (proxy).
 * Successor of the REDAXO 5 addon vector_maps (Friends Of REDAXO).
 */
final class MapsAddon extends Addon
{
    public const string PERM = 'maps[]';

    /** Settings from code (#[AsMapsSettings]), cleaned */
    private static ?array $fixed = null;

    #[Override]
    public function boot(): void
    {
        Permission::register(self::PERM, I18n::msg('maps_perm'));

        if (!Core::isBackend()) {
            // assets only on pages with a map or picker (setting load_frontend, or used via the PHP API)
            Extension::register(ResponseOutputFilter::class, static fn (ExtensionPoint $ep): string => Maps::filter((string) $ep->subject));

            return;
        }

        if (null === Core::getUser()) {
            return;
        }

        // picker and maps on all backend pages for logged-in users: configuration as rex.maps
        Extension::register(BackendPageChecked::class, function (): void {
            Asset::setJsProperty('maps', Maps::jsConfig());
            Asset::addCssFile(Maps::assetUrl('maplibre/maplibre-gl.css'));
            Asset::addCssFile(Maps::assetUrl('build/vectormaps.css'));
            Asset::addJsFile(Maps::assetUrl('build/vectormaps.js'));

            // editors of the addon pages: script and stylesheet only there
            $editor = match ((string) Controller::getCurrentPage()) {
                'maps/themes' => 'theme-editor',
                'maps/regions' => 'regions-editor',
                'maps/demo' => 'playground',
                'maps/profiles' => 'profile-builder',
                'maps/offline' => 'offline',
                default => null,
            };
            if (null !== $editor) {
                Asset::addCssFile(Maps::assetUrl('build/' . $editor . '.css'));
                Asset::addJsFile(Maps::assetUrl('build/' . $editor . '.js'));
            }
        });
    }

    #[Override]
    public function getPages(): iterable
    {
        $main = new MainPage('addons', 'maps', I18n::msg('maps_title'));
        $main->setIcon('rex-icon fa-solid fa-map-location-dot');
        $main->setRequiredPermissions(self::PERM);
        $pages = ['demo' => 'fa-play', 'themes' => 'fa-palette', 'regions' => 'fa-draw-polygon', 'profiles' => 'fa-layer-group',
            'sources' => 'fa-location-dot', 'offline' => 'fa-cloud-arrow-down', 'cache' => 'fa-database', 'settings' => 'fa-sliders'];
        foreach ($pages as $p => $icon) {
            $page = new Page($p, I18n::msg('maps_page_' . $p))->setIcon('rex-icon fa-solid ' . $icon);
            if (in_array($p, ['profiles', 'sources', 'offline', 'cache'], true)) {
                // admins only: profiles and sources define what editors can choose and what is public, offline and
                // cache fetch from providers (hidden in the navigation for everybody else)
                $page->setRequiredPermissions('isAdmin');
            }
            if ('settings' === $p) {
                $page->setItemAttr('data-align', 'end');
            }
            $main->addSubpage($page);
        }
        // the core renders .md sub-paths as docs; README.en.md is the English edition
        $readme = str_starts_with(I18n::getLanguage(), 'de') ? 'README.md' : 'README.en.md';
        $main->addSubpage(new Page('readme', I18n::msg('maps_page_readme'))
            ->setIcon('rex-icon fa-solid fa-book')
            ->setItemAttr('data-align', 'end')
            ->setSubPath($this->getPath($readme)));

        yield $main;
    }

    /** Setting: from code (#[AsMapsSettings]), otherwise stored, otherwise the default (Settings::DEFAULTS) */
    public function setting(string $key): mixed
    {
        return Settings::value($key, self::fixedSettings(), Settings::clean((array) $this->getConfig(null, [])));
    }

    /** Language of map labels and picker: setting, otherwise the backend language ('' in the frontend = <html lang>) */
    public function language(): string
    {
        $language = (string) $this->setting('language');
        if ('' !== $language) {
            return $language;
        }

        // frontend: the browser takes the language of the page (<html lang>)
        return Core::isBackend() ? strtolower(substr(I18n::getLanguage(), 0, 2)) : '';
    }

    /**
     * Settings fixed in code (shown read-only in the backend).
     *
     * @return array<string, mixed>
     */
    public static function fixedSettings(): array
    {
        if (null !== self::$fixed) {
            return self::$fixed;
        }
        $settings = [];
        foreach (array_keys(ClassDiscovery::getInstance()->discoverByAttribute(AsMapsSettings::class, MapsSettings::class)) as $class) {
            $settings = array_replace($settings, new $class()->settings());
        }

        return self::$fixed = Settings::clean($settings);
    }
}
