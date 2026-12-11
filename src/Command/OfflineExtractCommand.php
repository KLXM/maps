<?php

namespace Klxm\Maps\Command;

use Klxm\Maps\Offline;
use Klxm\Maps\PmTiles\Extractor;
use Redaxo\Core\Console\AbstractCommand;
use Symfony\Component\Console\Attribute\Argument;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Attribute\Option;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Style\SymfonyStyle;

/**
 * Extract of an area for a local map on the console – without the time limits of web requests:
 *
 *     bin/console maps:offline-extract duisburg --bbox=6.6,51.33,6.94,51.56 --max-zoom=15
 *
 * Source: the newest Protomaps build (default), an https URL of a PMTiles archive or local:<archive>.
 */
#[AsCommand(name: 'maps:offline-extract', description: 'Extracts an area of a PMTiles archive (default: newest Protomaps build) as local map')]
final class OfflineExtractCommand extends AbstractCommand
{
    public function __invoke(
        SymfonyStyle $io,
        #[Argument('Name of the local map (a-z, 0-9, _ and -)')] string $name,
        #[Option('Area: west,south,east,north in degrees')] string $bbox = '',
        #[Option('Lowest zoom level')] int $minZoom = 0,
        #[Option('Highest zoom level (Protomaps builds: 15)')] int $maxZoom = 14,
        #[Option('https URL of a PMTiles archive or local:<archive> (default: newest Protomaps build)')] string $source = '',
        #[Option('Size limit in MB (default: setting offline_max_mb)')] int $maxMb = 0,
        #[Option('Start without asking after the size check')] bool $yes = false,
    ): int {
        if (!Offline::validName($name)) {
            $io->error('Invalid name.');

            return Command::INVALID;
        }
        $parts = array_map('trim', explode(',', $bbox));
        if (4 !== count($parts) || [] !== array_filter($parts, static fn (string $p): bool => !is_numeric($p))) {
            $io->error('--bbox=west,south,east,north is required.');

            return Command::INVALID;
        }
        if ('' === $source) {
            $source = (string) (array_values(Offline::builds(1))[0] ?? '');
            if ('' === $source) {
                $io->error('The list of Protomaps builds could not be loaded, give --source.');

                return Command::FAILURE;
            }
        } elseif (str_starts_with($source, 'local:')) {
            $source = Offline::path(substr($source, 6));
        }
        $job = Offline::job();
        if (null !== $job && $job->running()) {
            $io->error('Another extract is running (backend page Maps → Offline).');

            return Command::FAILURE;
        }
        @mkdir(Offline::dir(), 0o777, true);
        $io->text('Source: ' . $source);
        $job = Extractor::create(Offline::jobDir(), [
            'name' => $name, 'source' => $source, 'target' => Offline::path($name),
            'bbox' => [(float) $parts[0], (float) $parts[1], (float) $parts[2], (float) $parts[3]],
            'min_zoom' => max(0, $minZoom), 'max_zoom' => max($minZoom, $maxZoom),
            'max_bytes' => $maxMb > 0 ? $maxMb * 1024 * 1024 : Offline::maxBytes(),
        ]);
        $progress = $io->createProgressBar(1000);
        $progress->setMessage('plan');
        while ($job->running()) {
            $job->step(5);
            $progress->setProgress((int) round($job->progress() * 1000));
        }
        $progress->finish();
        $io->newLine(2);
        $status = Offline::jobStatus($job);
        if ('review' === $job->phase()) {
            $io->text(sprintf('%d tiles, %.1f MB (directories read: %.1f MB)', $status['tiles'], $status['bytes'] / 1048576, $status['directory_bytes'] / 1048576));
            if ($job->tooLarge()) {
                $job->cancel();
                $io->error(sprintf('Larger than the limit of %.0f MB.', $status['max_bytes'] / 1048576));

                return Command::FAILURE;
            }
            if (!$yes && !$io->confirm('Download?')) {
                $job->cancel();

                return Command::SUCCESS;
            }
            $job->confirm();
            $progress = $io->createProgressBar(1000);
            while ($job->running()) {
                $job->step(5);
                $progress->setProgress((int) round($job->progress() * 1000));
            }
            $progress->finish();
            $io->newLine(2);
        }
        if ('done' !== $job->phase()) {
            $io->error((string) ($job->state()['message'] ?? $job->phase()));

            return Command::FAILURE;
        }
        $io->success(sprintf('Local map "%s" written (%.1f MB): map-style="local:%s"', $name, filesize(Offline::path($name)) / 1048576, $name));

        return Command::SUCCESS;
    }
}
