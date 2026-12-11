<?php

declare(strict_types=1);

namespace Klxm\Maps\Svg;

use SplPriorityQueue;

use function abs;
use function array_fill;
use function array_pop;
use function count;
use function deg2rad;
use function log;
use function max;
use function min;
use function number_format;
use function rtrim;
use function sqrt;
use function tan;

/**
 * Plane geometry for the SVG maps, pure: Web-Mercator projection in pixels (512 px tiles like MapLibre), clipping of
 * rings and lines to a rectangle, simplification, area, pole of inaccessibility and compact SVG path data.
 *
 * Simplification and pole of inaccessibility adapted from KLXM Studio Gebietskarten (Topo::simplify, Labels::pole;
 * MIT, same author).
 */
final class Geometry
{
    /** Tile size in pixels (vector tiles are drawn at 512 px, as in MapLibre) */
    public const int TILE = 512;

    /** Web-Mercator limit */
    public const float MAX_LAT = 85.0511287798;

    /**
     * World pixel coordinates of a point at a zoom level (0/0 = north-west corner of the world).
     *
     * @return array{0: float, 1: float}
     */
    public static function project(float $lat, float $lng, float $zoom): array
    {
        $size = self::TILE * 2 ** $zoom;
        $lat = deg2rad(max(-self::MAX_LAT, min(self::MAX_LAT, $lat)));

        return [($lng + 180.0) / 360.0 * $size, (1.0 - log(tan($lat) + 1.0 / cos($lat)) / M_PI) / 2.0 * $size];
    }

    /**
     * Tiles covering a viewport (world pixels, top-left $x0/$y0) at a zoom level: tile zoom = floor(zoom), at most
     * $maxZoom (deeper zoom levels enlarge the tiles of $maxZoom, like MapLibre). Tiles across the antimeridian wrap.
     *
     * @return list<array{z: int, x: int, y: int, left: float, top: float, size: float}> position and size in viewport pixels
     */
    public static function tiles(float $x0, float $y0, int $width, int $height, float $zoom, int $maxZoom = 14): array
    {
        $tz = max(0, min($maxZoom, (int) floor($zoom)));
        $size = self::TILE * 2 ** ($zoom - $tz);
        $n = 2 ** $tz;
        $out = [];
        $yFrom = max(0, (int) floor($y0 / $size));
        $yTo = min($n - 1, (int) floor(($y0 + $height) / $size));
        for ($tx = (int) floor($x0 / $size), $xTo = (int) floor(($x0 + $width) / $size); $tx <= $xTo; ++$tx) {
            for ($ty = $yFrom; $ty <= $yTo; ++$ty) {
                $out[] = ['z' => $tz, 'x' => (($tx % $n) + $n) % $n, 'y' => $ty, 'left' => $tx * $size - $x0, 'top' => $ty * $size - $y0, 'size' => $size];
            }
        }

        return $out;
    }

    /**
     * Clip a closed ring to a rectangle (Sutherland–Hodgman). The winding stays; the result is closed or empty.
     *
     * @param list<array{0: float|int, 1: float|int}> $ring
     * @return list<array{0: float, 1: float}>
     */
    public static function clipRing(array $ring, float $minX, float $minY, float $maxX, float $maxY): array
    {
        if (count($ring) > 1 && $ring[0] === $ring[count($ring) - 1]) {
            array_pop($ring);
        }
        // quick accept: fully inside
        $inside = true;
        foreach ($ring as [$x, $y]) {
            if ($x < $minX || $x > $maxX || $y < $minY || $y > $maxY) {
                $inside = false;
                break;
            }
        }
        if ($inside) {
            $out = [];
            foreach ($ring as [$x, $y]) {
                $out[] = [(float) $x, (float) $y];
            }
            if (count($out) >= 3) {
                $out[] = $out[0];

                return $out;
            }

            return [];
        }
        // edges: 0 left, 1 right, 2 top, 3 bottom
        foreach ([0, 1, 2, 3] as $edge) {
            $count = count($ring);
            if (0 === $count) {
                return [];
            }
            $in = static fn (array $p): bool => match ($edge) {
                0 => $p[0] >= $minX,
                1 => $p[0] <= $maxX,
                2 => $p[1] >= $minY,
                default => $p[1] <= $maxY,
            };
            $cut = static function (array $a, array $b) use ($edge, $minX, $minY, $maxX, $maxY): array {
                if ($edge < 2) {
                    $x = 0 === $edge ? $minX : $maxX;
                    $t = ($x - $a[0]) / ($b[0] - $a[0]);

                    return [$x, $a[1] + ($b[1] - $a[1]) * $t];
                }
                $y = 2 === $edge ? $minY : $maxY;
                $t = ($y - $a[1]) / ($b[1] - $a[1]);

                return [$a[0] + ($b[0] - $a[0]) * $t, $y];
            };
            $out = [];
            $prev = $ring[$count - 1];
            $prevIn = $in($prev);
            foreach ($ring as $p) {
                $pIn = $in($p);
                if ($pIn) {
                    if (!$prevIn) {
                        $out[] = $cut($prev, $p);
                    }
                    $out[] = $p;
                } elseif ($prevIn) {
                    $out[] = $cut($prev, $p);
                }
                $prev = $p;
                $prevIn = $pIn;
            }
            $ring = $out;
        }
        if (count($ring) < 3) {
            return [];
        }
        $out = [];
        foreach ($ring as [$x, $y]) {
            $out[] = [(float) $x, (float) $y];
        }
        $out[] = $out[0];

        return $out;
    }

