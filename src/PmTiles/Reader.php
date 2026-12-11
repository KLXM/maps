<?php

namespace Klxm\Maps\PmTiles;

use function json_decode;

/** Reads single tiles and the metadata of a PMTiles archive (info pages, tests) */
final class Reader
{
    /** @var array<string, mixed> */
    public readonly array $header;

    /** @var list<array{0: int, 1: int, 2: int, 3: int}> */
    private array $root;

    public function __construct(
        private readonly Source $source,
    ) {
        $head = $source->read(0, PmTiles::ROOT_BYTES);
        $h = PmTiles::parseHeader($head);
        $this->header = $h;
        $raw = $h['root_offset'] + $h['root_length'] <= \strlen($head) ? substr($head, $h['root_offset'], $h['root_length']) : $source->read($h['root_offset'], $h['root_length']);
        $this->root = PmTiles::deserializeDirectory(PmTiles::decompress($raw, $h['internal_compression']));
    }

    /** @return array<string, mixed> */
    public function metadata(): array
    {
        $h = $this->header;
        if (0 === $h['metadata_length']) {
            return [];
        }
        $data = json_decode(PmTiles::decompress($this->source->read($h['metadata_offset'], $h['metadata_length']), $h['internal_compression']), true);

        return \is_array($data) ? $data : [];
    }

    /** Raw (possibly compressed) tile data, null when the archive has no such tile */
    public function tile(int $z, int $x, int $y): ?string
    {
        $id = PmTiles::zxyToTileId($z, $x, $y);
        $entries = $this->root;
        for ($depth = 0; $depth < 5; ++$depth) {
            $e = PmTiles::findTile($entries, $id);
            if (null === $e) {
                return null;
            }
            if ($e[3] > 0) {
                return $this->source->read($this->header['data_offset'] + $e[1], $e[2]);
            }
            $raw = $this->source->read($this->header['leaf_offset'] + $e[1], $e[2]);
            $entries = PmTiles::deserializeDirectory(PmTiles::decompress($raw, $this->header['internal_compression']));
        }

        return null;
    }
}
