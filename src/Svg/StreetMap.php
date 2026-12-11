<?php

declare(strict_types=1);

namespace Klxm\Maps\Svg;

use Closure;
use Klxm\Maps\Theme;

use function abs;
use function atan2;
use function count;
use function implode;
use function in_array;
use function is_array;
use function is_numeric;
use function is_string;
use function max;
use function mb_strtoupper;
use function min;
use function rad2deg;
use function round;
use function sqrt;
use function trim;
use function usort;

/**
 * Street map as SVG from vector tiles (OpenMapTiles schema, e.g. OpenFreeMap) – rendered on the server, no JavaScript,
 * usable in PDFs (dompdf), e-mails and as preview image. Pure: the tiles come from a callable, the colours from a
 * theme (Theme::derive()/resolve()), so light, dark and custom themes match the interactive map.
 *
 * Reduced print style: land, water, landcover/parks, buildings (from zoom 14), roads by class with casings, rail,
 * boundaries, place, road and water names with a halo (a copy with stroke underneath – php-svg-lib draws no text
 * strokes, so the copy simply disappears there), markers and the attribution. All features of one kind form one path
 * (relative coordinates, 0.1 px), simplified per pixel.
 */
final class StreetMap
{
    /** Layers of the OpenMapTiles schema that are drawn */
    public const array LAYERS = ['water', 'waterway', 'landcover', 'landuse', 'park', 'building', 'transportation',
        'transportation_name', 'boundary', 'place', 'water_name'];

    /** Fonts on screen; dompdf (php-svg-lib) only knows generic names, so print mode uses "sans-serif" */
    public const string FONT = "'Noto Sans', 'Helvetica Neue', Arial, sans-serif";

    /** Road widths (fill) in px per zoom: road group → [[zoom, width], …] */
    private const array ROAD_WIDTH = [
        'motorway' => [[5, 0.6], [8, 1.2], [10, 2.0], [12, 3.0], [14, 5.5], [16, 10.0], [18, 22.0]],
        'primary' => [[7, 0.5], [10, 1.2], [12, 2.4], [14, 5.0], [16, 9.0], [18, 20.0]],
        'secondary' => [[9, 0.5], [12, 1.8], [14, 4.0], [16, 8.0], [18, 18.0]],
        'minor' => [[12, 0.6], [14, 2.4], [16, 6.0], [18, 14.0]],
        'service' => [[14, 1.0], [16, 3.0], [18, 8.0]],
        'path' => [[14, 0.6], [16, 1.0], [18, 2.0]],
    ];

    /** Lowest zoom of a road group */
    private const array ROAD_MIN_ZOOM = ['motorway' => 4, 'primary' => 7, 'secondary' => 9, 'minor' => 12.5, 'service' => 14, 'path' => 14.5];

    /** Casing on each side of a road (px per zoom) */
    private const array CASING = [[11, 0.4], [14, 0.8], [16, 1.0], [18, 1.5]];

    private const array RAIL_WIDTH = [[10, 0.6], [14, 1.0], [16, 1.6], [18, 2.4]];

    private const array RIVER_WIDTH = [[9, 0.6], [12, 1.4], [14, 2.5], [16, 5.0], [18, 10.0]];

    private const array STREAM_WIDTH = [[12, 0.4], [14, 0.8], [16, 1.5], [18, 3.0]];

    /** Place classes: [lowest zoom, highest zoom, font size, bold, capitals, priority] */
    private const array PLACES = [
        'country' => [2, 6, 14, true, true, 0],
        'state' => [5, 8, 12, false, true, 3],
        'city' => [3, 24, 17, true, false, 1],
        'town' => [7, 24, 14, true, false, 2],
        'village' => [10, 24, 12.5, false, false, 4],
        'suburb' => [11.5, 17, 11, false, true, 5],
        'hamlet' => [13, 24, 11, false, false, 6],
        'quarter' => [13, 24, 10.5, false, true, 7],
        'neighbourhood' => [14.5, 24, 10, false, true, 8],
    ];

    /** Road label: lowest zoom and priority per road group */
    private const array ROAD_LABELS = ['motorway' => [13, 0], 'primary' => [13, 1], 'secondary' => [14, 2], 'minor' => [15, 3], 'service' => [17, 4]];

    /** @var array<string, array{0: string, 1: string}> classes and paints used (for the dark style) */
    private array $used = [];

    /** Print mode of the current rendering (dompdf: butt line caps, nothing beyond the frame) */
    private bool $print = false;

    /** @param Closure(int, int, int): ?string $tiles raw MVT of a tile (z, x, y), null if missing */
    public function __construct(
        private readonly Closure $tiles,
        private readonly int $maxZoom = 14,
    ) {}