    /**
     * Clip a line to a rectangle (Liang–Barsky per segment): the parts inside.
     *
     * @param list<array{0: float|int, 1: float|int}> $line
     * @return list<list<array{0: float, 1: float}>>
     */
    public static function clipLine(array $line, float $minX, float $minY, float $maxX, float $maxY): array
    {
        $parts = [];
        $part = [];
        $n = count($line);
        for ($i = 1; $i < $n; ++$i) {
            [$ax, $ay] = $line[$i - 1];
            [$bx, $by] = $line[$i];
            $dx = $bx - $ax;
            $dy = $by - $ay;
            $t0 = 0.0;
            $t1 = 1.0;
            $visible = true;
            foreach ([[-$dx, $ax - $minX], [$dx, $maxX - $ax], [-$dy, $ay - $minY], [$dy, $maxY - $ay]] as [$p, $q]) {
                if (0 == $p) {
                    if ($q < 0) {
                        $visible = false;
                        break;
                    }
                    continue;
                }
                $t = $q / $p;
                if ($p < 0) {
                    if ($t > $t1) {
                        $visible = false;
                        break;
                    }
                    $t0 = max($t0, $t);
                } else {
                    if ($t < $t0) {
                        $visible = false;
                        break;
                    }
                    $t1 = min($t1, $t);
                }
            }
            if (!$visible) {
                if (count($part) > 1) {
                    $parts[] = $part;
                }
                $part = [];
                continue;
            }
            $start = [$ax + $dx * $t0, $ay + $dy * $t0];
            $end = [$bx - $dx * (1 - $t1), $by - $dy * (1 - $t1)];
            if ([] === $part || $t0 > 0) {
                if (count($part) > 1) {
                    $parts[] = $part;
                }
                $part = [[(float) $start[0], (float) $start[1]]];
            }
            $part[] = [(float) $end[0], (float) $end[1]];
            if ($t1 < 1) {
                if (count($part) > 1) {
                    $parts[] = $part;
                }
                $part = [];
            }
        }
        if (count($part) > 1) {
            $parts[] = $part;
        }

        return $parts;
    }

    /**
     * Douglas–Peucker (iterative). Closed rings keep at least four points (three corners), lines their end points.
     *
     * @param list<array{0: float, 1: float}> $pts
     * @return list<array{0: float, 1: float}>
     */
    public static function simplify(array $pts, float $tolerance): array
    {
        $n = count($pts);
        if ($n < 3 || $tolerance <= 0) {
            return $pts;
        }
        $keep = array_fill(0, $n, false);
        $keep[0] = $keep[$n - 1] = true;
        $closed = $pts[0] === $pts[$n - 1];
        if ($closed && $n > 3) {
            // ring: the point farthest from the start is the second anchor
            $far = 1;
            $best = -1.0;
            for ($i = 1; $i < $n - 1; ++$i) {
                $d = ($pts[$i][0] - $pts[0][0]) ** 2 + ($pts[$i][1] - $pts[0][1]) ** 2;
                if ($d > $best) {
                    $best = $d;
                    $far = $i;
                }
            }
            $keep[$far] = true;
            $stack = [[0, $far], [$far, $n - 1]];
        } else {
            $stack = [[0, $n - 1]];
        }
        $t2 = $tolerance * $tolerance;
        while ([] !== $stack) {
            [$a, $b] = array_pop($stack);
            if ($b - $a < 2) {
                continue;
            }
            [$ax, $ay] = $pts[$a];
            [$bx, $by] = $pts[$b];
            $dx = $bx - $ax;
            $dy = $by - $ay;
            $len = $dx * $dx + $dy * $dy;
            $max = -1.0;
            $idx = -1;
            for ($i = $a + 1; $i < $b; ++$i) {
                [$px, $py] = $pts[$i];
                if (0.0 == $len) {
                    $d = ($px - $ax) ** 2 + ($py - $ay) ** 2;
                } else {
                    $t = max(0.0, min(1.0, (($px - $ax) * $dx + ($py - $ay) * $dy) / $len));
                    $d = ($px - $ax - $t * $dx) ** 2 + ($py - $ay - $t * $dy) ** 2;
                }
                if ($d > $max) {
                    $max = $d;
                    $idx = $i;
                }
            }
            if ($max > $t2) {
                $keep[$idx] = true;
                $stack[] = [$a, $idx];
                $stack[] = [$idx, $b];
            }
        }
        $out = [];
        foreach ($pts as $i => $p) {
            if ($keep[$i]) {
                $out[] = $p;
            }
        }
        if ($closed && count($out) < 4) {
            // tiny ring: do not collapse into a line
            $step = max(1, intdiv($n - 1, 3));
            $out = [$pts[0], $pts[min($n - 2, $step)], $pts[min($n - 2, 2 * $step)], $pts[$n - 1]];
        }

        return $out;
    }

