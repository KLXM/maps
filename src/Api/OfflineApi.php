<?php

namespace Klxm\Maps\Api;

use Klxm\Maps\Offline;
use Klxm\Maps\PmTiles\Extractor;
use Override;
use Redaxo\Core\ApiFunction\ApiFunction;
use Redaxo\Core\ApiFunction\AsApiFunction;
use Redaxo\Core\ApiFunction\Result;
use Redaxo\Core\Core;
use Redaxo\Core\Http\Request;
use Redaxo\Core\Security\CsrfToken;
use Redaxo\Core\Translation\I18n;
use Throwable;

/**
 * Extract assistant of the page maps/offline (admins only, CSRF token of this api function). POST action=
 *   start   name, source (URL of a build or "local:<archive>"), west/south/east/north, min_zoom, max_zoom
 *   step    a few seconds of work (planning or download), then the status
 *   confirm start the download after the size check
 *   cancel  stop and remove the work files
 *   status  the status only
 * Answer: the job status (Offline::jobStatus()).
 */
#[AsApiFunction('maps_offline')]
final class OfflineApi extends ApiFunction
{
    protected bool $published = false;
    protected bool $requiresCsrfProtection = false;

    #[Override]
    public function execute(): Result
    {
        $user = Core::getUser();
        if (null === $user || !$user->admin) {
            JsonResponse::send(['error' => 'Forbidden'], 403);
        }
        if (!CsrfToken::factory(self::class)->isValid()) {
            JsonResponse::send(['error' => 'CSRF token invalid'], 403);
        }
        // the session must not block other backend requests during long steps
        if (PHP_SESSION_ACTIVE === session_status()) {
            session_write_close();
        }
        @set_time_limit(120);
        @ignore_user_abort(true);

        @mkdir(Offline::dir(), 0o777, true);
        $lock = fopen(Offline::jobDir() . '.lock', 'c');
        if (false === $lock || !flock($lock, LOCK_EX | LOCK_NB)) {
            JsonResponse::send(['busy' => true] + Offline::jobStatus(Offline::job()));
        }

        try {
            $job = Offline::job();
            switch (Request::post('action', 'string', 'status')) {
                case 'start':
                    if (null !== $job && $job->running()) {
                        JsonResponse::send(['error' => I18n::rawMsg('maps_offline_job_running')] + Offline::jobStatus($job), 409);
                    }
                    $job = Extractor::create(Offline::jobDir(), self::options());
                    $job->step(5);
                    break;
                case 'step':
                    $job?->step(8);
                    break;
                case 'confirm':
                    $job?->confirm();
                    $job?->step(5);
                    break;
                case 'cancel':
                    $job?->cancel();
                    break;
            }
            JsonResponse::send(Offline::jobStatus($job));
        } catch (Throwable $e) {
            JsonResponse::send(['error' => $e->getMessage()] + Offline::jobStatus(Offline::job()), 400);
        }
    }

    /** @return array{name: string, source: string, target: string, bbox: array{0: float, 1: float, 2: float, 3: float}, min_zoom: int, max_zoom: int, max_bytes: int} */
    private static function options(): array
    {
        $name = Request::post('name', 'string', '');
        if (!Offline::validName($name)) {
            throw new \RuntimeException(I18n::rawMsg('maps_offline_invalid_name'));
        }
        $source = trim(Request::post('source', 'string', ''));
        if (str_starts_with($source, 'local:')) {
            $local = substr($source, 6);
            if (!Offline::exists($local) || $local === $name) {
                throw new \RuntimeException(I18n::rawMsg('maps_offline_invalid_source'));
            }
            $source = Offline::path($local);
        } elseif (1 !== preg_match('~^https://[^/\s?#@]+/\S+\.pmtiles$~i', $source)) {
            throw new \RuntimeException(I18n::rawMsg('maps_offline_invalid_source'));
        }
        $bbox = [];
        foreach (['west' => 180.0, 'south' => 85.0511, 'east' => 180.0, 'north' => 85.0511] as $k => $limit) {
            $v = Request::post($k, 'string', '');
            if (!is_numeric($v) || abs((float) $v) > $limit) {
                throw new \RuntimeException(I18n::rawMsg('maps_offline_invalid_bbox'));
            }
            $bbox[] = (float) $v;
        }
        if ($bbox[0] >= $bbox[2] || $bbox[1] >= $bbox[3]) {
            throw new \RuntimeException(I18n::rawMsg('maps_offline_invalid_bbox'));
        }
        $min = max(0, min(15, Request::post('min_zoom', 'int', 0)));
        $max = max($min, min(16, Request::post('max_zoom', 'int', 14)));

        return ['name' => $name, 'source' => $source, 'target' => Offline::path($name), 'bbox' => [$bbox[0], $bbox[1], $bbox[2], $bbox[3]],
            'min_zoom' => $min, 'max_zoom' => $max, 'max_bytes' => Offline::maxBytes()];
    }
}