    /**
     * Render the map.
     *
     * Options: markers (list of [lat, lng, title?, label?, color?, url?]), language (name:xx, e.g. "de"), labels
     * (bool, default true), title (accessible name), description, attribution (text), print (dompdf-safe: generic
     * font), dark (colours of the dark theme: adds a style with prefers-color-scheme – only for standalone files,
     * never inline under a strict CSP), id (prefix of the ids).
     *
     * @param array<string, mixed> $colors complete theme (Theme::derive())
     * @param array<string, mixed> $options
     */
    public function render(float $lat, float $lng, float $zoom, int $width, int $height, array $colors, array $options = []): string
    {
        $this->used = [];
        $zoom = max(0.0, min(20.0, $zoom));
        $paint = self::paints($colors);
        [$cx, $cy] = Geometry::project($lat, $lng, $zoom);
        $x0 = $cx - $width / 2;
        $y0 = $cy - $height / 2;
        // clip exactly at the frame: dompdf (php-svg-lib) does not clip to the viewport
        $margin = 0.0;
        $this->print = true === ($options['print'] ?? false);
        $layers = self::LAYERS;
        if ($zoom < 13.5) {
            $layers = array_values(array_diff($layers, ['building']));
        }
        if (false === ($options['labels'] ?? true)) {
            $layers = array_values(array_diff($layers, ['place', 'transportation_name', 'water_name']));
        }
        $language = is_string($options['language'] ?? null) ? $options['language'] : '';

        /** @var array<string, list<list<array{0: float, 1: float}>>> $buckets */
        $buckets = [];
        $places = [];
        $roadNames = [];
        $waterNames = [];
        $waterRings = [];
        foreach (Geometry::tiles($x0, $y0, $width, $height, $zoom, $this->maxZoom) as $tile) {
            $raw = ($this->tiles)($tile['z'], $tile['x'], $tile['y']);
            if (!is_string($raw) || '' === $raw) {
                continue;
            }
            $clip = [
                max(-$margin, $tile['left']), max(-$margin, $tile['top']),
                min($width + $margin, $tile['left'] + $tile['size']), min($height + $margin, $tile['top'] + $tile['size']),
            ];
            if ($clip[0] >= $clip[2] || $clip[1] >= $clip[3]) {
                continue;
            }
            foreach (Mvt::decode($raw, $layers) as $name => $layer) {
                $scale = $tile['size'] / $layer['extent'];
                foreach ($layer['features'] as $f) {
                    $props = $f['props'];
                    if (Mvt::POINT === $f['type']) {
                        if ('place' !== $name && 'water_name' !== $name) {
                            continue;
                        }
                        foreach ($f['geometry'] as $part) {
                            $px = $tile['left'] + $part[0][0] * $scale;
                            $py = $tile['top'] + $part[0][1] * $scale;
                            // only the tile that owns the point (tiles repeat points of their neighbours in the buffer)
                            if ($px < $tile['left'] || $py < $tile['top'] || $px >= $tile['left'] + $tile['size'] || $py >= $tile['top'] + $tile['size']
                                || $px < 0 || $py < 0 || $px > $width || $py > $height) {
                                continue;
                            }
                            $label = self::name($props, $language);
                            if ('' === $label) {
                                continue;
                            }
                            if ('place' === $name) {
                                $places[] = [$px, $py, $label, (string) ($props['class'] ?? ''), is_numeric($props['rank'] ?? null) ? (int) $props['rank'] : 99];
                            } else {
                                $waterNames[] = ['point', [$px, $py], $label, 0];
                            }
                        }
                        continue;
                    }
                    $key = self::bucket($name, $props, $f['type'], $zoom);
                    $named = null;
                    if (Mvt::LINE === $f['type']) {
                        if ('transportation_name' === $name) {
                            $group = self::roadGroup((string) ($props['class'] ?? ''));
                            $label = self::name($props, $language);
                            if (null !== $group && isset(self::ROAD_LABELS[$group]) && $zoom >= self::ROAD_LABELS[$group][0] && '' !== $label && 'tunnel' !== ($props['brunnel'] ?? '')) {
                                $named = [&$roadNames, $label, self::ROAD_LABELS[$group][1]];
                            }
                        } elseif ('waterway' === $name && $zoom >= 12 && in_array($props['class'] ?? '', ['river', 'canal'], true)) {
                            $label = self::name($props, $language);
                            if ('' !== $label) {
                                $named = [&$waterNames, $label, 1];
                            }
                        } elseif ('water_name' === $name) {
                            $label = self::name($props, $language);
                            if ('' !== $label) {
                                $named = [&$waterNames, $label, 0];
                            }
                        }
                    }
                    if (null === $key && null === $named) {
                        continue;
                    }
                    $tolerance = 0.4;
                    foreach ($f['geometry'] as $part) {
                        $pts = [];
                        foreach ($part as [$gx, $gy]) {
                            $pts[] = [$tile['left'] + $gx * $scale, $tile['top'] + $gy * $scale];
                        }
                        if (Mvt::POLYGON === $f['type']) {
                            $ring = Geometry::clipRing($pts, $clip[0], $clip[1], $clip[2], $clip[3]);
                            if ([] === $ring || abs(Geometry::area($ring)) < 1.5) {
                                continue;
                            }
                            $buckets[$key][] = Geometry::simplify($ring, $tolerance);
                            if ('water' === $key) {
                                $waterRings[] = $ring;
                            }
                            continue;
                        }
                        foreach (Geometry::clipLine($pts, $clip[0], $clip[1], $clip[2], $clip[3]) as $line) {
                            $line = Geometry::simplify($line, $tolerance);
                            if (null !== $key) {
                                $buckets[$key][] = $line;
                            }
                            if (null !== $named) {
                                $named[0][] = ['line', $line, $named[1], $named[2]];
                            }
                        }
                    }
                }
            }
        }

        $id = is_string($options['id'] ?? null) && '' !== $options['id'] ? $options['id'] : 'vm-svg';
        $print = $this->print;
        $title = trim((string) ($options['title'] ?? ''));
        $desc = trim((string) ($options['description'] ?? ''));
        $attribution = trim((string) ($options['attribution'] ?? '© OpenMapTiles © OpenStreetMap'));
        $markers = self::markers(is_array($options['markers'] ?? null) ? $options['markers'] : [], $x0, $y0, $zoom, $width, $height);
        $links = [] !== array_filter($markers, static fn (array $m): bool => '' !== $m['url']);

        $body = $this->rect(0, 0, $width, $height, 'land', $paint);
        foreach (self::order($zoom) as $style) {
            // casings and dashes draw the features of another bucket
            $key = $style['bucket'];
            if (isset($buckets[$key])) {
                $body .= $this->draw($buckets[$key], $style, $paint);
            }
        }

        // labels: markers first, then places, roads, water; each box keeps its place
        $boxes = new Boxes($width, $height - 16);
        $markerSvg = '';
        $markerLabels = [];
        foreach ($markers as $m) {
            $boxes->add([$m['x'] - 10, $m['y'] - 29, $m['x'] + 10, $m['y'] + 1]);
        }
        foreach ($markers as $m) {
            $markerSvg .= $this->marker($m, $paint);
            if ('' !== $m['label']) {
                $fs = 12.0;
                $w = Boxes::textWidth($m['label'], $fs, true);
                foreach ([[$m['x'] + 12, 'start', $m['x'] + 12, $m['x'] + 12 + $w], [$m['x'] - 12, 'end', $m['x'] - 12 - $w, $m['x'] - 12]] as [$tx, $anchor, $bx1, $bx2]) {
                    $box = [$bx1, $m['y'] - 18 - $fs * 0.6, $bx2, $m['y'] - 18 + $fs * 0.6];
                    if ($boxes->fits($box)) {
                        $boxes->add($box);
                        $markerLabels[] = ['x' => $tx, 'y' => $m['y'] - 18 + $fs * 0.35, 'text' => $m['label'], 'fs' => $fs, 'bold' => true, 'anchor' => $anchor, 'paint' => 'label'];
                        break;
                    }
                }
            }
        }
        $labels = [];
        if (false !== ($options['labels'] ?? true)) {
            $labels = [...self::placeLabels($places, $zoom, $boxes), ...self::lineLabels($roadNames, 'road_label', 10.5, false, $boxes),
                ...self::waterLabels($waterNames, $waterRings, $boxes), ...$markerLabels];
        } else {
            $labels = $markerLabels;
        }
        $labelSvg = $this->labels($labels, $paint);

        $font = $print ? 'sans-serif' : self::FONT;
        $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' . $width . '" height="' . $height . '" viewBox="0 0 ' . $width . ' ' . $height . '"'
            . ' class="vm-svg vm-svg--street" role="' . ($links ? 'group' : 'img') . '"'
            . ('' !== $title ? ' aria-labelledby="' . self::e($id) . '-t"' : '') . ' font-family="' . self::e($font) . '">';
        if ('' !== $title) {
            $svg .= '<title id="' . self::e($id) . '-t">' . self::e($title) . '</title>';
        }
        $svg .= '<desc>' . self::e('' !== $desc ? $desc . ' – ' . $attribution : $attribution) . '</desc>';
        $credit = $this->attribution($attribution, $width, $height, $paint);
        $style = is_array($options['dark'] ?? null) ? $this->darkStyle(self::paints($options['dark'])) : '';

        return $svg . $style . $body . ('' !== $labelSvg ? '<g class="vm-svg-labels" aria-hidden="true">' . $labelSvg . '</g>' : '') . $markerSvg . $credit . '</svg>';
    }

