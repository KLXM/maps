<?php

namespace Klxm\Maps;

use Klxm\Maps\PmTiles\Extractor;
use Klxm\Maps\PmTiles\FileSource;
use Klxm\Maps\PmTiles\PmTiles;
use Klxm\Maps\PmTiles\Reader;
use Redaxo\Core\Filesystem\Path;
use Redaxo\Core\Translation\I18n;
use RuntimeException;
use Throwable;

use function is_array;
use function is_file;
use function is_string;
use function preg_match;

/**
 * Local maps: PMTiles archives in the data folder of the addon (var/data/addons/maps/pmtiles/<name>.pmtiles), served
 * same-origin by the endpoint maps_pmtiles and drawn with the Protomaps basemap style (map-style="local:<name>").
 * Archives come from an extract of a public Protomaps build (Extractor, admin page maps/offline), an upload or a
 * copy via SFTP.
 */
final class Offline
{
    public const string NAME_PATTERN = '/^[a-z0-9][a-z0-9_-]{0,59}$/';

    /** Flavours of the Protomaps basemap; the first one is the default, "dark" the dark-mode counterpart */
    public const array FLAVORS = ['light', 'dark', 'white', 'grayscale', 'black'];

    /** Daily planet builds of Protomaps (list of files, server side only) */
    public const string BUILDS_URL = 'https://build-metadata.protomaps.dev/builds.json';
    public const string BUILD_BASE = 'https://build.protomaps.com/';

    public static function dir(): string
    {
        return Path::addonData('maps', 'pmtiles/');
    }

    public static function jobDir(): string
    {
        return Path::addonData('maps', 'pmtiles/.job');
    }

    public static function validName(string $name): bool
    {
        return 1 === preg_match(self::NAME_PATTERN, $name);
    }

    /** File of an archive (it may not exist) */
    public static function path(string $name): string
    {
        if (!self::validName($name)) {
            throw new RuntimeException('maps: invalid archive name');
        }

        return self::dir() . $name . '.pmtiles';
    }

    public static function exists(string $name): bool
    {
        return self::validName($name) && is_file(self::path($name));
    }

    /** Version of an archive for its URL (changes when the file is replaced) */
    public static function version(string $name): string
    {
        $file = self::path($name);

        return substr(md5(@filemtime($file) . '-' . @filesize($file)), 0, 10);
    }

    /** ETag of an archive (strong, from date and size) */
    public static function etag(string $file): string
    {
        return '"' . dechex((int) @filemtime($file)) . '-' . dechex((int) @filesize($file)) . '"';
    }

    /**
     * Names of the stored archives, sorted.
     *
     * @return list<string>
     */
    public static function names(): array
    {
        $names = [];
        foreach (glob(self::dir() . '*.pmtiles') ?: [] as $file) {
            $name = basename($file, '.pmtiles');
            if (self::validName($name)) {
                $names[] = $name;
            }
        }
        sort($names);

        return $names;
    }

    /**
     * Details of an archive: size, date, zoom levels, bounds, tile type, extract info and attribution of the metadata.
     *
     * @return array{name: string, size: int, mtime: int, min_zoom: int, max_zoom: int, bounds: array{0: float, 1: float, 2: float, 3: float}, center: array{0: float, 1: float, 2: int}, tile_type: string, vector: bool, attribution: string, extract: array<string, mixed>, error: string}
     */
    public static function info(string $name): array
    {
        $file = self::path($name);
        $info = ['name' => $name, 'size' => (int) @filesize($file), 'mtime' => (int) @filemtime($file), 'min_zoom' => 0, 'max_zoom' => 0,
            'bounds' => [0.0, 0.0, 0.0, 0.0], 'center' => [0.0, 0.0, 0], 'tile_type' => 'unknown', 'vector' => false, 'attribution' => '', 'extract' => [], 'error' => ''];
        try {
            $reader = new Reader(new FileSource($file));
            $h = $reader->header;
            $meta = $reader->metadata();
            $info['min_zoom'] = (int) $h['min_zoom'];
            $info['max_zoom'] = (int) $h['max_zoom'];
            $info['bounds'] = [(float) $h['min_lon'], (float) $h['min_lat'], (float) $h['max_lon'], (float) $h['max_lat']];
            $info['center'] = [(float) $h['center_lon'], (float) $h['center_lat'], (int) $h['center_zoom']];
            $info['tile_type'] = PmTiles::tileTypeName((int) $h['tile_type']);
            $info['vector'] = PmTiles::TILE_MVT === $h['tile_type'];
            $info['attribution'] = is_string($meta['attribution'] ?? null) ? strip_tags($meta['attribution']) : '';
            $info['extract'] = is_array($meta['maps_extract'] ?? null) ? $meta['maps_extract'] : [];
        } catch (Throwable $e) {
            $info['error'] = $e->getMessage();
        }

        return $info;
    }

