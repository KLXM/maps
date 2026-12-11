<?php

namespace Klxm\Maps\PmTiles;

/** Byte source of a PMTiles archive (local file or HTTP range requests) */
interface Source
{
    /** Exactly $length bytes from $offset (fewer only at the end of the archive) */
    public function read(int $offset, int $length): string;

    /** Human readable origin (URL or file name) */
    public function describe(): string;
}