    /**
     * Colours of the drawing from a complete theme.
     *
     * @param array<string, mixed> $c
     * @return array<string, string>
     */
    public static function paints(array $c): array
    {
        $c = Theme::derive($c);
        $land = (string) $c['land'];
        $label = (string) $c['label'];
        $water = (string) $c['water'];

        return [
            'land' => $land,
            'water' => $water,
            'green' => (string) $c['green'],
            'farmland' => (string) $c['farmland'],
            'building' => (string) $c['building'],
            'casing' => (string) $c['road_casing'],
            'major' => (string) $c['road_major'],
            'minor' => (string) $c['road_minor'],
            'path' => Theme::mix($land, $label, 0.4),
            'rail' => (string) $c['rail'],
            'boundary' => (string) $c['boundary'],
            'label' => $label,
            'label_minor' => Theme::mix($label, $land, 0.22),
            'halo' => (string) $c['label_halo'],
            'road_label' => (string) $c['road_label'],
            'water_label' => Theme::mix($water, $label, 0.85),
            'accent' => (string) $c['accent'],
            'pin_inner' => '#ffffff',
        ];
    }

    /**
     * Name of a feature in the language (name:de, name_de), otherwise the local name.
     *
     * @param array<string, mixed> $props
     */
    public static function name(array $props, string $language): string
    {
        foreach ('' !== $language ? ['name:' . $language, 'name_' . $language, 'name'] : ['name'] as $key) {
            if (is_string($props[$key] ?? null) && '' !== trim($props[$key])) {
                return trim($props[$key]);
            }
        }

        return '';
    }

