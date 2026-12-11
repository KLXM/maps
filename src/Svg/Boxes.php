<?php

declare(strict_types=1);

namespace Klxm\Maps\Svg;

use function abs;
use function cos;
use function deg2rad;
use function mb_strlen;
use function preg_match_all;
use function sin;

/**
 * Label boxes of an SVG map: estimated text widths (no font metrics on the server) and collision checks – a label is
 * placed only where it fits into the map and overlaps no other label or marker. Boxes are [x1, y1, x2, y2].
 */
final class Boxes
{
    /** @var list<array{0: float, 1: float, 2: float, 3: float}> */
    private array $boxes = [];

    public function __construct(
        private readonly float $width,
        private readonly float $height,
        private readonly float $padding = 2.0,
    ) {}

    /**
     * Estimated width of a text: about 0.55 em per character in a sans-serif font, capitals and bold wider.
     */
    public static function textWidth(string $text, float $size, bool $bold = false, float $letterSpacing = 0.0): float
    {
        $chars = mb_strlen($text);
        $caps = preg_match_all('/\p{Lu}/u', $text);
        $narrow = preg_match_all('/[ilIjt.,:;\'!|1()\[\] ]/u', $text);
        $em = ($chars - $caps - $narrow) * 0.55 + $caps * 0.68 + $narrow * 0.3;
        if ($bold) {
            $em *= 1.07;
        }

        return ($em + $chars * $letterSpacing) * $size;
    }

    /**
     * Axis-aligned box around a rotated rectangle (centre, width, height, angle in degrees).
     *
     * @return array{0: float, 1: float, 2: float, 3: float}
     */
    public static function rotated(float $cx, float $cy, float $w, float $h, float $angle): array
    {
        $a = deg2rad($angle);
        $hw = (abs(cos($a)) * $w + abs(sin($a)) * $h) / 2;
        $hh = (abs(sin($a)) * $w + abs(cos($a)) * $h) / 2;

        return [$cx - $hw, $cy - $hh, $cx + $hw, $cy + $hh];
    }

    /** @param array{0: float, 1: float, 2: float, 3: float} $box */
    public function fits(array $box): bool
    {
        if ($box[0] < $this->padding || $box[1] < $this->padding || $box[2] > $this->width - $this->padding || $box[3] > $this->height - $this->padding) {
            return false;
        }
        foreach ($this->boxes as $b) {
            if ($box[0] < $b[2] + $this->padding && $box[2] > $b[0] - $this->padding && $box[1] < $b[3] + $this->padding && $box[3] > $b[1] - $this->padding) {
                return false;
            }
        }

        return true;
    }

    /** @param array{0: float, 1: float, 2: float, 3: float} $box */
    public function add(array $box): void
    {
        $this->boxes[] = $box;
    }
}
