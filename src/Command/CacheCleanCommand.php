<?php

namespace Klxm\Maps\Command;

use Klxm\Maps\Cache\ProxyCache;
use Redaxo\Core\Console\AbstractCommand;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Attribute\Option;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Style\SymfonyStyle;

/** @internal */
#[AsCommand(name: 'maps:cache:clean', description: 'Deletes old files of the maps proxy cache (or everything with --all)')]
final class CacheCleanCommand extends AbstractCommand
{
    public function __invoke(
        SymfonyStyle $io,
        #[Option('Delete files older than this many days (default: setting cache_max_age)')] ?int $maxAge = null,
        #[Option('Delete the oldest files until the cache is below this many megabytes (default: setting cache_max_size, 0 = no limit)')] ?int $maxSize = null,
        #[Option('Delete the whole proxy cache')] bool $all = false,
    ): int {
        if ($all) {
            if (!ProxyCache::clear()) {
                $io->error('The proxy cache could not be deleted completely.');

                return Command::FAILURE;
            }
            $io->success('Proxy cache cleared.');

            return Command::SUCCESS;
        }
        $deleted = ProxyCache::clean(null === $maxAge ? null : max(1, $maxAge), null === $maxSize ? null : max(0, $maxSize));
        $io->success($deleted['files'] . ' files deleted (' . ProxyCache::formatBytes($deleted['bytes'], '.', ',') . ').');

        return Command::SUCCESS;
    }
}
