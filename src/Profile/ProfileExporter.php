<?php

namespace Klxm\Maps\Profile;

use function array_is_list;
use function is_array;
use function is_bool;
use function is_float;
use function is_int;
use function is_string;
use function preg_match;
use function str_contains;
use function strpbrk;
use function ucwords;

/**
 * A profile as a ready PHP class (#[AsMapsProfile] + MapsProfile) to commit to the project. Pure – usable without
 * REDAXO (tests). Attributes with a 1:1 method of the builder are written as method calls, all others with attr(),
 * so the class gives exactly the same attributes again.
 */
final class ProfileExporter
{
    /** Attribute (string value) → method of the builder */
    private const array STRING_METHODS = [
        'map-style' => 'style',
        'theme' => 'theme',
        'height' => 'height',
        'language' => 'language',
        'aria-label' => 'label',
    ];

    /** Attribute (true) → method of the builder without arguments */
    private const array FLAG_METHODS = [
        'cluster' => 'cluster',
        'marker-list' => 'markerList',
        'marker-filter' => 'markerFilter',
        'marker-search' => 'markerSearch',
        'marker-near' => 'markerNear',
        'locate' => 'locate',
        'fullscreen' => 'fullscreen',
        '3d' => 'buildings3d',
        'show-satellite' => 'satellite',
    ];

    /** Class name from the profile name: "stores" → StoresMap, "maps.contact" → ContactMap */
    public static function className(string $name): string
    {
        $short = str_contains($name, '.') ? substr($name, (int) strrpos($name, '.') + 1) : $name;
        $class = str_replace(' ', '', ucwords((string) preg_replace('/[^a-z0-9]+/i', ' ', $short)));
        if ('' === $class || 1 === preg_match('/^\d/', $class)) {
            $class = 'Profile' . $class;
        }

        return $class . 'Map';
    }

    public static function isValidNamespace(string $namespace): bool
    {
        return 1 === preg_match('/^[A-Za-z_][A-Za-z0-9_]*(\\\\[A-Za-z_][A-Za-z0-9_]*)*$/', $namespace);
    }

    public static function isValidClassName(string $class): bool
    {
        return 1 === preg_match('/^[A-Za-z_][A-Za-z0-9_]*$/', $class);
    }

    public static function toPhp(Profile $profile, string $namespace = 'Project\\Maps', ?string $className = null): string
    {
        $className = null !== $className && self::isValidClassName($className) ? $className : self::className($profile->name);
        $namespace = self::isValidNamespace($namespace) ? $namespace : 'Project\\Maps';

        $args = [self::value($profile->name)];
        if ('' !== $profile->label) {
            $args[] = 'label: ' . self::value($profile->label);
        }
        if ('' !== $profile->description) {
            $args[] = 'description: ' . self::value($profile->description);
        }

        $calls = [];
        foreach ($profile->attributes as $name => $value) {
            $calls[] = match (true) {
                is_string($value) && isset(self::STRING_METHODS[$name]) => self::STRING_METHODS[$name] . '(' . self::value($value) . ')',
                true === $value && isset(self::FLAG_METHODS[$name]) => self::FLAG_METHODS[$name] . '()',
                true === $value => 'attr(' . self::value($name) . ')',
                default => 'attr(' . self::value($name) . ', ' . self::value($value, 3) . ')',
            };
        }
        if ([] !== $profile->picker) {
            $named = [];
            foreach ($profile->picker as $key => $value) {
                $named[] = $key . ': ' . self::value($value);
            }
            $calls[] = 'picker(' . implode(', ', $named) . ')';
        }
        $body = [] === $calls ? '        // no attributes yet' : "        \$p\n            ->" . implode("\n            ->", $calls) . ';';

        return "<?php\n\nnamespace {$namespace};\n\n"
            . "use Klxm\\Maps\\AsMapsProfile;\nuse Klxm\\Maps\\MapsProfile;\nuse Klxm\\Maps\\MapsProfileBuilder;\nuse Override;\n\n"
            . '#[AsMapsProfile(' . implode(', ', $args) . ")]\n"
            . "final class {$className} implements MapsProfile\n{\n"
            . "    #[Override]\n    public function configure(MapsProfileBuilder \$p): void\n    {\n"
            . $body . "\n"
            . "    }\n}\n";
    }

    /** PHP literal, short array syntax; floats keep their type (14.0) */
    public static function value(mixed $value, int $level = 0): string
    {
        if (is_string($value)) {
            // control characters only in double quotes
            if (1 === preg_match('/[\x00-\x1F\x7F]/', $value)) {
                return '"' . addcslashes($value, "\\\"\$\0..\37\177") . '"';
            }

            return "'" . str_replace(['\\', "'"], ['\\\\', "\\'"], $value) . "'";
        }
        if (is_bool($value)) {
            return $value ? 'true' : 'false';
        }
        if (null === $value) {
            return 'null';
        }
        if (is_int($value)) {
            return (string) $value;
        }
        if (is_float($value)) {
            $s = var_export($value, true);

            return false === strpbrk($s, '.eEIN') ? $s . '.0' : $s;
        }
        if (!is_array($value)) {
            return 'null';
        }
        if ([] === $value) {
            return '[]';
        }
        $list = array_is_list($value);
        if (Profile::isScalarList($value)) {
            return '[' . implode(', ', array_map(static fn (mixed $v): string => self::value($v), $value)) . ']';
        }
        $pad = str_repeat('    ', $level + 1);
        $lines = [];
        foreach ($value as $k => $v) {
            $lines[] = $pad . ($list ? '' : self::value($k) . ' => ') . self::value($v, $level + 1) . ',';
        }

        return "[\n" . implode("\n", $lines) . "\n" . str_repeat('    ', $level) . ']';
    }
}
