<?php

namespace Klxm\Maps\Command;

use Klxm\Maps\Cache\ProxyCache;
use Redaxo\Core\Console\AbstractCommand;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Style\SymfonyStyle;

/** @internal */
#[AsCommand(name: 'maps:cache:stats', description: 'Shows size and number of files of the maps proxy cache')]
final class CacheStatsCommand extends AbstractCommand
{
    public function __invoke(SymfonyStyle $io): int
    {
        $s = ProxyCache::stats();
        $io->definitionList(
            ['Files' => (string) $s['files']],
            ['Size' => ProxyCache::formatBytes($s['bytes'], '.', ',')],
            ['Oldest' => null === $s['oldest'] ? '-' : date('Y-m-d H:i', $s['oldest'])],
            ['Newest' => null === $s['newest'] ? '-' : date('Y-m-d H:i', $s['newest'])],
        );

        return Command::SUCCESS;
    }
}
