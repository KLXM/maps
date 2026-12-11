<?php

declare(strict_types=1);

namespace Klxm\Maps\Tests;

use Klxm\Maps\PmTiles\Extractor;
use Klxm\Maps\PmTiles\FileSource;
use Klxm\Maps\PmTiles\PmTiles;
use Klxm\Maps\PmTiles\Reader;
use Klxm\Maps\PmTiles\TileRanges;
use Klxm\Maps\PmTiles\Writer;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use RuntimeException;

final class PmTilesTest extends TestCase
{
    private string $tmp = '';

    protected function setUp(): void
    {
        $this->tmp = sys_get_temp_dir() . '/maps-pmtiles-test-' . bin2hex(random_bytes(4));
        mkdir($this->tmp);
    }

    protected function tearDown(): void
    {
        foreach (glob($this->tmp . '/{,.}*', GLOB_BRACE) ?: [] as $f) {
            if (is_file($f)) {
                unlink($f);
            }
        }
        foreach (glob($this->tmp . '/job/*') ?: [] as $f) {
            unlink($f);
        }
        @rmdir($this->tmp . '/job');
        @rmdir($this->tmp);
    }

    /** @return iterable<array{int}> */
    public static function varints(): iterable
    {
        foreach ([0, 1, 127, 128, 300, 16383, 16384, 2 ** 31, 2 ** 32 + 5, 140_373_647_025, PHP_INT_MAX] as $v) {
            yield [$v];
        }
    }

    #[DataProvider('varints')]
    public function testVarintRoundTrip(int $value): void
    {
        $buf = PmTiles::writeVarint($value);
        $pos = 0;
        self::assertSame($value, PmTiles::readVarint($buf, $pos));
        self::assertSame(\strlen($buf), $pos);
    }

    public function testVarintEncoding(): void
    {
        self::assertSame("\x00", PmTiles::writeVarint(0));
        self::assertSame("\xAC\x02", PmTiles::writeVarint(300));
        $pos = 0;
        $this->expectException(RuntimeException::class);
        PmTiles::readVarint("\x80", $pos);
    }

    public function testTileIdsOfTheSpec(): void
    {
        self::assertSame(0, PmTiles::zxyToTileId(0, 0, 0));
        self::assertSame(1, PmTiles::zxyToTileId(1, 0, 0));
        self::assertSame(2, PmTiles::zxyToTileId(1, 0, 1));
        self::assertSame(3, PmTiles::zxyToTileId(1, 1, 1));
        self::assertSame(4, PmTiles::zxyToTileId(1, 1, 0));
        self::assertSame(5, PmTiles::zxyToTileId(2, 0, 0));
        self::assertSame(19_078_479, PmTiles::zxyToTileId(12, 3423, 1763));
        self::assertSame([12, 3423, 1763], PmTiles::tileIdToZxy(19_078_479));
        // highest zoom of the spec
        $id = PmTiles::zxyToTileId(26, (1 << 26) - 1, (1 << 26) - 1);
        self::assertSame([26, (1 << 26) - 1, (1 << 26) - 1], PmTiles::tileIdToZxy($id));
    }

    public function testTileIdRoundTripAndHilbertOrder(): void
    {
        for ($z = 0; $z <= 6; ++$z) {
            $seen = [];
            $n = 1 << $z;
            for ($x = 0; $x < $n; ++$x) {
                for ($y = 0; $y < $n; ++$y) {
                    $id = PmTiles::zxyToTileId($z, $x, $y);
                    self::assertSame([$z, $x, $y], PmTiles::tileIdToZxy($id));
                    $seen[$id] = [$x, $y];
                    // a quadtree cell of level k is one contiguous interval (basis of TileRanges)
                    for ($k = 0; $k <= $z; ++$k) {
                        $local = $id - PmTiles::zoomBase($z);
                        self::assertSame(PmTiles::hilbertIndex($k, $x >> ($z - $k), $y >> ($z - $k)), intdiv($local, 1 << (2 * ($z - $k))));
                    }
                }
            }
            ksort($seen);
            self::assertSame(range(PmTiles::zoomBase($z), PmTiles::zoomBase($z + 1) - 1), array_keys($seen));
            // neighbours on the curve are neighbouring tiles
            $prev = null;
            foreach ($seen as $xy) {
                if (null !== $prev) {
                    self::assertSame(1, abs($xy[0] - $prev[0]) + abs($xy[1] - $prev[1]));
                }
                $prev = $xy;
            }
        }
    }

