<?php

namespace Klxm\Maps\Api;

use Redaxo\Core\Http\Response;

/** JSON answer of the endpoints, then exit */
final class JsonResponse
{
    /** @param array<string, string> $headers */
    public static function send(mixed $data, int $status = 200, array $headers = []): never
    {
        Response::cleanOutputBuffers();
        http_response_code($status);
        if ($status >= 400) {
            header_remove('ETag');   // set by etag() before the error was known
        }
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        foreach ($headers + ['Cache-Control' => 'no-store'] as $name => $value) {
            header($name . ': ' . $value);
        }
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    /**
     * ETag of the core (`Response::sendEtag()`: weak comparison, lists, 304 and exit): the headers are sent before, so
     * that a 304 carries them as well (Cache-Control …).
     *
     * @param string $key unquoted, the core quotes it
     * @param array<string, string> $headers
     */
    public static function etag(string $key, array $headers = []): void
    {
        foreach ($headers as $name => $value) {
            header($name . ': ' . $value);
        }
        Response::sendEtag($key);
    }

    /** @param array<string, string> $headers */
    public static function notModified(array $headers = []): never
    {
        Response::cleanOutputBuffers();
        http_response_code(304);
        foreach ($headers as $name => $value) {
            header($name . ': ' . $value);
        }
        exit;
    }
}
