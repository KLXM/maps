<?php

namespace Klxm\Maps;

use Override;
use Redaxo\Core\Addon\Addon;

/**
 * Maps: vector maps with MapLibre GL for REDAXO 6 – every request runs through the own server (proxy).
 * Successor of the REDAXO 5 addon vector_maps (Friends Of REDAXO).
 */
final class MapsAddon extends Addon
{
    #[Override]
    public function boot(): void
    {
    }
}
