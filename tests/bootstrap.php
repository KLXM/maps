<?php

/*
 * The tests run without REDAXO: the addon's own autoloader is enough (classes under test do not touch the core).
 * Inside a REDAXO project the project autoloader is used when available.
 */

$projectAutoload = dirname(__DIR__) . '/vendor/autoload.php';
if (is_file($projectAutoload)) {
    require $projectAutoload;
}
require __DIR__ . '/autoload.php';
