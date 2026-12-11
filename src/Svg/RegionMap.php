<?php

declare(strict_types=1);

namespace Klxm\Maps\Svg;

use function abs;
use function count;
use function implode;
use function is_array;
use function is_numeric;
use function is_string;
use function max;
use function min;
use function preg_match;
use function trim;

/**
 * Region group (RegionGroupManager) as accessible SVG, rendered on the server – no JavaScript, no tiles, no third
 * parties; usable inline (strict CSP: no style attributes, no script), as file, in PDFs (dompdf) and e-mails.
 *
 * Each region is a link with its name (or a group when it has no link; places with their own link become links of
 * their own), labels sit at the pole of inaccessibility (region: dark pill with light text – readable on light and
 * dark pages; places: dark text with a light halo, only where they fit). Colours come from the region group (fill and
 * opacity like the interactive map); without background the SVG is transparent and works on light and dark pages.
 * Classes (vm-svg-region, vm-svg-area, vm-svg-outline, vm-svg-label …) allow restyling from the page CSS.
 *
 * Adapted from KLXM Studio Gebietskarten (Render, Labels; MIT, same author).
 */
final class RegionMap
{
    /** Pill of the region names (as in the interactive map: label_bg / label_color) */
    private const string PILL_BG = '#111827';
    private const string PILL_TEXT = '#ffffff';

