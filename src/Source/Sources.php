<?php

namespace Klxm\Maps\Source;

use InvalidArgumentException;
use Klxm\Maps\AsMapsSource;
use Klxm\Maps\Maps;
use Klxm\Maps\MapsAddon;
use Klxm\Maps\MapsSource;
use Klxm\Maps\MapsSourceBuilder;
use Redaxo\Core\ClassDiscovery;
use Redaxo\Core\Content\Article;
use Redaxo\Core\Database\Sql;
use Redaxo\Core\Filesystem\Url;
use Redaxo\Core\MediaManager\MediaManager;
use Throwable;
use Yakamara\YForm\Table\Tables;

use function array_is_list;
use function is_array;
use function is_string;
use function json_decode;
use function preg_replace_callback;
use function str_contains;
use function strtolower;

/**
 * All place sources: from code (#[AsMapsSource]) > saved on the backend page "Datenquellen" (addon config).
 *
 *     <vectormap source="stores">                     expanded on the server to geojson + geojson-map
 *     Maps::map()->source('stores')->cluster()
 *     Sources::geoJson('stores')                      the FeatureCollection itself
 */
final class Sources
{
    public const string CONFIG_KEY = 'sources';

    /** Property mapping of the GeoJSON points (geojson-map of the component); popup is HTML escaped on the server */
    public const array GEOJSON_MAP = ['title' => 'title', 'popup' => '{{popup}}', 'url' => 'url', 'category' => 'category', 'id' => 'id'];

    /** @var array<string, Source>|null */
    private static ?array $code = null;

    /** @return array<string, Source> */
    public static function all(): array
    {
        return self::fromCode() + self::fromConfig();
    }

    public static function get(string $name): ?Source
    {
        return self::all()[$name] ?? null;
    }

    /** @return array<string, Source> */
    public static function fromCode(): array
    {
        if (null !== self::$code) {
            return self::$code;
        }
        $sources = [];
        foreach (ClassDiscovery::getInstance()->discoverByAttribute(AsMapsSource::class, MapsSource::class) as $class => $attribute) {
            if (!$attribute instanceof AsMapsSource || !Source::isValidName($attribute->name) || isset($sources[$attribute->name])) {
                continue;
            }
            $instance = new $class();
            if (!$instance instanceof MapsSource) {
                continue;
            }
            $builder = new MapsSourceBuilder();
            $instance->configure($builder);
            $sources[$attribute->name] = $builder->toSource($attribute->name, $attribute->label, $class);
        }
        ksort($sources);

        return self::$code = $sources;
    }

    /** @return array<string, Source> */
    public static function fromConfig(): array
    {
        $stored = MapsAddon::instance()->getConfig(self::CONFIG_KEY, []);
        $sources = [];
        foreach (is_array($stored) ? $stored : [] as $name => $data) {
            if (is_string($name) && Source::isValidName($name) && is_array($data)) {
                $sources[$name] = Source::fromArray($name, $data);
            }
        }
        ksort($sources);

        return $sources;
    }

    public static function save(Source $source, ?string $previous = null): void
    {
        if (!Source::isValidName($source->name)) {
            throw new InvalidArgumentException('Invalid source name "' . $source->name . '".');
        }
        $addon = MapsAddon::instance();
        $stored = $addon->getConfig(self::CONFIG_KEY, []);
        $stored = is_array($stored) ? $stored : [];
        if (null !== $previous && $previous !== $source->name) {
            unset($stored[$previous]);
        }
        $stored[$source->name] = $source->toArray();
        ksort($stored);
        $addon->setConfig(self::CONFIG_KEY, $stored);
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

        return true;
    }

    /**
     * Sources as choices: name → label.
     *
     * @return array<string, string>
     */
    public static function choices(): array
    {
        $choices = [];
        foreach (self::all() as $name => $source) {
            $choices[$name] = $source->displayLabel();
        }

        return $choices;
    }

    /**
     * Tables the backend offers for new sources: the YForm tables (other tables only from code).
     *
     * @return array<string, string> table → label
     */
    public static function backendTables(): array
    {
        if (!class_exists(Tables::class)) {
            return [];
        }
        $tables = [];
        try {
            foreach (Tables::all() as $name => $table) {
                if (Source::isAllowedTable($name)) {
                    $tables[$name] = $table->label() . ' (' . $name . ')';
                }
            }
        } catch (Throwable) {
            return [];
        }

        return $tables;
    }

    /**
     * Real columns of a table ([] if it does not exist).
     *
     * @return list<string>
     */
    public static function tableColumns(string $table): array
    {
        if (!Source::isAllowedTable($table)) {
            return [];
        }
        try {
            return array_column(Sql::showColumns($table), 'name');
        } catch (Throwable) {
            return [];
        }
    }

    /**
     * Problems of a source against its table (empty = usable), see Source::problems().
     *
     * @return list<string>
     */
    public static function problems(Source $source): array
    {
        return $source->problems(self::tableColumns($source->table));
    }