    /** Road group of a transportation class, null for classes that are not roads */
    public static function roadGroup(string $class): ?string
    {
        return match ($class) {
            'motorway', 'trunk' => 'motorway',
            'primary' => 'primary',
            'secondary', 'tertiary' => 'secondary',
            'minor' => 'minor',
            'service', 'track', 'raceway', 'busway' => 'service',
            'path', 'pedestrian' => 'path',
            default => null,
        };
    }

    /**
     * Linear interpolation of [[zoom, value], …] (constant outside).
     *
     * @param list<array{0: float|int, 1: float|int}> $stops
     */
    public static function interpolate(array $stops, float $zoom): float
    {
        if ($zoom <= $stops[0][0]) {
            return (float) $stops[0][1];
        }
        for ($i = 1, $n = count($stops); $i < $n; ++$i) {
            if ($zoom <= $stops[$i][0]) {
                $t = ($zoom - $stops[$i - 1][0]) / ($stops[$i][0] - $stops[$i - 1][0]);

                return $stops[$i - 1][1] + ($stops[$i][1] - $stops[$i - 1][1]) * $t;
            }
        }

        return (float) $stops[count($stops) - 1][1];
    }

    /**
     * Bucket (drawing layer) of a feature, null = not drawn.
     *
     * @param array<string, mixed> $p
     */
    private static function bucket(string $layer, array $p, int $type, float $zoom): ?string
    {
        $class = (string) ($p['class'] ?? '');
        if (Mvt::POLYGON === $type) {
            return match ($layer) {
                'water' => 'water',
                'building' => 'building',
                'park' => 'park',
                'landcover' => match ($class) {
                    'wood', 'forest' => 'wood',
                    'grass', 'wetland', 'scrub' => 'grass',
                    'farmland' => 'farmland',
                    default => null,
                },
                'landuse' => in_array($class, ['cemetery', 'pitch', 'playground', 'stadium', 'garden', 'grass', 'recreation_ground', 'park'], true) ? 'green' : null,
                default => null,
            };
        }
        if (Mvt::LINE !== $type) {
            return null;
        }
        if ('waterway' === $layer) {
            if (in_array($class, ['river', 'canal'], true) && $zoom >= 9) {
                return 'river';
            }

            return in_array($class, ['stream', 'ditch', 'drain'], true) && $zoom >= ('stream' === $class ? 12 : 15) && 'tunnel' !== ($p['brunnel'] ?? '') ? 'stream' : null;
        }
        if ('boundary' === $layer) {
            $level = is_numeric($p['admin_level'] ?? null) ? (int) $p['admin_level'] : 99;
            if (1 === (int) ($p['maritime'] ?? 0)) {
                return null;
            }

            return $level <= 2 ? 'boundary2' : ($level <= 4 ? 'boundary4' : null);
        }
        if ('transportation' !== $layer) {
            return null;
        }
        $tunnel = 'tunnel' === ($p['brunnel'] ?? '');
        if ('rail' === $class || 'transit' === $class) {
            $service = (string) ($p['service'] ?? '');
            if ($zoom < 10 || $tunnel || ($zoom < 15 && in_array($service, ['yard', 'siding', 'spur', 'crossover'], true)) || ('transit' === $class && $zoom < 13)) {
                return null;
            }

            return 'rail';
        }
        $group = self::roadGroup($class);
        if (null === $group || $zoom < self::ROAD_MIN_ZOOM[$group]) {
            return null;
        }
        if ($tunnel) {
            return in_array($group, ['motorway', 'primary', 'secondary'], true) ? 'tunnel-' . $group : null;
        }

        return 'road-' . $group;
    }

