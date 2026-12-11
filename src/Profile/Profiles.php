<?php

namespace Klxm\Maps\Profile;

use InvalidArgumentException;
use Klxm\Maps\AsMapsProfile;
use Klxm\Maps\Maps;
use Klxm\Maps\MapsAddon;
use Klxm\Maps\MapsProfile;
use Klxm\Maps\MapsProfileBuilder;
use Redaxo\Core\ClassDiscovery;
use Redaxo\Core\Translation\I18n;

use function is_array;
use function is_string;
use function preg_match_all;
use function preg_replace_callback;
use function str_contains;
use function str_starts_with;
use function strtolower;
use function uasort;

/**
 * All map profiles: from code (#[AsMapsProfile]) > saved in the backend (addon config) > built-in (maps.*).
 *
 *     Profiles::get('stores')?->attributes
 *     Maps::map()->profile('stores')
 *     <vectormap profile="stores" zoom="12">     element attributes win over the profile
 */
final class Profiles
{
    public const string CONFIG_KEY = 'profiles';

    /** One attribute of a tag with its leading white space: name, then "…", '…' or an unquoted value */
    private const string ATTRIBUTE_PATTERN = '~\s*([^\s"\'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s"\'=<>`]+)))?~';

    private const string BUILTIN_NAMESPACE = 'Klxm\\Maps\\Profile\\Builtin\\';

    /** @var array<string, Profile>|null */
    private static ?array $all = null;

    /** @var array{code: array<string, Profile>, builtin: array<string, Profile>}|null */
    private static ?array $discovered = null;

    /** @return array<string, Profile> */
    public static function all(): array
    {
        return self::$all ??= Profile::resolve(self::fromCode(), self::fromConfig(), self::builtin());
    }

    public static function get(string $name): ?Profile
    {
        return self::all()[$name] ?? null;
    }

    public static function exists(string $name): bool
    {
        return isset(self::all()[$name]);
    }

    /**
     * Profiles from classes with #[AsMapsProfile] of the project and other addons.
     *
     * @return array<string, Profile>
     */
    public static function fromCode(): array
    {
        return self::discover()['code'];
    }

    /** @return array<string, Profile> profiles shipped with the addon */
    public static function builtin(): array
    {
        return self::discover()['builtin'];
    }

    /** @return array<string, Profile> profiles saved in the backend */
    public static function fromConfig(): array
    {
        $stored = MapsAddon::instance()->getConfig(self::CONFIG_KEY, []);
        $profiles = [];
        foreach (is_array($stored) ? $stored : [] as $name => $data) {
            if (is_string($name) && Profile::isValidName($name) && is_array($data)) {
                $profiles[$name] = Profile::fromArray($name, $data);
            }
        }
        uasort($profiles, static fn (Profile $a, Profile $b): int => strnatcasecmp($a->displayLabel(), $b->displayLabel()));

        return $profiles;
    }

    /** A saved profile hidden by a profile from code with the same name */
    public static function isShadowed(string $name): bool
    {
        return isset(self::fromCode()[$name]) && isset(self::fromConfig()[$name]);
    }

    /** A built-in profile replaced by a saved one */
    public static function isCustomized(string $name): bool
    {
        return isset(self::builtin()[$name]) && isset(self::fromConfig()[$name]);
    }

    /** Save in the addon config; $previous = old name when renaming */
    public static function save(Profile $profile, ?string $previous = null): void
    {
        if (!Profile::isValidName($profile->name)) {
            throw new InvalidArgumentException('Invalid profile name "' . $profile->name . '".');
        }
        $addon = MapsAddon::instance();
        $stored = $addon->getConfig(self::CONFIG_KEY, []);
        $stored = is_array($stored) ? $stored : [];
        if (null !== $previous && $previous !== $profile->name) {
            unset($stored[$previous]);
        }
        $stored[$profile->name] = $profile->toArray();
        ksort($stored);
        $addon->setConfig(self::CONFIG_KEY, $stored);
        self::reset();
    }

    public static function delete(string $name): bool
    {
        $addon = MapsAddon::instance();
        $stored = $addon->getConfig(self::CONFIG_KEY, []);
        if (!is_array($stored) || !isset($stored[$name])) {
            return false;
        }
        unset($stored[$name]);
        $addon->setConfig(self::CONFIG_KEY, $stored);
        self::reset();

        return true;
    }

    /** Free name based on $name ("stores", "stores-2" …) */
    public static function freeName(string $name): string
    {
        $base = $name;
        for ($i = 2; self::exists($name) || isset(self::fromConfig()[$name]); ++$i) {
            $name = $base . '-' . $i;
        }

        return $name;
    }

    /**
     * Profiles as choices: name → label.
     *
     * @return array<string, string>
     */
    public static function choices(): array
    {
        $choices = [];
        foreach (self::all() as $name => $profile) {
            $choices[$name] = $profile->displayLabel();
        }

        return $choices;
    }

