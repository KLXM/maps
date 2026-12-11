<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests;

use PHPUnit\Framework\TestCase;

/**
 * Both lang files have the same keys, and every key used literally in PHP, pages and JS exists.
 */
final class LangTest extends TestCase
{
    /** @return array<string,string> */
    private static function load(string $lang): array
    {
        $keys = [];
        foreach (file(dirname(__DIR__) . '/lang/' . $lang . '.lang', FILE_IGNORE_NEW_LINES) ?: [] as $line) {
            if ('' === trim($line) || str_starts_with(ltrim($line), '#') || !str_contains($line, '=')) {
                continue;
            }
            [$key, $value] = explode('=', $line, 2);
            $keys[trim($key)] = trim($value);
        }

        return $keys;
    }

    public function testBothLanguagesHaveTheSameKeys(): void
    {
        $de = self::load('de_de');
        $en = self::load('en_gb');
        self::assertSame([], array_keys(array_diff_key($de, $en)), 'missing in en_gb');
        self::assertSame([], array_keys(array_diff_key($en, $de)), 'missing in de_de');
        self::assertSame([], array_keys(array_filter($de, static fn (string $v): bool => '' === $v)), 'empty values in de_de');
        self::assertSame([], array_keys(array_filter($en, static fn (string $v): bool => '' === $v)), 'empty values in en_gb');
    }

    public function testEveryUsedKeyExists(): void
    {
        $known = self::load('de_de');
        $root = dirname(__DIR__);
        $files = [];
        foreach (['src', 'pages'] as $dir) {
            $it = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($root . '/' . $dir, \FilesystemIterator::SKIP_DOTS));
            foreach ($it as $file) {
                if ('php' === $file->getExtension()) {
                    $files[] = $file->getPathname();
                }
            }
        }
        $missing = [];
        // every quoted maps_… string is a lang key, except these identifiers (API functions, module, CSRF, config)
        $notKeys = ['maps_geocode', 'maps_map', 'maps_profile', 'maps_profiles', 'maps_proxy', 'maps_regions',
            'maps_settings', 'maps_theme', 'maps_theme_action', 'maps_source', 'maps_sources', 'maps_offline', 'maps_pmtiles',
            'maps_extract', 'maps_svg'];
        $patterns = ['/[\'"](maps_[a-z0-9_]*[a-z0-9])[\'"]/', '/translate:(maps_[a-z0-9_]*[a-z0-9])/'];
        foreach ($files as $file) {
            $code = (string) file_get_contents($file);
            foreach ($patterns as $pattern) {
                preg_match_all($pattern, $code, $m);
                foreach ($m[1] as $key) {
                    if (!isset($known[$key]) && !in_array($key, $notKeys, true)) {
                        $missing[] = $key . ' (' . substr($file, strlen($root) + 1) . ')';
                    }
                }
            }
        }
        self::assertSame([], array_values(array_unique($missing)));
    }
}