    /**
     * Drawing order with styles: kind (fill|line), paint, width, opacity, dash, bucket (features drawn; casings and
     * dashes draw the features of their road or rail).
     *
     * @return array<string, array{kind: string, paint: string, bucket: string, width?: float, opacity?: float, dash?: string}>
     */
    private static function order(float $z): array
    {
        $order = [
            'farmland' => ['kind' => 'fill', 'paint' => 'farmland'],
            'grass' => ['kind' => 'fill', 'paint' => 'green', 'opacity' => 0.45],
            'wood' => ['kind' => 'fill', 'paint' => 'green', 'opacity' => 0.65],
            'green' => ['kind' => 'fill', 'paint' => 'green', 'opacity' => 0.4],
            'park' => ['kind' => 'fill', 'paint' => 'green', 'opacity' => 0.5],
            'water' => ['kind' => 'fill', 'paint' => 'water'],
            'river' => ['kind' => 'line', 'paint' => 'water', 'width' => self::interpolate(self::RIVER_WIDTH, $z)],
            'stream' => ['kind' => 'line', 'paint' => 'water', 'width' => self::interpolate(self::STREAM_WIDTH, $z)],
            'building' => ['kind' => 'fill', 'paint' => 'building'],
        ];
        foreach (['motorway', 'primary', 'secondary'] as $g) {
            $order['tunnel-' . $g] = ['kind' => 'line', 'paint' => 'casing', 'width' => max(0.6, self::interpolate(self::ROAD_WIDTH[$g], $z) * 0.5), 'opacity' => 0.6, 'dash' => '4 3'];
        }
        $casing = self::interpolate(self::CASING, $z);
        // casings of all roads first, then the fills from minor to major (crossings look joined)
        foreach (['service' => 14, 'minor' => 13, 'secondary' => 11, 'primary' => 11, 'motorway' => 10] as $g => $from) {
            if ($z >= $from) {
                $order['road-' . $g . '#casing'] = ['kind' => 'line', 'paint' => 'casing', 'width' => self::interpolate(self::ROAD_WIDTH[$g], $z) + 2 * $casing, 'bucket' => 'road-' . $g];
            }
        }
        $order['road-path'] = ['kind' => 'line', 'paint' => 'path', 'width' => self::interpolate(self::ROAD_WIDTH['path'], $z), 'dash' => '2 1.5'];
        foreach (['service' => 'minor', 'minor' => 'minor', 'secondary' => 'major', 'primary' => 'major', 'motorway' => 'major'] as $g => $paint) {
            $order['road-' . $g] = ['kind' => 'line', 'paint' => $paint, 'width' => self::interpolate(self::ROAD_WIDTH[$g], $z)];
        }
        $rail = self::interpolate(self::RAIL_WIDTH, $z);
        $order['rail'] = ['kind' => 'line', 'paint' => 'rail', 'width' => $rail];
        if ($z >= 16) {
            $order['rail#dash'] = ['kind' => 'line', 'paint' => 'land', 'width' => $rail * 0.5, 'dash' => '3 3', 'bucket' => 'rail'];
        }
        $order['boundary4'] = ['kind' => 'line', 'paint' => 'boundary', 'width' => 1.0, 'dash' => '4 2', 'opacity' => 0.8];
        $order['boundary2'] = ['kind' => 'line', 'paint' => 'boundary', 'width' => 1.6, 'dash' => '6 3'];
        foreach ($order as $key => $style) {
            $order[$key]['bucket'] ??= $key;
        }

        return $order;
    }

    /**
     * @param array<string, list<list<array{0: float, 1: float}>>> $buckets
     * @param array{kind: string, paint: string, bucket: string, width?: float, opacity?: float, dash?: string} $style
     * @param array<string, string> $paint
     */
    private function draw(array $parts, array $style, array $paint): string
    {
        if ('fill' === $style['kind']) {
            $d = Geometry::path($parts, true);
            if ('' === $d) {
                return '';
            }

            return '<path class="' . $this->cls('f', $style['paint']) . '" fill="' . $paint[$style['paint']] . '"'
                . (isset($style['opacity']) ? ' fill-opacity="' . $style['opacity'] . '"' : '') . ' d="' . $d . '"/>';
        }
        $d = Geometry::path($parts, false);
        if ('' === $d || ($style['width'] ?? 0) <= 0) {
            return '';
        }

        return '<path class="' . $this->cls('s', $style['paint']) . '" fill="none" stroke="' . $paint[$style['paint']] . '" stroke-width="' . Geometry::num($style['width'] ?? 1, 2) . '"'
            . (isset($style['opacity']) ? ' stroke-opacity="' . $style['opacity'] . '"' : '')
            . (isset($style['dash']) ? ' stroke-dasharray="' . $style['dash'] . '"' : ($this->print ? '' : ' stroke-linecap="round"'))
            . ' stroke-linejoin="round" d="' . $d . '"/>';
    }