    /**
     * Render a region group from its GeoJSON (RegionGroupManager: level city / region / label features).
     *
     * Options: width (800), height (null: from the shape, at most 1.4 × width), padding (16), title, labels (true),
     * place_labels (true), links (true), background (colour or null), attribution (text), print (generic font),
     * id (prefix of the ids), font.
     *
     * @param array<string, mixed> $geojson FeatureCollection
     * @param array<string, mixed> $options
     */
    public static function render(array $geojson, array $options = []): string
    {
        $width = max(64, min(4000, (int) ($options['width'] ?? 800)));
        $pad = max(0.0, (float) ($options['padding'] ?? 16));
        $id = is_string($options['id'] ?? null) && '' !== $options['id'] ? $options['id'] : 'vm-regions';
        $links = false !== ($options['links'] ?? true);
        $font = true === ($options['print'] ?? false) ? 'sans-serif' : (is_string($options['font'] ?? null) ? $options['font'] : StreetMap::FONT);

        // regions in their order, places per region, outlines per region
        $regions = [];
        foreach (is_array($geojson['features'] ?? null) ? $geojson['features'] : [] as $f) {
            if (!is_array($f) || !is_array($f['properties'] ?? null) || !is_array($f['geometry'] ?? null)) {
                continue;
            }
            $p = $f['properties'];
            $key = (string) ($p['region_key'] ?? '');
            $level = (string) ($p['level'] ?? '');
            $regions[$key] ??= ['name' => (string) ($p['region_name'] ?? $key), 'url' => '', 'fill' => '', 'places' => [], 'label' => '', 'place_labels' => []];
            if ('city' === $level) {
                $regions[$key]['places'][] = [
                    'name' => (string) ($p['name'] ?? ''),
                    'url' => self::url((string) ($p['url'] ?? '')),
                    'fill' => (string) ($p['fill'] ?? '#888888'),
                    'opacity' => is_numeric($p['fill_opacity'] ?? null) ? (float) $p['fill_opacity'] : 0.42,
                    'polygons' => self::polygons($f['geometry']),
                ];
            } elseif ('region' === $level) {
                $regions[$key]['url'] = self::url((string) ($p['url'] ?? ''));
                $regions[$key]['fill'] = (string) ($p['fill'] ?? '');
            } elseif ('label' === $level && 'region' === ($p['label_kind'] ?? '')) {
                $regions[$key]['label'] = trim((string) ($p['label'] ?? ''));
            } elseif ('label' === $level && 'city' === ($p['label_kind'] ?? '')) {
                $regions[$key]['place_labels'][] = trim((string) ($p['label'] ?? ''));
            }
        }

        // projection: Web Mercator (like the interactive map), fitted into the frame
        $box = [INF, INF, -INF, -INF];
        foreach ($regions as $r) {
            foreach ($r['places'] as $place) {
                foreach ($place['polygons'] as $poly) {
                    foreach ($poly[0] ?? [] as [$x, $y]) {
                        $box = [min($box[0], $x), min($box[1], $y), max($box[2], $x), max($box[3], $y)];
                    }
                }
            }
        }
        if (INF === $box[0]) {
            $height = (int) round($width * 0.5);

            return self::open($width, $height, $id, (string) ($options['title'] ?? ''), $font) . '</svg>';
        }
        $bw = max(1e-9, $box[2] - $box[0]);
        $bh = max(1e-9, $box[3] - $box[1]);
        $height = isset($options['height']) && is_numeric($options['height'])
            ? max(64, min(4000, (int) $options['height']))
            : (int) ceil(min($width * 1.4, $bh * ($width - 2 * $pad) / $bw + 2 * $pad));
        $s = min(($width - 2 * $pad) / $bw, ($height - 2 * $pad) / $bh);
        $ox = ($width - $bw * $s) / 2;
        $oy = ($height - $bh * $s) / 2;
        $proj = static fn (array $ring): array => array_map(static fn (array $p): array => [($p[0] - $box[0]) * $s + $ox, ($p[1] - $box[1]) * $s + $oy], $ring);

        $svg = self::open($width, $height, $id, (string) ($options['title'] ?? ''), $font);
        $background = is_string($options['background'] ?? null) ? $options['background'] : null;
        if (null !== $background) {
            $svg .= '<rect class="vm-svg-bg" width="' . $width . '" height="' . $height . '" fill="' . self::e($background) . '"/>';
        }

        $boxes = new Boxes($width, $height - 14);
        $pills = [];
        $placeTexts = [];
        foreach ($regions as $key => $r) {
            if ([] === $r['places']) {
                continue;
            }
            $outline = [];
            $largest = [];
            $largestArea = 0.0;
            $areas = [];
            $ownLinks = $links && [] !== array_filter($r['places'], static fn (array $p): bool => '' !== $p['url']);
            foreach ($r['places'] as $place) {
                $rings = [];
                $placeLargest = [];
                $placeArea = 0.0;
                foreach ($place['polygons'] as $poly) {
                    $projected = [];
                    foreach ($poly as $ring) {
                        $ring = Geometry::simplify($proj($ring), 0.5);
                        if (count($ring) >= 4 && abs(Geometry::area($ring)) >= 0.3) {
                            $projected[] = $ring;
                        }
                    }
                    if ([] === $projected) {
                        continue;
                    }
                    array_push($rings, ...$projected);
                    $area = abs(Geometry::area($projected[0]));
                    if ($area > $largestArea) {
                        $largestArea = $area;
                        $largest = $projected;
                    }
                    if ($area > $placeArea) {
                        $placeArea = $area;
                        $placeLargest = $projected;
                    }
                }
                if ([] === $rings) {
                    continue;
                }
                array_push($outline, ...$rings);
                $d = Geometry::path($rings, true);
                $path = '<path class="vm-svg-area" d="' . $d . '" fill="' . self::e(self::color($place['fill'])) . '" fill-opacity="' . Geometry::num($place['opacity'], 2) . '"'
                    . ' fill-rule="evenodd" stroke="' . self::e(self::color($place['fill'])) . '" stroke-opacity="0.75" stroke-width="0.75" stroke-linejoin="round"/>';
                $url = $place['url'] ?: $r['url'];
                if ($ownLinks && '' !== $url) {
                    $name = '' !== $place['name'] ? $place['name'] . ' (' . $r['name'] . ')' : $r['name'];
                    $areas[] = '<a class="vm-svg-place" href="' . self::e($url) . '" aria-label="' . self::e($name) . '"><title>' . self::e($name) . '</title>' . $path . '</a>';
                } else {
                    $areas[] = '' !== $place['name'] ? '<g class="vm-svg-place"><title>' . self::e($place['name']) . '</title>' . $path . '</g>' : $path;
                }
                if ([] !== $placeLargest) {
                    $placeTexts[] = [$placeLargest, $place['name']];
                }
            }
            if ([] === $outline) {
                continue;
            }
            $stroke = self::color('' !== $r['fill'] ? $r['fill'] : $r['places'][0]['fill']);
            $inner = implode('', $areas) . '<path class="vm-svg-outline" d="' . Geometry::path($outline, true) . '" fill="none" stroke="' . self::e($stroke) . '" stroke-width="1.6" stroke-linejoin="round"/>';
            if ($links && !$ownLinks && '' !== $r['url']) {
                $svg .= '<a class="vm-svg-region" href="' . self::e($r['url']) . '" aria-label="' . self::e($r['name']) . '" data-region="' . self::e((string) $key) . '"><title>' . self::e($r['name']) . '</title>' . $inner . '</a>';
            } else {
                $svg .= '<g class="vm-svg-region" data-region="' . self::e((string) $key) . '"><title>' . self::e($r['name']) . '</title>' . $inner . '</g>';
            }
            if (false !== ($options['labels'] ?? true) && '' !== $r['label'] && [] !== $largest) {
                $pills[] = [$largest, $r['label'], $largestArea];
            }
        }

        // region names: largest regions first, as pills; then place names where they fit into their area
        usort($pills, static fn (array $a, array $b): int => $b[2] <=> $a[2]);
        $labels = '';
        $fs = 13.0;
        foreach ($pills as [$rings, $text]) {
            [$x, $y] = Geometry::pole($rings);
            $w = Boxes::textWidth($text, $fs, true) + 16;
            $h = $fs + 9;
            $b = [$x - $w / 2, $y - $h / 2, $x + $w / 2, $y + $h / 2];
            if (!$boxes->fits($b)) {
                continue;
            }
            $boxes->add($b);
            $labels .= '<g class="vm-svg-pill"><rect x="' . Geometry::num($b[0]) . '" y="' . Geometry::num($b[1]) . '" width="' . Geometry::num($w) . '" height="' . Geometry::num($h) . '" rx="' . Geometry::num($h / 2) . '" fill="' . self::PILL_BG . '"/>'
                . '<text x="' . Geometry::num($x) . '" y="' . Geometry::num($y + $fs * 0.35) . '" font-size="' . Geometry::num($fs) . '" font-weight="bold" text-anchor="middle" fill="' . self::PILL_TEXT . '">' . self::e($text) . '</text></g>';
        }
        $places = '';
        if (false !== ($options['labels'] ?? true) && false !== ($options['place_labels'] ?? true)) {
            $pfs = 11.0;
            foreach ($placeTexts as [$rings, $text]) {
                if ('' === $text) {
                    continue;
                }
                [$x, $y, $dist] = Geometry::pole($rings);
                $w = Boxes::textWidth($text, $pfs);
                $b = [$x - $w / 2 - 2, $y - $pfs * 0.6, $x + $w / 2 + 2, $y + $pfs * 0.6];
                $segs = Geometry::segments($rings);
                if ($dist < $pfs * 0.6 || !$boxes->fits($b) || Geometry::distance($b[0], $b[1], $segs) <= 0 || Geometry::distance($b[2], $b[1], $segs) <= 0
                    || Geometry::distance($b[0], $b[3], $segs) <= 0 || Geometry::distance($b[2], $b[3], $segs) <= 0) {
                    continue;
                }
                $boxes->add($b);
                $places .= '<text x="' . Geometry::num($x) . '" y="' . Geometry::num($y + $pfs * 0.35) . '">' . self::e($text) . '</text>';
            }
        }
        if ('' !== $places) {
            $labels = '<g class="vm-svg-halo" font-size="11" text-anchor="middle" fill="#ffffff" stroke="#ffffff" stroke-width="3" stroke-linejoin="round">' . $places . '</g>'
                . '<g class="vm-svg-label" font-size="11" text-anchor="middle" fill="' . self::PILL_BG . '">' . $places . '</g>' . $labels;
        }
        if ('' !== $labels) {
            $svg .= '<g class="vm-svg-labels" aria-hidden="true">' . $labels . '</g>';
        }

        $attribution = trim((string) ($options['attribution'] ?? ''));
        if ('' !== $attribution) {
            $ink = is_string($options['ink'] ?? null) ? $options['ink'] : '#555555';
            $svg .= '<text class="vm-svg-attribution" x="' . ($width - 4) . '" y="' . ($height - 4) . '" font-size="9.5" text-anchor="end" fill="' . self::e($ink) . '">' . self::e($attribution) . '</text>';
        }

        return $svg . '</svg>';
    }

