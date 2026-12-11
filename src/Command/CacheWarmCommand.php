<?php

namespace Klxm\Maps\Command;

use Klxm\Maps\Cache\TileWarmer;
use Klxm\Maps\Cache\WarmArea;
use Redaxo\Core\Console\AbstractCommand;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Attribute\Option;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Style\SymfonyStyle;

/** @internal */
#[AsCommand(
    name: 'maps:cache:warm',
    description: 'Pre-fills the maps proxy cache with the tiles of an area',
    help: 'Without --bbox the areas of the setting cache_warm_areas are filled. Example: maps:cache:warm --bbox=6.62,51.33,6.93,51.56 --min-zoom=10 --max-zoom=14',
)]
final class CacheWarmCommand extends AbstractCommand
{
    public function __invoke(
        SymfonyStyle $io,
        #[Option('Area as west,south,east,north (degrees)')] ?string $bbox = null,
        #[Option('Lowest zoom level')] int $minZoom = 0,
        #[Option('Highest zoom level')] int $maxZoom = 14,
        #[Option('Map style or theme (default: setting default_style)')] string $style = '',
        #[Option('Only count the tiles, fetch nothing')] bool $dryRun = false,
    ): int {
        if (null !== $bbox) {
            $area = WarmArea::fromArray(['name' => 'bbox', 'bbox' => $bbox, 'minzoom' => $minZoom, 'maxzoom' => $maxZoom, 'style' => $style]);
            if (null === $area) {
                $io->error('Invalid --bbox, expected west,south,east,north.');

                return Command::INVALID;
            }
            $areas = [$area];
        } else {
            $areas = TileWarmer::areas();
            if ([] === $areas) {
                $io->note('No areas configured (setting cache_warm_areas) and no --bbox given.');

                return Command::SUCCESS;
            }
        }

        $ok = true;
        foreach ($areas as $area) {
            if ($dryRun) {
                $io->writeln(sprintf('%s: about %d tiles per tile source (zoom %d–%d, limit %d)', $area->name, $area->tileCount(), $area->minZoom, $area->maxZoom, WarmArea::MAX_TILES));
                continue;
            }
            $io->writeln(sprintf('%s: zoom %d–%d …', $area->name, $area->minZoom, $area->maxZoom));
            $r = TileWarmer::warm($area);
            $line = sprintf('%s: %d fetched, %d already cached, %d failed, %d skipped of %d', $area->name, $r['fetched'], $r['cached'], $r['failed'], $r['skipped'], $r['total']);
            if ('' !== $r['error']) {
                $ok = false;
                $io->error($line . ' – ' . match ($r['error']) {
                    'too_many' => 'more than ' . WarmArea::MAX_TILES . ' tiles, choose a smaller area or fewer zoom levels',
                    'style' => 'the map style could not be loaded (or may not be pre-filled)',
                    'no_sources' => 'the style has no tile sources that may be pre-filled',
                    'upstream' => 'the provider failed or limits requests, try again later',
                    default => $r['error'],
                });
            } else {
                $io->success($line);
            }
        }

        return $ok ? Command::SUCCESS : Command::FAILURE;
    }
}