    /**
     * Place names: by class and rank, only where they fit.
     *
     * @param list<array{0: float, 1: float, 2: string, 3: string, 4: int}> $places
     * @return list<array<string, mixed>>
     */
    private static function placeLabels(array $places, float $zoom, Boxes $boxes): array
    {
        $candidates = [];
        foreach ($places as [$x, $y, $text, $class, $rank]) {
            $def = self::PLACES[$class] ?? null;
            if (null === $def || $zoom < $def[0] || $zoom >= $def[1]) {
                continue;
            }
            $candidates[] = [$def[5], $rank, $x, $y, $text, $def];
        }
        usort($candidates, static fn (array $a, array $b): int => [$a[0], $a[1]] <=> [$b[0], $b[1]]);
        $out = [];
        $seen = [];
        foreach ($candidates as [, , $x, $y, $text, $def]) {
            if (isset($seen[$text])) {
                continue;
            }
            $fs = $def[2] - ($zoom < 8 ? 2 : 0);
            $display = $def[4] ? mb_strtoupper($text) : $text;
            $w = Boxes::textWidth($display, $fs, $def[3], $def[4] ? 0.08 : 0.0);
            $box = [$x - $w / 2 - 2, $y - $fs * 0.7, $x + $w / 2 + 2, $y + $fs * 0.5];
            if (!$boxes->fits($box)) {
                continue;
            }
            $boxes->add($box);
            $seen[$text] = true;
            $out[] = ['x' => $x, 'y' => $y + $fs * 0.35, 'text' => $display, 'fs' => $fs, 'bold' => $def[3], 'caps' => $def[4], 'anchor' => 'middle',
                'paint' => $def[4] ? 'label_minor' : 'label'];
        }

        return $out;
    }

    /**
     * Names along lines (roads, rivers): on the longest straight piece that holds the text, turned to read from left to
     * right; each name once per 260 px.
     *
     * @param list<array{0: string, 1: mixed, 2: string, 3: int}> $items
     * @return list<array<string, mixed>>
     */
    private static function lineLabels(array $items, string $paint, float $fs, bool $italic, Boxes $boxes): array
    {
        // longest lines and important classes first
        $byName = [];
        foreach ($items as [$kind, $line, $text, $priority]) {
            if ('line' !== $kind) {
                continue;
            }
            $byName[$text][] = [$priority, $line];
        }
        $groups = [];
        foreach ($byName as $text => $lines) {
            $priority = min(array_column($lines, 0));
            $length = 0.0;
            foreach ($lines as [, $line]) {
                $length += Geometry::length($line);
            }
            $groups[] = [$priority, -$length, (string) $text, array_column($lines, 1)];
        }
        usort($groups, static fn (array $a, array $b): int => [$a[0], $a[1]] <=> [$b[0], $b[1]]);
        $out = [];
        foreach ($groups as [, , $text, $lines]) {
            $w = Boxes::textWidth($text, $fs, false);
            $segments = [];
            foreach ($lines as $line) {
                $straight = Geometry::simplify($line, 2.0);
                for ($i = 1, $n = count($straight); $i < $n; ++$i) {
                    [$ax, $ay] = $straight[$i - 1];
                    [$bx, $by] = $straight[$i];
                    $len = sqrt(($bx - $ax) ** 2 + ($by - $ay) ** 2);
                    if ($len >= $w + 16) {
                        $segments[] = [$len, $ax, $ay, $bx, $by];
                    }
                }
            }
            usort($segments, static fn (array $a, array $b): int => $b[0] <=> $a[0]);
            $placed = [];
            foreach ($segments as [, $ax, $ay, $bx, $by]) {
                $mx = ($ax + $bx) / 2;
                $my = ($ay + $by) / 2;
                foreach ($placed as [$px, $py]) {
                    if (($px - $mx) ** 2 + ($py - $my) ** 2 < 260 ** 2) {
                        continue 2;
                    }
                }
                $angle = rad2deg(atan2($by - $ay, $bx - $ax));
                if ($angle > 90) {
                    $angle -= 180;
                } elseif ($angle < -90) {
                    $angle += 180;
                }
                $box = Boxes::rotated($mx, $my, $w + 4, $fs * 1.2, $angle);
                if (!$boxes->fits($box)) {
                    continue;
                }
                $boxes->add($box);
                $placed[] = [$mx, $my];
                $out[] = ['x' => $mx, 'y' => $my, 'text' => $text, 'fs' => $fs, 'bold' => false, 'italic' => $italic, 'anchor' => 'middle', 'paint' => $paint,
                    'angle' => round($angle, 1)];
                if (count($placed) >= 2) {
                    break;
                }
            }
        }

        return $out;
    }