    /** Profile of a class with #[AsMapsProfile] */
    public static function fromClass(string $class, AsMapsProfile $attribute, string $source = Profile::SOURCE_CODE): Profile
    {
        $builder = new MapsProfileBuilder();
        $instance = new $class();
        if (!$instance instanceof MapsProfile) {
            throw new InvalidArgumentException($class . ' must implement ' . MapsProfile::class . '.');
        }
        $instance->configure($builder);

        return new Profile($attribute->name, self::text($attribute->label), self::text($attribute->description), $builder->toAttributes(), $builder->toPicker(), $source, $class, $attribute->priority);
    }

    /**
     * Attributes of Maps::tag(): the key "profile" is replaced by the attributes of the profile (the given attributes
     * win). An unknown profile is dropped silently.
     *
     * @param array<string, scalar|array<mixed>|null> $attributes
     * @return array<string, scalar|array<mixed>|null>
     */
    public static function expand(array $attributes): array
    {
        $name = $attributes['profile'] ?? null;
        unset($attributes['profile']);
        if (!is_string($name) || '' === $name) {
            return $attributes;
        }
        $profile = self::get($name);

        return null === $profile ? $attributes : $profile->apply($attributes);
    }

    /**
     * Expands <vectormap profile="…"> / <vector-map profile="…"> in HTML (frontend output filter): attributes of the
     * profile the element does not set itself are added, the element's own attributes win.
     *
     * @param (callable(string): ?Profile)|null $resolve default: self::get()
     */
    public static function expandHtml(string $html, ?callable $resolve = null): string
    {
        $resolve ??= self::get(...);

        return (string) preg_replace_callback(
            '~<(vectormap|vector-map)((?:\s+[^\s"\'<>/=]+(?:\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s"\'=<>`]+))?)*)\s*>~i',
            static function (array $m) use ($resolve): string {
                if (!str_contains(strtolower($m[2]), 'profile')) {
                    return $m[0];
                }
                $own = self::parseAttributes($m[2]);
                $name = $own['profile'] ?? '';
                $profile = '' !== $name ? $resolve($name) : null;
                if (null === $profile) {
                    return $m[0];
                }
                // drop the profile attribute, add the missing ones
                $tag = (string) preg_replace_callback(
                    self::ATTRIBUTE_PATTERN,
                    static fn (array $a): string => 'profile' === strtolower($a[1]) ? '' : $a[0],
                    $m[2],
                );
                $add = ['data-maps-profile' => $profile->name];
                foreach ($profile->attributes as $key => $value) {
                    if (!isset($own[$key])) {
                        $add[$key] = $value;
                    }
                }
                $extra = '';
                foreach ($add as $key => $value) {
                    $extra .= true === $value ? ' ' . $key : ' ' . $key . '="' . Maps::escape(Maps::attributeValue($value)) . '"';
                }

                return '<' . $m[1] . rtrim($tag) . $extra . '>';
            },
            $html,
        );
    }

    /**
     * Attribute names (lower case) → value of an HTML tag (without the tag name).
     *
     * @return array<string, string>
     */
    public static function parseAttributes(string $tag): array
    {
        $attributes = [];
        preg_match_all(self::ATTRIBUTE_PATTERN, $tag, $matches, PREG_SET_ORDER);
        foreach ($matches as $m) {
            $attributes[strtolower($m[1])] ??= html_entity_decode(($m[2] ?? '') . ($m[3] ?? '') . ($m[4] ?? ''), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        }

        return $attributes;
    }

    /** "translate:key" → text of the lang files (labels of the built-in profiles) */
    private static function text(string $text): string
    {
        return str_starts_with($text, 'translate:') ? I18n::rawMsg(substr($text, 10)) : $text;
    }

    public static function reset(): void
    {
        self::$all = null;
    }

    /** @return array{code: array<string, Profile>, builtin: array<string, Profile>} */
    private static function discover(): array
    {
        if (null !== self::$discovered) {
            return self::$discovered;
        }
        $found = ['code' => [], 'builtin' => []];
        foreach (ClassDiscovery::getInstance()->discoverByAttribute(AsMapsProfile::class, MapsProfile::class) as $class => $attribute) {
            if (!$attribute instanceof AsMapsProfile || !Profile::isValidName($attribute->name)) {
                continue;
            }
            $builtin = str_starts_with($class, self::BUILTIN_NAMESPACE);
            $profile = self::fromClass($class, $attribute, $builtin ? Profile::SOURCE_BUILTIN : Profile::SOURCE_CODE);
            $found[$builtin ? 'builtin' : 'code'][$profile->name] ??= $profile;
        }
        foreach ($found as &$list) {
            uasort($list, static fn (Profile $a, Profile $b): int => [$a->priority, strtolower($a->displayLabel())] <=> [$b->priority, strtolower($b->displayLabel())]);
        }

        return self::$discovered = $found;
    }
}
