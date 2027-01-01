<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests;

use Klxm\Maps\Settings;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/autoload.php';

/** Settings: cleaning and precedence code > stored > default */
final class SettingsTest extends TestCase
{
    public function testClean(): void
    {
        self::assertSame([
            'load_frontend' => false,
            'default_theme' => 'dark',
            'language' => 'en',
            'proxy_extra_domains' => ['https://tiles.example.org/'],
            'cache_ttl' => 365,
        ], Settings::clean([
            'load_frontend' => '0',
            'default_style' => '',
            'default_theme' => 'dark',
            'language' => 'en',
            'proxy_extra_domains' => ['https://tiles.example.org', 'nonsense'],
            'cache_ttl' => '9999',
            'unknown' => 'x',
        ]));
        self::assertSame([], Settings::clean(['default_style' => '../etc', 'language' => 'deu', 'cache_ttl' => 'x']));
        self::assertSame(['cache_ttl' => 1], Settings::clean(['cache_ttl' => -5]));
    }

    public function testLocalMapStylesAndSizeLimit(): void
    {
        self::assertSame(['default_style' => 'local:duisburg', 'offline_max_mb' => 10], Settings::clean(['default_style' => 'local:duisburg', 'offline_max_mb' => '3']));
        self::assertSame(['default_style' => 'local:nrw:dark'], Settings::clean(['default_style' => 'local:nrw:dark']));
        self::assertSame([], Settings::clean(['default_style' => 'local:../x', 'default_theme' => 'local:x']));
        self::assertSame(2048, Settings::value('offline_max_mb', [], []));
    }

    public function testScrollProtection(): void
    {
        self::assertTrue(Settings::value('scroll_protection', [], []));
        self::assertSame(['scroll_protection' => false], Settings::clean(['scroll_protection' => '0']));
        self::assertSame(['scroll_protection' => true], Settings::clean(['scroll_protection' => 'on']));
        self::assertFalse(Settings::value('scroll_protection', ['scroll_protection' => false], ['scroll_protection' => true]));
    }

    public function testPrecedence(): void
    {
        $fixed = ['default_style' => 'positron'];
        $stored = ['default_style' => 'dark', 'cache_ttl' => 7];
        self::assertSame('positron', Settings::value('default_style', $fixed, $stored));
        self::assertSame(7, Settings::value('cache_ttl', $fixed, $stored));
        self::assertTrue(Settings::value('load_frontend', $fixed, $stored));
        self::assertNull(Settings::value('nope', $fixed, $stored));
    }
}
