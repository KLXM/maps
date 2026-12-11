<?php

namespace Klxm\Maps\PmTiles;

use Override;
use RuntimeException;

use function fclose;
use function fopen;
use function fread;
use function fseek;
use function is_resource;
use function strlen;

/** PMTiles archive in a local file */
final class FileSource implements Source
{
    /** @var resource|null */
    private $handle;

    public function __construct(
        public readonly string $path,
    ) {}

    #[Override]
    public function read(int $offset, int $length): string
    {
        if (null === $this->handle) {
            $handle = @fopen($this->path, 'r');
            if (!is_resource($handle)) {
                throw new RuntimeException('PMTiles: cannot open ' . basename($this->path));
            }
            $this->handle = $handle;
        }
        if (0 !== fseek($this->handle, $offset)) {
            throw new RuntimeException('PMTiles: cannot seek in ' . basename($this->path));
        }
        $out = '';
        while (strlen($out) < $length) {
            $chunk = fread($this->handle, min(1 << 20, $length - strlen($out)));
            if (false === $chunk || '' === $chunk) {
                break;
            }
            $out .= $chunk;
        }

        return $out;
    }

    #[Override]
    public function describe(): string
    {
        return basename($this->path);
    }

    public function __destruct()
    {
        if (is_resource($this->handle)) {
            fclose($this->handle);
        }
    }
}
