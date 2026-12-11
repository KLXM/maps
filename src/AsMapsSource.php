<?php

namespace Klxm\Maps;

use Attribute;

/**
 * Registers a place source from code (class implementing MapsSource): markers from the records of a table.
 *
 *     #[AsMapsSource('stores', label: 'Filialen')]
 *     final class StoreSource implements MapsSource
 *     {
 *         public function configure(MapsSourceBuilder $s): void
 *         {
 *             $s->table('rex_store')->location('position')->title('name')->description('teaser')
 *               ->image('image', 'rex_media_small')->link('website')->category('type')
 *               ->where('status', 1)->orderBy('name');
 *         }
 *     }
 *
 * Usable as <vectormap source="stores">, Maps::map()->source('stores'), in profiles ($p->source('stores')) and in
 * the module "Karte". Only tables and columns configured here are ever read; sources from code win over sources
 * saved on the backend page "Datenquellen".
 */
#[Attribute(Attribute::TARGET_CLASS)]
final readonly class AsMapsSource
{
    public function __construct(
        /** Key: a-z, 0-9, "_" and "-" */
        public string $name,
        /** Name shown in selects and lists (default: the key) */
        public string $label = '',
    ) {}
}