    /**
     * Signed area of a ring (shoelace; positive = clockwise on screen, y down).
     *
     * @param list<array{0: float|int, 1: float|int}> $ring
     */
    public static function area(array $ring): float
    {
        $a = 0.0;
        for ($i = 0, $n = count($ring) - 1; $i < $n; ++$i) {
            $a += $ring[$i][0] * $ring[$i + 1][1] - $ring[$i + 1][0] * $ring[$i][1];
        }

        return $a / 2;
    }

    /**
     * Length of a line.
     *
     * @param list<array{0: float, 1: float}> $line
     */
    public static function length(array $line): float
    {
        $len = 0.0;
        for ($i = 1, $n = count($line); $i < $n; ++$i) {
            $len += sqrt(($line[$i][0] - $line[$i - 1][0]) ** 2 + ($line[$i][1] - $line[$i - 1][1]) ** 2);
        }

        return $len;
    }

    /**
     * SVG path data: absolute start, then relative steps of the rounded coordinates (no drift), "z" for rings.
     * Steps of zero length are dropped.
     *
     * @param list<list<array{0: float, 1: float}>> $parts
     */
    public static function path(array $parts, bool $closed, int $decimals = 1): string
    {
        $f = 10 ** $decimals;
        $d = '';
        foreach ($parts as $part) {
            $n = count($part);
            if ($n < 2) {
                continue;
            }
            if ($closed && $part[0] === $part[$n - 1]) {
                --$n;
            }
            $px = (int) round($part[0][0] * $f);
            $py = (int) round($part[0][1] * $f);
            $seg = 'M' . self::fix($px, $decimals) . self::coord($py, $decimals) . 'l';
            $steps = 0;
            for ($i = 1; $i < $n; ++$i) {
                $x = (int) round($part[$i][0] * $f);
                $y = (int) round($part[$i][1] * $f);
                if ($x === $px && $y === $py) {
                    continue;
                }
                $seg .= (0 === $steps ? '' : self::sep($x - $px)) . self::fix($x - $px, $decimals) . self::coord($y - $py, $decimals);
                $px = $x;
                $py = $y;
                ++$steps;
            }
            if ($steps < ($closed ? 2 : 1)) {
                continue;
            }
            $d .= $seg . ($closed ? 'z' : '');
        }

        return $d;
    }

    /** A number with at most $decimals decimals, without trailing zeros ("1.5", "-2", "0") */
    public static function num(float $value, int $decimals = 1): string
    {
        $s = rtrim(rtrim(number_format($value, $decimals, '.', ''), '0'), '.');

        return '-0' === $s || '' === $s ? '0' : $s;
    }

    /**
     * Pole of inaccessibility (polylabel): the point inside the rings farthest from the border, even-odd over all
     * rings. Returns [x, y, distance].
     *
     * @param list<list<array{0: float, 1: float}>> $rings
     * @return array{0: float, 1: float, 2: float}
     */
    public static function pole(array $rings, ?float $precision = null): array
    {
        $segs = self::segments($rings);
        if ([] === $segs) {
            return [0.0, 0.0, 0.0];
        }
        [$minX, $minY, $maxX, $maxY] = [INF, INF, -INF, -INF];
        foreach ($segs as [$x1, $y1]) {
            $minX = min($minX, $x1);
            $minY = min($minY, $y1);
            $maxX = max($maxX, $x1);
            $maxY = max($maxY, $y1);
        }
        $w = $maxX - $minX;
        $h = $maxY - $minY;
        $cell = min($w, $h);
        if ($cell <= 0) {
            return [$minX, $minY, 0.0];
        }
        $precision ??= max(0.5, $cell / 80);
        $mk = static function (float $x, float $y, float $half) use ($segs): array {
            $d = self::distance($x, $y, $segs);

            return [$x, $y, $half, $d, $d + $half * M_SQRT2];
        };
        $queue = new SplPriorityQueue();
        $queue->setExtractFlags(SplPriorityQueue::EXTR_DATA);
        $half = $cell / 2;
        for ($x = $minX; $x < $maxX; $x += $cell) {
            for ($y = $minY; $y < $maxY; $y += $cell) {
                $c = $mk($x + $half, $y + $half, $half);
                $queue->insert($c, $c[4]);
            }
        }
        // start: centroid of the largest ring, else the middle of the bounding box
        $best = $mk($minX + $w / 2, $minY + $h / 2, 0);
        $big = null;
        foreach ($rings as $r) {
            if (null === $big || abs(self::area($r)) > abs(self::area($big))) {
                $big = $r;
            }
        }
        if (null !== $big && null !== ($c = self::centroid($big))) {
            $cc = $mk($c[0], $c[1], 0);
            if ($cc[3] > $best[3]) {
                $best = $cc;
            }
        }
        for ($i = 0; !$queue->isEmpty() && $i < 4000; ++$i) {
            $c = $queue->extract();
            if ($c[3] > $best[3]) {
                $best = $c;
            }
            if ($c[4] - $best[3] <= $precision) {
                continue;
            }
            $hh = $c[2] / 2;
            foreach ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as [$sx, $sy]) {
                $k = $mk($c[0] + $sx * $hh, $c[1] + $sy * $hh, $hh);
                $queue->insert($k, $k[4]);
            }
        }

