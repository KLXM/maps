<?php

namespace Klxm\Maps\Source;

use function array_is_list;
use function array_values;
use function in_array;
use function is_array;
use function is_int;
use function is_numeric;
use function is_scalar;
use function is_string;
use function max;
use function min;
use function preg_match;
use function strlen;
use function strtolower;
use function trim;

/**
 * A place source: markers from the records of one database table (usually a YForm table) with a field mapping.
 * Pure – usable without REDAXO (tests). Only what is configured here ever leaves the server: the table and the
 * mapped columns, never anything named in a request.
 *
 *     ['label' => 'Filialen', 'table' => 'rex_store', 'location' => 'position', 'title' => 'name',
 *      'description' => 'teaser', 'image' => 'image', 'image_type' => 'rex_media_small', 'link' => 'website',
 *      'category' => 'type', 'where' => [['status', '=', 1]], 'order' => 'name', 'limit' => 1000]
 */
final readonly class Source
{
    /** Registered with #[AsMapsSource] (code) */
    public const string ORIGIN_CODE = 'code';

    /** Saved on the backend page "Datenquellen" */
    public const string ORIGIN_CONFIG = 'config';

    public const string NAME_PATTERN = '/^[a-z0-9][a-z0-9_-]{0,59}$/';

    /** Column and table names: plain SQL identifiers only */
    public const string IDENTIFIER_PATTERN = '/^[A-Za-z_][A-Za-z0-9_]{0,63}$/';

    public const array OPERATORS = ['=', '!=', '<', '<=', '>', '>='];

    /** Link column: URL (http(s) or a path of the own site) or ID of an article */
    public const array LINK_TYPES = ['url', 'article'];

    public const int LIMIT_DEFAULT = 1000;

    public const int LIMIT_MAX = 5000;

    /**
     * Tables a source may never read (credentials, sessions, configuration of the core) – also not from code.
     * Compared without the table prefix.
     */
    public const array FORBIDDEN_TABLES = ['user', 'user_passkey', 'user_session', 'user_role', 'config', 'session'];

    /**
     * @param list<array{0: string, 1: string, 2: string|int|float}> $where
     */
    public function __construct(
        public string $name,
        public string $label = '',
        public string $table = '',
        /** Column with "lat,lng" (YForm field of maps, core form field) – alternative to lat/lng */
        public string $location = '',
        public string $lat = '',
        public string $lng = '',
        public string $title = '',
        public string $description = '',
        /** Column with a media file name (first one of a comma separated list) */
        public string $image = '',
        /** Media manager type for the image ('' = original file) */
        public string $imageType = '',
        public string $link = '',
        public string $linkType = 'url',
        /** Link from a pattern with {column} placeholders, e.g. "/filialen/{id}/" (wins over link) */
        public string $linkPattern = '',
        public string $category = '',
        public array $where = [],
        public string $order = '',
        public int $limit = self::LIMIT_DEFAULT,
        public string $origin = self::ORIGIN_CONFIG,
        /** Class of a source from code */
        public ?string $class = null,
    ) {}

    public static function isValidName(string $name): bool
    {
        return 1 === preg_match(self::NAME_PATTERN, $name);
    }

    public static function isIdentifier(string $name): bool
    {
        return 1 === preg_match(self::IDENTIFIER_PATTERN, $name);
    }

    /** May a source read this table? Identifier and not one of the forbidden core tables. */
    public static function isAllowedTable(string $table, string $prefix = 'rex_'): bool
    {
        if (!self::isIdentifier($table)) {
            return false;
        }
        $bare = strtolower('' !== $prefix && str_starts_with(strtolower($table), strtolower($prefix)) ? substr($table, strlen($prefix)) : $table);

        return !in_array($bare, self::FORBIDDEN_TABLES, true);
    }

    /**
     * Source from an array (addon config, MapsSourceBuilder). Invalid values are dropped.
     *
     * @param array<mixed> $data
     */
    public static function fromArray(string $name, array $data, string $origin = self::ORIGIN_CONFIG, ?string $class = null): self
    {
        $id = static fn (string $key): string => is_string($data[$key] ?? null) && self::isIdentifier(trim($data[$key])) ? trim($data[$key]) : '';
        $text = static fn (string $key, int $max): string => is_string($data[$key] ?? null) ? mb_substr(trim($data[$key]), 0, $max) : '';

        $table = is_string($data['table'] ?? null) && self::isAllowedTable(trim($data['table'])) ? trim($data['table']) : '';
        $imageType = is_string($data['image_type'] ?? null) && 1 === preg_match('/^[a-z0-9_-]{1,64}$/i', $data['image_type']) ? $data['image_type'] : '';
        $linkType = is_string($data['link_type'] ?? null) && in_array($data['link_type'], self::LINK_TYPES, true) ? $data['link_type'] : 'url';
        $limit = isset($data['limit']) && is_numeric($data['limit']) ? max(1, min(self::LIMIT_MAX, (int) $data['limit'])) : self::LIMIT_DEFAULT;

        $order = '';
        if (is_string($data['order'] ?? null) && 1 === preg_match('/^\s*([A-Za-z_][A-Za-z0-9_]{0,63})(?:\s+(asc|desc))?\s*$/i', $data['order'], $m)) {
            $order = $m[1] . (isset($m[2]) ? ' ' . strtoupper($m[2]) : '');
        }

        return new self(
            $name,
            $text('label', 120),
            $table,
            $id('location'),
            $id('lat'),
            $id('lng'),
            $id('title'),
            $id('description'),
            $id('image'),
            $imageType,
            $id('link'),
            $linkType,
            self::cleanPattern($data['link_pattern'] ?? null),
            $id('category'),
            self::cleanWhere($data['where'] ?? []),
            $order,
            $limit,
            $origin,
            $class,
        );
    }

    /**
     * Conditions: list of [column, operator, value]; a value only (scalar) means "=".
     *
     * @return list<array{0: string, 1: string, 2: string|int|float}>
     */
    public static function cleanWhere(mixed $where): array
    {
        if (!is_array($where)) {
            return [];
        }
        $clean = [];
        foreach ($where as $key => $condition) {
            // ['status' => 1] shorthand
            if (is_string($key) && is_scalar($condition)) {
                $condition = [$key, '=', $condition];
            }
            if (!is_array($condition) || !array_is_list($condition)) {
                continue;
            }
            if (2 === count($condition)) {
                $condition = [$condition[0], '=', $condition[1]];
            }
            if (3 !== count($condition)) {
                continue;
            }
            [$column, $operator, $value] = $condition;
            if (!is_string($column) || !self::isIdentifier($column) || !is_string($operator) || !in_array($operator, self::OPERATORS, true)) {
                continue;
            }
            if (is_bool($value)) {
                $value = (int) $value;
            }
            if (!is_string($value) && !is_int($value) && !is_float($value)) {
                continue;
            }
            $clean[] = [$column, $operator, $value];
        }

        return $clean;
    }

    /** Link pattern: a path of the own site or an https URL with {column} placeholders; anything else is dropped */
    public static function cleanPattern(mixed $pattern): string
    {
        if (!is_string($pattern)) {
            return '';
        }
        $pattern = trim($pattern);
        if ('' === $pattern || strlen($pattern) > 300 || 1 === preg_match('/[\s"\'<>\\\\]/', $pattern)) {
            return '';
        }
        if (!str_starts_with($pattern, '/') && 1 !== preg_match('~^https?://~i', $pattern) || str_starts_with($pattern, '//')) {
            return '';
        }
        // placeholders must name columns
        preg_match_all('/\{([^}]*)\}/', $pattern, $m);
        foreach ($m[1] as $column) {
            if (!self::isIdentifier($column)) {
                return '';
            }
        }

        return $pattern;
    }

    /** @return array<string, mixed> stored form (addon config) */
    public function toArray(): array
    {
        return array_filter([
            'label' => $this->label,
            'table' => $this->table,
            'location' => $this->location,
            'lat' => $this->lat,
            'lng' => $this->lng,
            'title' => $this->title,
            'description' => $this->description,
            'image' => $this->image,
            'image_type' => $this->imageType,
            'link' => $this->link,
            'link_type' => 'url' === $this->linkType ? '' : $this->linkType,
            'link_pattern' => $this->linkPattern,
            'category' => $this->category,
            'where' => $this->where,
            'order' => $this->order,
            'limit' => self::LIMIT_DEFAULT === $this->limit ? 0 : $this->limit,
        ], static fn (mixed $v): bool => '' !== $v && [] !== $v && 0 !== $v);
    }

    public function displayLabel(): string
    {
        return '' !== $this->label ? $this->label : $this->name;
    }

    /** Does the source know where its places are (location column or lat + lng)? */
    public function hasPosition(): bool
    {
        return '' !== $this->location || ('' !== $this->lat && '' !== $this->lng);
    }

    /**
     * Every column the source reads (mapping, conditions, order, placeholders of the link pattern).
     *
     * @return list<string>
     */
    public function columns(): array
    {
        $columns = [$this->location, $this->lat, $this->lng, $this->title, $this->description, $this->image, $this->link, $this->category];
        foreach ($this->where as [$column]) {
            $columns[] = $column;
        }
        if ('' !== $this->order) {
            $columns[] = explode(' ', $this->order)[0];
        }
        if ('' !== $this->linkPattern) {
            preg_match_all('/\{([A-Za-z_][A-Za-z0-9_]*)\}/', $this->linkPattern, $m);
            array_push($columns, ...$m[1]);
        }

        return array_values(array_unique(array_filter($columns, static fn (string $c): bool => '' !== $c)));
    }

    /**
     * Problems of the source against the real columns of its table (empty = usable).
     *
     * @param list<string> $tableColumns
     * @return list<string> error codes: no_table, no_position, missing:<column>
     */
    public function problems(array $tableColumns): array
    {
        if ('' === $this->table) {
            return ['no_table'];
        }
        $problems = $this->hasPosition() ? [] : ['no_position'];
        foreach ($this->columns() as $column) {
            if (!in_array($column, $tableColumns, true)) {
                $problems[] = 'missing:' . $column;
            }
        }

        return $problems;
    }
}
