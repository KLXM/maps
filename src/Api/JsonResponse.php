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
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        foreach ($headers + ['Cache-Control' => 'no-store'] as $name => $value) {
            header($name . ': ' . $value);
        }
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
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