    /**
     * Polygons of a GeoJSON geometry in world pixels at zoom 0 (outer ring first).
     *
     * @param array<string, mixed> $geometry
     * @return list<list<list<array{0: float, 1: float}>>>
     */
    public static function polygons(array $geometry): array
    {
        $polys = match ($geometry['type'] ?? '') {
            'Polygon' => [$geometry['coordinates'] ?? []],
            'MultiPolygon' => $geometry['coordinates'] ?? [],
            default => [],
        };
        $out = [];
        foreach (is_array($polys) ? $polys : [] as $poly) {
            $rings = [];
            foreach (is_array($poly) ? $poly : [] as $ring) {
                $pts = [];
                foreach (is_array($ring) ? $ring : [] as $c) {
                    if (is_array($c) && is_numeric($c[0] ?? null) && is_numeric($c[1] ?? null)) {
                        $pts[] = Geometry::project((float) $c[1], (float) $c[0], 0);
                    }
                }
                if (count($pts) >= 4) {
                    $rings[] = $pts;
                }
            }
            if ([] !== $rings) {
                $out[] = $rings;
            }
        }

        return $out;
    }

    private static function open(int $width, int $height, string $id, string $title, string $font): string
    {
        $title = trim($title);

        return '<svg xmlns="http://www.w3.org/2000/svg" width="' . $width . '" height="' . $height . '" viewBox="0 0 ' . $width . ' ' . $height . '"'
            . ' class="vm-svg vm-svg--regions" role="group"' . ('' !== $title ? ' aria-labelledby="' . self::e($id) . '-t"' : '') . ' font-family="' . self::e($font) . '">'
            . ('' !== $title ? '<title id="' . self::e($id) . '-t">' . self::e($title) . '</title>' : '');
    }

    /** Links: http(s) and site-relative addresses only (like RegionGroupManager) */
    private static function url(string $url): string
    {
        $url = trim($url);

        return 1 === preg_match('#^(https?://|/)#i', $url) ? $url : '';
    }

    /** Colours as stored (hex, rgb(a), hsl(a)); anything else becomes grey */
    private static function color(string $color): string
    {
        $color = trim($color);

        return 1 === preg_match('/^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla)\(\s*[\d.,%\s\/-]+\))$/i', $color) ? $color : '#888888';
    }

    private static function e(string $s): string
    {
        return htmlspecialchars($s, ENT_XML1 | ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
}