    public function testHeaderRoundTrip(): void
    {
        $h = [
            'root_offset' => 127, 'root_length' => 25, 'metadata_offset' => 152, 'metadata_length' => 30, 'leaf_offset' => 182,
            'leaf_length' => 0, 'data_offset' => 182, 'data_length' => 2 ** 33, 'addressed_tiles' => 12, 'tile_entries' => 7,
            'tile_contents' => 5, 'clustered' => true, 'internal_compression' => 2, 'tile_compression' => 2, 'tile_type' => 1,
            'min_zoom' => 0, 'max_zoom' => 14, 'min_lon' => -180.0, 'min_lat' => -85.0511287, 'max_lon' => 180.0, 'max_lat' => 85.0511287,
            'center_zoom' => 3, 'center_lon' => 6.77, 'center_lat' => 51.43,
        ];
        $bytes = PmTiles::serializeHeader($h);
        self::assertSame(PmTiles::HEADER_BYTES, \strlen($bytes));
        $back = PmTiles::parseHeader($bytes);
        foreach ($h as $k => $v) {
            if (\is_float($v)) {
                self::assertEqualsWithDelta($v, $back[$k], 1e-7, $k);
            } else {
                self::assertSame($v, $back[$k], $k);
            }
        }
    }

    public function testDirectoryRoundTrip(): void
    {
        $entries = [[0, 0, 100, 1], [1, 100, 50, 3], [5, 150, 20, 1], [6, 0, 100, 2], [1000, 170, 5, 0], [99_999_999_999, 175, 1, 1]];
        $buf = PmTiles::serializeDirectory($entries);
        self::assertSame($entries, PmTiles::deserializeDirectory($buf));
        self::assertSame($entries, PmTiles::deserializeDirectory(PmTiles::decompress(PmTiles::compress($buf, 2), 2)));

        self::assertSame([1, 100, 50, 3], PmTiles::findTile($entries, 3));
        self::assertNull(PmTiles::findTile($entries, 4));
        self::assertSame([1000, 170, 5, 0], PmTiles::findTile($entries, 5000), 'leaf pointer covers the ids after it');
    }

    public function testTileRangesMatchTheTilesOfTheBox(): void
    {
        $ranges = new TileRanges(6.5, 51.2, 7.1, 51.6, 0, 9);
        $expected = [];
        for ($z = 0; $z <= 9; ++$z) {
            [$x0, $y0] = PmTiles::lonLatToTile(6.5, 51.6, $z);
            [$x1, $y1] = PmTiles::lonLatToTile(7.1, 51.2, $z);
            for ($x = $x0; $x <= $x1; ++$x) {
                for ($y = $y0; $y <= $y1; ++$y) {
                    $expected[] = PmTiles::zxyToTileId($z, $x, $y);
                }
            }
        }
        sort($expected);
        $actual = [];
        foreach ($ranges->ranges as [$a, $b]) {
            array_push($actual, ...range($a, $b - 1));
        }
        self::assertSame($expected, $actual);
        self::assertSame(\count($expected), $ranges->count);
        self::assertTrue($ranges->overlaps(0, 1));
        self::assertFalse($ranges->overlaps(1, 2) && !\in_array(1, $expected, true));
        self::assertSame([[0, 1]], $ranges->intersect(0, 1));
    }

    public function testTileRangesStayCompactOnHighZoom(): void
    {
        $ranges = new TileRanges(6.0, 50.0, 7.5, 51.5, 15, 15);
        self::assertGreaterThan(20_000, $ranges->count);
        self::assertLessThan(5_000, \count($ranges->ranges));
    }

