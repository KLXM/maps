<?php

namespace Klxm\Maps;

use Klxm\Maps\Source\Source;

/**
 * Builder handed to MapsSource::configure(). Every method takes column names of the table; invalid names are
 * dropped when the source is built (Source::fromArray()).
 *
 *     $s->table('rex_store')
 *       ->location('position')               // column "lat,lng" (YForm field of maps), or ->latLng('lat', 'lng')
 *       ->title('name')->description('teaser')
 *       ->image('image', 'rex_media_small')  // media file, optional media manager type
 *       ->link('website')                    // URL column; ->linkArticle('article_id'); ->linkPattern('/filialen/{id}/')
 *       ->category('type')                   // key of the categories rules of the map (colours, icons, legend)
 *       ->where('status', 1)->where('stock', '>', 0)
 *       ->orderBy('name')->limit(2000);
 */
final class MapsSourceBuilder
{
    /** @var array<string, mixed> */
    private array $data = ['where' => []];

    public function table(string $table): self
    {
        return $this->set('table', $table);
    }

    /** Column with "lat,lng" */
    public function location(string $column): self
    {
        return $this->set('location', $column);
    }

    /** Two number columns instead of a location column */
    public function latLng(string $lat, string $lng): self
    {
        return $this->set('lat', $lat)->set('lng', $lng);
    }

    public function title(string $column): self
    {
        return $this->set('title', $column);
    }

    /** Plain text in the popup (tags are removed, shortened to 300 characters) */
    public function description(string $column): self
    {
        return $this->set('description', $column);
    }

    /** Media column (first file of a list); $type = media manager type, '' = the original file */
    public function image(string $column, string $type = ''): self
    {
        return $this->set('image', $column)->set('image_type', $type);
    }

    /** Column with a URL (http(s) or a path of the own site) */
    public function link(string $column): self
    {
        return $this->set('link', $column)->set('link_type', 'url');
    }

    /** Column with the id of an article (link to the article) */
    public function linkArticle(string $column): self
    {
        return $this->set('link', $column)->set('link_type', 'article');
    }

    /** Link from a pattern with {column} placeholders, e.g. "/filialen/{id}/" (wins over link()) */
    public function linkPattern(string $pattern): self
    {
        return $this->set('link_pattern', $pattern);
    }

    public function category(string $column): self
    {
        return $this->set('category', $column);
    }

    /** Condition: where('status', 1) or where('stock', '>', 0); operators =, !=, <, <=, >, >= */
    public function where(string $column, string|int|float|bool $operatorOrValue, string|int|float|bool|null $value = null): self
    {
        $this->data['where'][] = null === $value ? [$column, '=', $operatorOrValue] : [$column, (string) $operatorOrValue, $value];

        return $this;
    }

    /** Only online records: column = 1 (YForm status/online field) */
    public function online(string $column = 'status', string|int $value = 1): self
    {
        return $this->where($column, $value);
    }

    public function orderBy(string $column, string $direction = 'ASC'): self
    {
        return $this->set('order', $column . ' ' . $direction);
    }

    /** Most records (1–5000, default 1000) */
    public function limit(int $limit): self
    {
        return $this->set('limit', $limit);
    }

    public function toSource(string $name, string $label = '', ?string $class = null): Source
    {
        return Source::fromArray($name, ['label' => $label] + $this->data, Source::ORIGIN_CODE, $class);
    }

    private function set(string $key, string|int $value): self
    {
        $this->data[$key] = $value;

        return $this;
    }
}
