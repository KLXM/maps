<?php

/**
 * Autoloader of the addon classes for tests without REDAXO and without the composer autoloader of a REDAXO
 * installation (only for classes that are pure or whose REDAXO dependencies are not touched by the tests).
 */
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'Klxm\\Maps\\')) {
        $file = dirname(__DIR__) . '/src/' . str_replace('\\', '/', substr($class, 10)) . '.php';
        if (is_file($file)) {
            require_once $file;
        }
    }
    // prepended: the sources of this checkout win over an installed copy of the addon in the project autoloader
}, true, true);