    /**
     * Water names: points of lakes and seas, names along rivers.
     *
     * @param list<array{0: string, 1: mixed, 2: string, 3: int}> $items
     * @param list<list<array{0: float, 1: float}>> $waterRings
     * @return list<array<string, mixed>>
     */
    private static function waterLabels(array $items, array $waterRings, Boxes $boxes): array
    {
        $out = [];
        $seen = [];
        foreach ($items as [$kind, $point, $text]) {
            if ('point' !== $kind || isset($seen[$text])) {
                continue;
            }
            $fs = 12.0;
            $w = Boxes::textWidth($text, $fs, false);
            $box = [$point[0] - $w / 2, $point[1] - $fs * 0.7, $point[0] + $w / 2, $point[1] + $fs * 0.5];
            // only water big enough for its name (the tiles name every fountain and pond)
            if (!self::inLargeRing($point, $waterRings, ($box[2] - $box[0]) * ($box[3] - $box[1]) * 2)) {
                continue;
            }
            if ($boxes->fits($box)) {
                $boxes->add($box);
                $seen[$text] = true;
                $out[] = ['x' => $point[0], 'y' => $point[1] + $fs * 0.35, 'text' => $text, 'fs' => $fs, 'bold' => false, 'italic' => true, 'anchor' => 'middle', 'paint' => 'water_label'];
            }
        }

        return [...$out, ...self::lineLabels(array_values(array_filter($items, static fn (array $i): bool => 'line' === $i[0] && !isset($seen[$i[2]]))), 'water_label', 12.0, true, $boxes)];
    }

    /**
     * Does the point lie in a ring of at least $minArea px² (even-odd per ring)?
     *
     * @param array{0: float, 1: float} $p
     * @param list<list<array{0: float, 1: float}>> $rings
     */
    private static function inLargeRing(array $p, array $rings, float $minArea): bool
    {
        foreach ($rings as $ring) {
            if (abs(Geometry::area($ring)) >= $minArea && Geometry::distance($p[0], $p[1], Geometry::segments([$ring])) > 0) {
                return true;
            }
        }

        return false;
    }

    /**
     * Labels: all halos first (a copy with a wide stroke), then the texts.
     *
     * @param list<array<string, mixed>> $labels
     * @param array<string, string> $paint
     */
    private function labels(array $labels, array $paint): string
    {
        if ([] === $labels) {
            return '';
        }
        $texts = '';
        foreach ($labels as $l) {
            $attrs = '';
            if (isset($l['angle']) && 0.0 != $l['angle']) {
                // baseline slightly below the line, so the text sits centred on it
                $attrs .= ' x="0" y="' . Geometry::num((float) $l['fs'] * 0.35) . '" transform="translate(' . Geometry::num((float) $l['x']) . ' ' . Geometry::num((float) $l['y']) . ') rotate(' . Geometry::num((float) $l['angle']) . ')"';
            } else {
                $attrs .= ' x="' . Geometry::num((float) $l['x']) . '" y="' . Geometry::num((float) $l['y'] + (isset($l['angle']) ? (float) $l['fs'] * 0.35 : 0)) . '"';
            }
            $attrs .= ' font-size="' . Geometry::num((float) $l['fs']) . '"';
            if (!empty($l['bold'])) {
                $attrs .= ' font-weight="bold"';
            }
            if (!empty($l['italic'])) {
                $attrs .= ' font-style="italic"';
            }
            if (!empty($l['caps'])) {
                $attrs .= ' letter-spacing="0.08em"';
            }
            if ('middle' !== $l['anchor']) {
                $attrs .= ' text-anchor="' . $l['anchor'] . '"';
            }
            $texts .= "\0" . $l['paint'] . "\0" . '<text' . $attrs . '>' . self::e((string) $l['text']) . '</text>';
        }
        // halo copy: same texts with the halo colour (fill and stroke), then each text in its colour
        $halo = '<g class="' . $this->cls('f', 'halo') . ' ' . $this->cls('s', 'halo') . '" fill="' . $paint['halo'] . '" stroke="' . $paint['halo'] . '" stroke-width="3" stroke-linejoin="round" text-anchor="middle">'
            . preg_replace('/\x00[a-z_]+\x00/', '', $texts) . '</g>';
        $byPaint = [];
        foreach (explode("\0", $texts) as $i => $chunk) {
            if (1 === $i % 2) {
                $current = $chunk;
                continue;
            }
            if ('' !== $chunk && isset($current)) {
                $byPaint[$current] = ($byPaint[$current] ?? '') . $chunk;
            }
        }
        $out = $halo;
        foreach ($byPaint as $p => $chunk) {
            $out .= '<g class="' . $this->cls('f', $p) . '" fill="' . $paint[$p] . '" text-anchor="middle">' . $chunk . '</g>';
        }

        return $out;
    }

