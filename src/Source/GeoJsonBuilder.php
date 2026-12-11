<?php

namespace Klxm\Maps\Source;

use Klxm\Maps\Geo;
use Klxm\Maps\Point;

use function htmlspecialchars;
use function is_numeric;
use function is_scalar;
use function mb_strlen;
use function mb_substr;
use function preg_replace;
use function preg_replace_callback;
use function rawurlencode;
use function strip_tags;
use function trim;

/**
 * Records of a source → GeoJSON FeatureCollection of points for <vectormap geojson="…">. Pure: media and article
 * URLs come from callbacks. Every property is plain text except "popup", which is built here from escaped parts.
 *
 * Properties: id, title, description, image, url, category, popup (see Sources::GEOJSON_MAP).
 */
final class GeoJsonBuilder
{
    /** Longest description in the popup (characters) */
    public const int DESCRIPTION_MAX = 300;

    /**
     * @param iterable<array<string, mixed>> $rows
     * @param (callable(string): string)|null $imageUrl media file → URL ('' = no image)
     * @param (callable(int): string)|null $articleUrl article id → URL ('' = no link)
     * @return array{type: 'FeatureCollection', features: list<array<string, mixed>>}
     */
    public static function build(Source $source, iterable $rows, ?callable $imageUrl = null, ?callable $articleUrl = null): array
    {
        $features = [];
        $index = 0;
        foreach ($rows as $row) {
            ++$index;
            $point = self::point($source, $row);
            if (null === $point) {
                continue;
            }
            $id = isset($row['id']) && is_scalar($row['id']) ? (string) $row['id'] : (string) $index;
            $title = self::text($row[$source->title] ?? null, 200);
            $description = self::text($row[$source->description] ?? null, self::DESCRIPTION_MAX);
            $image = '';
            if ('' !== $source->image && null !== $imageUrl) {
                $file = self::firstFile($row[$source->image] ?? null);
                $image = '' !== $file ? self::safeUrl($imageUrl($file)) : '';
            }
            $properties = array_filter([
                'id' => $source->name . ':' . $id,
                'title' => $title,
                'description' => $description,
                'image' => $image,
                'url' => self::link($source, $row, $articleUrl),
                'category' => self::text($row[$source->category] ?? null, 100),
            ], static fn (string $v): bool => '' !== $v);
            $popup = self::popup($title, $description, $image);
            if ('' !== $popup) {
                $properties['popup'] = $popup;
            }
            $features[] = [
                'type' => 'Feature',
                'id' => $properties['id'],
                'geometry' => ['type' => 'Point', 'coordinates' => [$point->lng, $point->lat]],
                'properties' => $properties,
            ];
        }

        return ['type' => 'FeatureCollection', 'features' => $features];
    }

    /** @param array<string, mixed> $row */
    public static function point(Source $source, array $row): ?Point
    {
        if ('' !== $source->location) {
            return Geo::parse($row[$source->location] ?? null);
        }
        $lat = $row[$source->lat] ?? null;
        $lng = $row[$source->lng] ?? null;
        if (!is_numeric($lat) || !is_numeric($lng) || !Point::isValid((float) $lat, (float) $lng)) {
            return null;
        }

        return new Point((float) $lat, (float) $lng);
    }

    /** Plain text: tags removed, white space collapsed, shortened with an ellipsis */
    public static function text(mixed $value, int $max): string
    {
        if (!is_scalar($value)) {
            return '';
        }
        $text = html_entity_decode(strip_tags(preg_replace('~<(br|/p|/div|/li)\b[^>]*>~i', ' $0', (string) $value) ?? ''), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = trim((string) preg_replace('/\s+/u', ' ', $text));

        return mb_strlen($text) > $max ? rtrim(mb_substr($text, 0, $max - 1)) . '…' : $text;
    }

    /** Popup HTML: image, title, description – all escaped */
    public static function popup(string $title, string $description, string $image): string
    {
        $html = '';
        if ('' !== $image) {
            $html .= '<img class="vm-popup-image" src="' . self::escape($image) . '" alt="" width="180" loading="lazy" decoding="async">';
        }
        if ('' !== $title) {
            $html .= '<strong class="vm-popup-title">' . self::escape($title) . '</strong>';
        }
        if ('' !== $description) {
            $html .= '<p>' . self::escape($description) . '</p>';
        }

        return $html;
    }

    /**
     * Link of a record: pattern with {column} placeholders (URL-encoded values), otherwise the link column as URL or
     * article id. Only http(s) URLs and paths of the own site; anything else (javascript:, //host …) is dropped.
     *
     * @param array<string, mixed> $row
     * @param (callable(int): string)|null $articleUrl
     */
    public static function link(Source $source, array $row, ?callable $articleUrl): string
    {
        if ('' !== $source->linkPattern) {
            $missing = false;
            $url = (string) preg_replace_callback('/\{([A-Za-z_][A-Za-z0-9_]*)\}/', static function (array $m) use ($row, &$missing): string {
                $value = $row[$m[1]] ?? null;
                if (!is_scalar($value) || '' === (string) $value) {
                    $missing = true;

                    return '';
                }

                return rawurlencode((string) $value);
            }, $source->linkPattern);

            return $missing ? '' : self::safeUrl($url);
        }
        if ('' === $source->link) {
            return '';
        }
        $value = $row[$source->link] ?? null;
        if ('article' === $source->linkType) {
            return null !== $articleUrl && is_numeric($value) && (int) $value > 0 ? self::safeUrl($articleUrl((int) $value)) : '';
        }

        return is_scalar($value) ? self::safeUrl(trim((string) $value)) : '';
    }

    /** http(s) URL or path of the own site, else '' */
    public static function safeUrl(string $url): string
    {
        if ('' === $url || 1 === preg_match('/[\x00-\x20"\'<>\\\\]/', $url)) {
            return '';
        }
        if (1 === preg_match('~^https?://[^/?#]+~i', $url) || (str_starts_with($url, '/') && !str_starts_with($url, '//')) || str_starts_with($url, 'index.php')) {
            return $url;
        }

        return '';
    }

    /** First file name of a media column ("a.jpg,b.jpg" → "a.jpg"); only plain file names */
    public static function firstFile(mixed $value): string
    {
        if (!is_scalar($value)) {
            return '';
        }
        $file = trim(explode(',', (string) $value)[0]);

        return 1 === preg_match('/^[A-Za-z0-9._-]{1,255}$/', $file) && !str_starts_with($file, '.') ? $file : '';
    }

    private static function escape(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML5, 'UTF-8');
    }
}
