<?php

namespace Klxm\Maps\PmTiles;

use RuntimeException;

use function count;
use function usort;

/**
 * The tile ids of an area (bounding box) on a range of zoom levels, as sorted, merged intervals [start, end).
 *
 * On the Hilbert curve every quadtree cell covers one contiguous id interval, so the area is decomposed into cells:
 * a cell fully inside the box is one interval, a cell on the border is split into its four children. The result has
 * O(perimeter) intervals instead of one entry per tile – an extract to zoom 15 never lists its million tiles.
 */
final class TileRanges
{
    /** @var list<array{0: int, 1: int}> */
    public private(set) array $ranges = [];

    /** Number of tiles in the area */
    public private(set) int $count = 0;

    /**
     * @param float $west  longitude of the west edge
     * @param float $south latitude of the south edge
     * @param float $east  longitude of the east edge (west < east, no crossing of the antimeridian)
     * @param float $north latitude of the north edge
     */
    public function __construct(float $west, float $south, float $east, float $north, int $minZoom, int $maxZoom)
    {
        if ($west >= $east || $south >= $north) {
            throw new RuntimeException('PMTiles: empty or inverted bounding box');
        }
        if ($minZoom < 0 || $maxZoom > PmTiles::MAX_ZOOM || $minZoom > $maxZoom) {
            throw new RuntimeException('PMTiles: invalid zoom range');
        }
        $ranges = [];
        for ($z = $minZoom; $z <= $maxZoom; ++$z) {
            [$x0, $y0] = PmTiles::lonLatToTile($west, $north, $z);
            [$x1, $y1] = PmTiles::lonLatToTile($east, $south, $z);
            // the east/south edge exactly on a tile border does not include the next tile
            $this->count += ($x1 - $x0 + 1) * ($y1 - $y0 + 1);
            $this->cover($ranges, $z, 0, 0, 0, $x0, $y0, $x1, $y1);
        }
        usort($ranges, static fn (array $a, array $b): int => $a[0] <=> $b[0]);
        $merged = [];
        foreach ($ranges as $r) {
            $last = count($merged) - 1;
            if ($last >= 0 && $r[0] <= $merged[$last][1]) {
                $merged[$last][1] = max($merged[$last][1], $r[1]);
            } else {
                $merged[] = $r;
            }
        }
        $this->ranges = $merged;
    }

    /**
     * Quadtree cell ($cx, $cy) on level $k of zoom $z against the tile box [x0..x1] × [y0..y1].
     *
     * @param list<array{0: int, 1: int}> $out
     */
    private function cover(array &$out, int $z, int $k, int $cx, int $cy, int $x0, int $y0, int $x1, int $y1): void
    {
        $shift = $z - $k;
        $ax = $cx << $shift;
        $ay = $cy << $shift;
        $bx = (($cx + 1) << $shift) - 1;
        $by = (($cy + 1) << $shift) - 1;
        if ($bx < $x0 || $ax > $x1 || $by < $y0 || $ay > $y1) {
            return;
        }
        if ($ax >= $x0 && $bx <= $x1 && $ay >= $y0 && $by <= $y1) {
            $size = 1 << (2 * $shift);
            $start = PmTiles::zoomBase($z) + PmTiles::hilbertIndex($k, $cx, $cy) * $size;
            $out[] = [$start, $start + $size];

            return;
        }
        for ($dy = 0; $dy < 2; ++$dy) {
            for ($dx = 0; $dx < 2; ++$dx) {
                $this->cover($out, $z, $k + 1, 2 * $cx + $dx, 2 * $cy + $dy, $x0, $y0, $x1, $y1);
            }
        }
    }

    /**
     * Parts of [start, end) inside the area.
     *
     * @return list<array{0: int, 1: int}>
     */
    public function intersect(int $start, int $end): array
    {
        $out = [];
        $ranges = $this->ranges;
        $lo = $this->firstEndingAfter($start);
        for ($i = $lo, $n = count($ranges); $i < $n && $ranges[$i][0] < $end; ++$i) {
            $out[] = [max($start, $ranges[$i][0]), min($end, $ranges[$i][1])];
        }

        return $out;
    }

    public function overlaps(int $start, int $end): bool
    {
        $i = $this->firstEndingAfter($start);

        return $i < count($this->ranges) && $this->ranges[$i][0] < $end;
    }

    /** Index of the first range ending after $id (binary search) */
    private function firstEndingAfter(int $id): int
    {
        $ranges = $this->ranges;
        $lo = 0;
        $hi = count($ranges);
        while ($lo < $hi) {
            $mid = ($lo + $hi) >> 1;
            if ($ranges[$mid][1] <= $id) {
                $lo = $mid + 1;
            } else {
                $hi = $mid;
            }
        }

        return $lo;
    }
}