    /**
     * Markers in viewport pixels (pins not fully inside the map are dropped).
     *
     * @param list<mixed> $markers
     * @return list<array{x: float, y: float, title: string, label: string, color: string, url: string}>
     */
    private static function markers(array $markers, float $x0, float $y0, float $zoom, int $width, int $height): array
    {
        $out = [];
        foreach ($markers as $m) {
            if (!is_array($m) || !is_numeric($m['lat'] ?? null) || !is_numeric($m['lng'] ?? null)) {
                continue;
            }
            [$x, $y] = Geometry::project((float) $m['lat'], (float) $m['lng'], $zoom);
            $x -= $x0;
            $y -= $y0;
            if ($x < 10 || $y < 29 || $x > $width - 10 || $y > $height) {
                continue;
            }
            $color = is_string($m['color'] ?? null) ? Theme::parseHex($m['color']) : null;
            $url = is_string($m['url'] ?? null) ? trim($m['url']) : '';
            $out[] = [
                'x' => $x,
                'y' => $y,
                'title' => trim((string) ($m['title'] ?? '')),
                'label' => trim((string) ($m['label'] ?? '')),
                'color' => null !== $color ? sprintf('#%02x%02x%02x', ...$color) : '',
                'url' => 1 === preg_match('~^(https?://|/|#|mailto:|tel:)~i', $url) ? $url : '',
            ];
        }

        return $out;
    }

    /**
     * @param array{x: float, y: float, title: string, label: string, color: string, url: string} $m
     * @param array<string, string> $paint
     */
    private function marker(array $m, array $paint): string
    {
        $fill = '' !== $m['color'] ? $m['color'] : $paint['accent'];
        $class = '' === $m['color'] ? ' class="' . $this->cls('f', 'accent') . '"' : '';
        $pin = '<path' . $class . ' fill="' . $fill . '" stroke="' . $paint['halo'] . '" stroke-width="1.5"'
            . ' d="M0 0C-1.6-4.6-10-10.6-10-18.5a10 10 0 1 1 20 0C10-10.6 1.6-4.6 0 0z"/>'
            . '<circle cy="-18.5" r="3.8" fill="' . $paint['pin_inner'] . '"/>';
        $title = '' !== $m['title'] ? '<title>' . self::e($m['title']) . '</title>' : '';
        $g = '<g class="vm-svg-marker" transform="translate(' . Geometry::num($m['x']) . ' ' . Geometry::num($m['y']) . ')">' . $title . $pin . '</g>';
        if ('' !== $m['url']) {
            return '<a href="' . self::e($m['url']) . '"' . ('' !== $m['title'] ? ' aria-label="' . self::e($m['title']) . '"' : '') . '>' . $g . '</a>';
        }

        return $g;
    }

    /** @param array<string, string> $paint */
    private function attribution(string $text, int $width, int $height, array $paint): string
    {
        if ('' === $text) {
            return '';
        }
        $fs = 9.5;
        $w = Boxes::textWidth($text, $fs, false) + 10;

        return '<g class="vm-svg-attribution"><rect class="' . $this->cls('f', 'land') . '" x="' . Geometry::num($width - $w) . '" y="' . ($height - 15) . '" width="' . Geometry::num($w) . '" height="15" fill="' . $paint['land'] . '" fill-opacity="0.8"/>'
            . '<text class="' . $this->cls('f', 'label') . '" x="' . ($width - 5) . '" y="' . ($height - 4.5) . '" font-size="' . $fs . '" text-anchor="end" fill="' . $paint['label'] . '">' . self::e($text) . '</text></g>';
    }

    /** @param array<string, string> $paint */
    private function rect(float $x, float $y, float $w, float $h, string $p, array $paint): string
    {
        return '<rect class="' . $this->cls('f', $p) . '" x="' . Geometry::num($x) . '" y="' . Geometry::num($y) . '" width="' . Geometry::num($w) . '" height="' . Geometry::num($h) . '" fill="' . $paint[$p] . '"/>';
    }

    /** Class of a painted property (vm-f-water = fill, vm-s-casing = stroke), noted for the dark style */
    private function cls(string $prop, string $paint): string
    {
        $class = 'vm-' . $prop . '-' . str_replace('_', '-', $paint);
        $this->used[$class] = [$prop, $paint];

        return $class;
    }

    /**
     * Dark colours for prefers-color-scheme: dark – presentation attributes give way to CSS.
     *
     * @param array<string, string> $dark
     */
    private function darkStyle(array $dark): string
    {
        $rules = [];
        foreach ($this->used as $class => [$prop, $p]) {
            $rules[] = '.' . $class . '{' . ('f' === $prop ? 'fill' : 'stroke') . ':' . $dark[$p] . '}';
        }

        return [] === $rules ? '' : '<style>@media (prefers-color-scheme: dark){' . implode('', $rules) . '}</style>';
    }

    private static function e(string $s): string
    {
        return htmlspecialchars($s, ENT_XML1 | ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
}