    /**
     * A source archive written by Writer (with leaf directories and run lengths), extracted by Extractor: every tile
     * inside the area must come back identical, tiles outside must be gone.
     */
    public function testWriteAndExtractRoundTrip(): void
    {
        $maxZoom = 7;
        $records = '';
        $data = '';
        $tiles = [];
        $ocean = 'ocean';
        $data .= $ocean;
        for ($z = 0; $z <= $maxZoom; ++$z) {
            $n = 1 << $z;
            $ids = [];
            for ($x = 0; $x < $n; ++$x) {
                for ($y = 0; $y < $n; ++$y) {
                    $ids[PmTiles::zxyToTileId($z, $x, $y)] = [$x, $y];
                }
            }
            ksort($ids);
            foreach ($ids as $id => [$x, $y]) {
                // the western hemisphere is "ocean": one shared tile, merged into runs
                if ($x < $n / 2 && $z > 1) {
                    $records .= Writer::record($id, 1, 0, \strlen($ocean));
                    continue;
                }
                $tile = "tile $z/$x/$y";
                $tiles["$z/$x/$y"] = $tile;
                $records .= Writer::record($id, 1, \strlen($data), \strlen($tile));
                $data .= $tile;
            }
        }
        file_put_contents($this->tmp . '/src.entries', $records);
        file_put_contents($this->tmp . '/src.data', $data);
        $counts = Writer::mergeRuns($this->tmp . '/src.entries', $this->tmp . '/src.merged');
        self::assertLessThan(\strlen($records) / Writer::RECORD_BYTES, $counts['entries'], 'runs were merged');
        self::assertSame(\strlen($records) / Writer::RECORD_BYTES, $counts['addressed']);

        $header = ['tile_contents' => \count($tiles) + 1, 'tile_compression' => 1, 'tile_type' => 1, 'min_zoom' => 0, 'max_zoom' => $maxZoom,
            'min_lon' => -180.0, 'min_lat' => -85.0, 'max_lon' => 180.0, 'max_lat' => 85.0, 'center_zoom' => 0, 'center_lon' => 0.0, 'center_lat' => 0.0];
        Writer::write($this->tmp . '/src.merged', $counts['entries'], $counts['addressed'], $this->tmp . '/src.data', $header, '{"name":"test"}', $this->tmp . '/src.pmtiles');

        $reader = new Reader(new FileSource($this->tmp . '/src.pmtiles'));
        self::assertSame('test', $reader->metadata()['name']);
        self::assertSame('tile 7/100/40', $reader->tile(7, 100, 40));
        self::assertSame('ocean', $reader->tile(7, 3, 40));

        // force leaf directories: many entries
        self::assertGreaterThan(0, $reader->header['root_length']);

        $job = Extractor::create($this->tmp . '/job', [
            'name' => 'part', 'source' => $this->tmp . '/src.pmtiles', 'target' => $this->tmp . '/part.pmtiles',
            'bbox' => [-20.0, 30.0, 40.0, 60.0], 'min_zoom' => 0, 'max_zoom' => 6, 'max_bytes' => 10_000_000,
        ]);
        $job->step(30);
        self::assertSame('review', $job->phase(), (string) $job->state()['message']);
        $job->confirm();
        $job->step(30);
        self::assertSame('done', $job->phase(), (string) $job->state()['message']);

        $part = new Reader(new FileSource($this->tmp . '/part.pmtiles'));
        self::assertSame(6, $part->header['max_zoom']);
        self::assertTrue($part->header['clustered']);
        $ranges = new TileRanges(-20.0, 30.0, 40.0, 60.0, 0, 6);
        for ($z = 0; $z <= 7; ++$z) {
            $n = 1 << $z;
            for ($x = 0; $x < $n; ++$x) {
                for ($y = 0; $y < $n; ++$y) {
                    $id = PmTiles::zxyToTileId($z, $x, $y);
                    $inside = $z <= 6 && $ranges->overlaps($id, $id + 1);
                    $expected = $inside ? ($tiles["$z/$x/$y"] ?? 'ocean') : null;
                    self::assertSame($expected, $part->tile($z, $x, $y), "$z/$x/$y");
                }
            }
        }
        self::assertSame('part.pmtiles', basename((string) $job->state()['target']));
        self::assertFileDoesNotExist($this->tmp . '/job/data.bin');
    }

    public function testLeafDirectoriesForManyEntries(): void
    {
        $records = '';
        $data = '';
        $z = 9;
        for ($id = PmTiles::zoomBase($z); $id < PmTiles::zoomBase($z + 1); ++$id) {
            $tile = 't' . $id;
            $records .= Writer::record($id, 1, \strlen($data), \strlen($tile));
            $data .= $tile;
        }
        file_put_contents($this->tmp . '/e', $records);
        file_put_contents($this->tmp . '/d', $data);
        $counts = Writer::mergeRuns($this->tmp . '/e', $this->tmp . '/m');
        self::assertSame(1 << 18, $counts['entries']);
        Writer::write($this->tmp . '/m', $counts['entries'], $counts['addressed'], $this->tmp . '/d', ['tile_contents' => 1 << 18, 'tile_compression' => 1,
            'tile_type' => 1, 'min_zoom' => $z, 'max_zoom' => $z, 'min_lon' => -180.0, 'min_lat' => -85.0, 'max_lon' => 180.0, 'max_lat' => 85.0,
            'center_zoom' => $z, 'center_lon' => 0.0, 'center_lat' => 0.0], '{}', $this->tmp . '/a.pmtiles');
        $reader = new Reader(new FileSource($this->tmp . '/a.pmtiles'));
        self::assertGreaterThan(0, $reader->header['leaf_length']);
        self::assertLessThanOrEqual(PmTiles::ROOT_BYTES - PmTiles::HEADER_BYTES, $reader->header['root_length']);
        $id = PmTiles::zxyToTileId($z, 300, 77);
        self::assertSame('t' . $id, $reader->tile($z, 300, 77));
    }

    public function testExtractRefusesHugeAreasAndChecksTheSize(): void
    {
        try {
            Extractor::create($this->tmp . '/job', ['name' => 'x', 'source' => '/nope', 'target' => $this->tmp . '/x.pmtiles',
                'bbox' => [-180.0, -85.0, 180.0, 85.0], 'min_zoom' => 0, 'max_zoom' => 14, 'max_bytes' => 1]);
            self::fail('expected an exception');
        } catch (RuntimeException $e) {
            self::assertStringContainsString('too many tiles', $e->getMessage());
        }
        $job = Extractor::create($this->tmp . '/job', ['name' => 'x', 'source' => $this->tmp . '/missing.pmtiles', 'target' => $this->tmp . '/x.pmtiles',
            'bbox' => [6.0, 50.0, 7.0, 51.0], 'min_zoom' => 0, 'max_zoom' => 5, 'max_bytes' => 1]);
        $job->step(5);
        self::assertSame('error', $job->phase());
    }
}