    /**
     * The places of a source as GeoJSON FeatureCollection.
     *
     * @return array{type: 'FeatureCollection', features: list<array<string, mixed>>}
     */
    public static function geoJson(Source|string $source): array
    {
        $source = $source instanceof Source ? $source : self::get($source);
        if (null === $source) {
            throw new InvalidArgumentException('Unknown map source.');
        }
        $sql = Sql::factory();
        [$query, $params] = SourceQuery::build($source, self::tableColumns($source->table), $sql->escapeIdentifier(...));
        $rows = $sql->getArray($query, $params);

        $imageUrl = static fn (string $file): string => self::rootPath('' !== $source->imageType ? MediaManager::getUrl($source->imageType, $file) : Url::media($file));
        $articleUrl = static function (int $id): string {
            $article = Article::get($id);

            return null !== $article && $article->isOnline() ? self::rootPath($article->getUrl()) : '';
        };

        return GeoJsonBuilder::build($source, $rows, $imageUrl, $articleUrl);
    }

    /**
     * URLs of the core are relative in the backend and the console ("../media/…", "./index.php?…"): the GeoJSON is
     * read by pages anywhere on the site, so relative URLs become path-absolute. Pure.
     */
    public static function rootPath(string $url, ?string $base = null): string
    {
        if ('' === $url || str_starts_with($url, '/') || 1 === preg_match('~^https?://~i', $url)) {
            return $url;
        }

        return ($base ?? Maps::basePath()) . (string) preg_replace('~^(\.\.?/)+~', '', $url);
    }

    /** Endpoint of a source (same origin: the component fetches it directly) */
    public static function url(string $name): string
    {
        return Maps::endpoint('maps_source', ['name' => $name]);
    }

    /**
     * Attribute "source" (one name or a comma separated list) → geojson + geojson-map, or more entries in
     * geojson-sources if the element has GeoJSON already or names several sources. Unknown names are dropped.
     *
     * @param array<string, scalar|array<mixed>|null> $attributes
     * @param (callable(string): ?string)|null $url name → endpoint URL, null for an unknown source
     * @return array<string, scalar|array<mixed>|null>
     */
    public static function expandAttributes(array $attributes, ?callable $url = null): array
    {
        if (!array_key_exists('source', $attributes)) {
            return $attributes;
        }
        $url ??= static fn (string $name): ?string => null !== self::get($name) ? self::url($name) : null;
        $names = is_string($attributes['source']) ? array_filter(array_map(trim(...), explode(',', $attributes['source']))) : [];
        unset($attributes['source']);

        $urls = [];
        foreach (array_unique($names) as $name) {
            $u = Source::isValidName($name) ? $url($name) : null;
            if (null !== $u) {
                $urls[] = $u;
            }
        }
        if ([] === $urls) {
            return $attributes;
        }
        $hasGeoJson = isset($attributes['geojson']) && '' !== $attributes['geojson'];
        $existing = $attributes['geojson-sources'] ?? null;
        if (1 === count($urls) && !$hasGeoJson && null === $existing) {
            $attributes['geojson'] = $urls[0];
            $attributes['geojson-map'] ??= self::GEOJSON_MAP;

            return $attributes;
        }
        $list = is_string($existing) ? json_decode($existing, true) : $existing;
        $list = is_array($list) && array_is_list($list) ? $list : [];
        foreach ($urls as $u) {
            $list[] = ['url' => $u, 'map' => self::GEOJSON_MAP];
        }
        $attributes['geojson-sources'] = $list;

        return $attributes;
    }

    /**
     * <vectormap source="…"> in HTML (frontend output filter, after the profiles): the attribute is replaced by the
     * GeoJSON attributes of the sources; attributes of the element win.
     *
     * @param (callable(string): ?string)|null $url see expandAttributes()
     */
    public static function expandHtml(string $html, ?callable $url = null): string
    {
        return (string) preg_replace_callback(
            '~<(vectormap|vector-map)((?:\s+[^\s"\'<>/=]+(?:\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s"\'=<>`]+))?)*)\s*>~i',
            static function (array $m) use ($url): string {
                if (!str_contains(strtolower($m[2]), 'source')) {
                    return $m[0];
                }
                $own = \Klxm\Maps\Profile\Profiles::parseAttributes($m[2]);
                if (!isset($own['source'])) {
                    return $m[0];
                }
                $expanded = self::expandAttributes(['source' => $own['source']] + array_intersect_key($own, ['geojson' => 1, 'geojson-sources' => 1, 'geojson-map' => 1]), $url);
                // drop source (and geojson-sources, which is written again with the new entries)
                $tag = (string) preg_replace_callback(
                    '~\s*([^\s"\'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s"\'=<>`]+)))?~',
                    static fn (array $a): string => in_array(strtolower($a[1]), ['source', 'geojson-sources'], true) ? '' : $a[0],
                    $m[2],
                );
                $extra = '';
                foreach ($expanded as $key => $value) {
                    if (null === $value || ('geojson-sources' !== $key && isset($own[$key]))) {
                        continue;
                    }
                    $extra .= ' ' . $key . '="' . Maps::escape(Maps::attributeValue($value)) . '"';
                }

                return '<' . $m[1] . rtrim($tag) . $extra . '>';
            },
            $html,
        );
    }

    public static function reset(): void
    {
        self::$code = null;
    }
}
