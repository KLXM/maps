<?php

namespace Klxm\Maps;

use Attribute;

/**
 * Settings of the maps in code – on a class extending {@see MapsSettings}. Values set here win over the settings page
 * of the backend, which shows them read-only.
 *
 *     #[AsMapsSettings]
 *     final class Maps extends MapsSettings
 *     {
 *         public function settings(): array
 *         {
 *             return ['default_style' => 'positron', 'default_theme' => 'redaxo', 'proxy_extra_domains' => ['https://tiles.example.org/']];
 *         }
 *     }
 */
#[Attribute(Attribute::TARGET_CLASS)]
final readonly class AsMapsSettings {}