        return [$best[0], $best[1], max(0.0, $best[3])];
    }

    /**
     * Distance of a point to the border of the rings, positive inside (even-odd).
     *
     * @param list<array{0: float, 1: float, 2: float, 3: float}> $segs
     */
    public static function distance(float $x, float $y, array $segs): float
    {
        $in = false;
        $min = INF;
        foreach ($segs as [$ax, $ay, $bx, $by]) {
            if ((($ay > $y) !== ($by > $y)) && ($x < ($bx - $ax) * ($y - $ay) / ($by - $ay) + $ax)) {
                $in = !$in;
            }
            $dx = $bx - $ax;
            $dy = $by - $ay;
            $px = $ax;
            $py = $ay;
            if (0.0 != $dx || 0.0 != $dy) {
                $t = (($x - $ax) * $dx + ($y - $ay) * $dy) / ($dx * $dx + $dy * $dy);
                if ($t > 1) {
                    $px = $bx;
                    $py = $by;
                } elseif ($t > 0) {
                    $px += $dx * $t;
                    $py += $dy * $t;
                }
            }
            $min = min($min, ($x - $px) ** 2 + ($y - $py) ** 2);
        }

        return ($in ? 1 : -1) * sqrt($min);
    }

    /**
     * Rings → segments [x1, y1, x2, y2].
     *
     * @param list<list<array{0: float, 1: float}>> $rings
     * @return list<array{0: float, 1: float, 2: float, 3: float}>
     */
    public static function segments(array $rings): array
    {
        $out = [];
        foreach ($rings as $r) {
            $n = count($r);
            if ($n < 3) {
                continue;
            }
            for ($i = 0, $j = $n - 1; $i < $n; $j = $i++) {
                if ($r[$i] === $r[$j]) {
                    continue;
                }
                $out[] = [(float) $r[$j][0], (float) $r[$j][1], (float) $r[$i][0], (float) $r[$i][1]];
            }
        }

        return $out;
    }

    /**
     * @param list<array{0: float, 1: float}> $r
     * @return array{0: float, 1: float}|null
     */
    private static function centroid(array $r): ?array
    {
        $cx = $cy = $a = 0.0;
        for ($i = 0, $n = count($r) - 1; $i < $n; ++$i) {
            $f = $r[$i][0] * $r[$i + 1][1] - $r[$i + 1][0] * $r[$i][1];
            $a += $f;
            $cx += ($r[$i][0] + $r[$i + 1][0]) * $f;
            $cy += ($r[$i][1] + $r[$i + 1][1]) * $f;
        }

        return 0.0 != $a ? [$cx / (3 * $a), $cy / (3 * $a)] : null;
    }

    /** Fixed-point integer (value × 10^decimals) as text */
    private static function fix(int $v, int $decimals): string
    {
        if (0 === $decimals) {
            return (string) $v;
        }
        $f = 10 ** $decimals;
        $s = (string) intdiv(abs($v), $f);
        $r = abs($v) % $f;
        if (0 !== $r) {
            $s .= '.' . rtrim(str_pad((string) $r, $decimals, '0', STR_PAD_LEFT), '0');
        }

        return ($v < 0 ? '-' : '') . $s;
    }

    /** Second number of a pair: a minus sign separates by itself, otherwise a space */
    private static function coord(int $v, int $decimals): string
    {
        return self::sep($v) . self::fix($v, $decimals);
    }

    private static function sep(int $v): string
    {
        return $v < 0 ? '' : ' ';
    }
}