    /** Check a file (upload, SFTP) and move it into the archive folder */
    public static function import(string $file, string $name, bool $move = true): void
    {
        $target = self::path($name);
        $reader = new Reader(new FileSource($file));
        if (PmTiles::TILE_MVT !== $reader->header['tile_type']) {
            throw new RuntimeException(I18n::rawMsg('maps_offline_not_vector'));
        }
        if (!is_dir(self::dir())) {
            @mkdir(self::dir(), 0o777, true);
        }
        $tmp = $target . '.part';
        $ok = $move ? @move_uploaded_file($file, $tmp) || @rename($file, $tmp) : @copy($file, $tmp);
        if (!$ok || !@rename($tmp, $target)) {
            @unlink($tmp);
            throw new RuntimeException(I18n::rawMsg('maps_offline_write_error'));
        }
    }

    public static function delete(string $name): bool
    {
        return self::exists($name) && @unlink(self::path($name));
    }

    /**
     * Styles of the local archives for the style choices: local:<name> (light, follows dark mode) and the other
     * flavours as local:<name>:<flavor>.
     *
     * @return array<string, string>
     */
    public static function styles(): array
    {
        $styles = [];
        foreach (self::names() as $name) {
            foreach (self::FLAVORS as $flavor) {
                $key = 'local:' . $name . ('light' === $flavor ? '' : ':' . $flavor);
                $styles[$key] = I18n::rawMsg('maps_style_local', $name, I18n::rawMsg('maps_offline_flavor_' . $flavor));
            }
        }

        return $styles;
    }

    /** Is this a style key of a local archive (local:<name>[:<flavor>])? */
    public static function isLocalStyle(string $key): bool
    {
        return 1 === preg_match('/^local:[a-z0-9][a-z0-9_-]{0,59}(:(' . implode('|', self::FLAVORS) . '))?$/', $key);
    }

    /**
     * Archive versions for the component: name → version (part of the archive URL, so the browser may cache it).
     *
     * @return array<string, string>
     */
    public static function versions(): array
    {
        $out = [];
        foreach (self::names() as $name) {
            $out[$name] = self::version($name);
        }

        return $out;
    }

    /**
     * The newest planet builds of Protomaps (file name → URL), newest first; empty when the list cannot be loaded.
     *
     * @return array<string, string>
     */
    public static function builds(int $limit = 7): array
    {
        $list = \Klxm\Proxy\Proxy::get(self::BUILDS_URL, MapsProxySource::NAME)?->json() ?? [];
        $out = [];
        foreach (array_reverse($list) as $build) {
            $key = is_array($build) ? (string) ($build['key'] ?? '') : '';
            if (1 === preg_match('/^\d{8}\.pmtiles$/', $key)) {
                $out[$key] = self::BUILD_BASE . $key;
            }
            if (\count($out) >= $limit) {
                break;
            }
        }

        return $out;
    }

    /** Largest upload PHP accepts (upload_max_filesize, post_max_size) in bytes */
    public static function uploadLimit(): int
    {
        $bytes = static function (string $value): int {
            $value = trim($value);
            $n = (int) $value;

            return match (strtolower(substr($value, -1))) {
                'g' => $n * 1_073_741_824,
                'm' => $n * 1_048_576,
                'k' => $n * 1024,
                default => $n,
            };
        };
        $limits = array_filter([$bytes((string) ini_get('upload_max_filesize')), $bytes((string) ini_get('post_max_size'))], static fn (int $v): bool => $v > 0);

        return [] === $limits ? 0 : min($limits);
    }

    /** Size limit of an extract in bytes (setting offline_max_mb) */
    public static function maxBytes(): int
    {
        return (int) MapsAddon::instance()->setting('offline_max_mb') * 1024 * 1024;
    }

    public static function job(): ?Extractor
    {
        return Extractor::load(self::jobDir());
    }

    /**
     * Status of the current job for the assistant (JSON).
     *
     * @return array<string, mixed>
     */
    public static function jobStatus(?Extractor $job): array
    {
        if (null === $job) {
            return ['phase' => 'none'];
        }
        $s = $job->state();

        return [
            'phase' => $job->phase(),
            'name' => $s['name'] ?? '',
            'progress' => round($job->progress(), 4),
            'area_tiles' => (int) ($s['area_tiles'] ?? 0),
            'entries' => (int) ($s['entries'] ?? 0),
            'tiles' => (int) ($s['blobs'] ?? 0),
            'bytes' => (int) ($s['bytes'] ?? 0),
            'fetched' => (int) ($s['fetched'] ?? 0),
            'max_bytes' => (int) ($s['max_bytes'] ?? 0),
            'too_large' => 'review' === $job->phase() && $job->tooLarge(),
            'directory_bytes' => (int) ($s['directory_bytes'] ?? 0),
            'message' => (string) ($s['message'] ?? ''),
            'min_zoom' => (int) ($s['min_zoom'] ?? 0),
            'max_zoom' => (int) ($s['max_zoom'] ?? 0),
        ];
    }
}
