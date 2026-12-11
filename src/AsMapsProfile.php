<?php

namespace Klxm\Maps;

use Attribute;

/**
 * Registers a map profile from code (class implementing MapsProfile):
 *
 *     #[AsMapsProfile('stores', label: 'Filialen')]
 *     final class StoresMap implements MapsProfile
 *     {
 *         public function configure(MapsProfileBuilder $p): void
 *         {
 *             $p->style('positron')->cluster()->markerList()->picker(zoom: 14);
 *         }
 *     }
 *
 * Usable as <vectormap profile="stores">, Maps::map()->profile('stores'), in the module (profile select), in the
 * YForm field (->profile('stores')) and in the core form field (#[Location(…, profile: 'stores')]).
 * Profiles from code win over profiles saved in the backend, which win over the built-in ones.
 */
#[Attribute(Attribute::TARGET_CLASS)]
final readonly class AsMapsProfile
{
    public function __construct(
        /** Key: a-z, 0-9, ".", "_" and "-" (built-in profiles start with "maps.") */
        public string $name,
        /** Name shown in selects and lists (default: the key) */
        public string $label = '',
        public string $description = '',
        /** Order in lists and selects (lower first, then by label) */
        public int $priority = 0,
    ) {}
}
