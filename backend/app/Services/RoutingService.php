<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

/**
 * Road routing through an OSRM server (see config/routing.php) — used by the
 * live-map /route endpoint and by price quotes.
 */
class RoutingService
{
    /**
     * @return array{distanceM:int,durationS:int,etaS:int,geometry:array}|null  null if the routing server is unreachable
     */
    public function route(float $fromLat, float $fromLng, float $toLat, float $toLng, int $cacheSeconds = 15): ?array
    {
        $key = sprintf('route:%.4f,%.4f:%.5f,%.5f:t%d', $fromLat, $fromLng, $toLat, $toLng, $cacheSeconds);

        return Cache::remember($key, $cacheSeconds, fn () => $this->fetch($fromLat, $fromLng, $toLat, $toLng));
    }

    private function fetch(float $fromLat, float $fromLng, float $toLat, float $toLng): ?array
    {
        // OSRM wants lng,lat order
        $url = rtrim(config('routing.url'), '/')."/route/v1/driving/{$fromLng},{$fromLat};{$toLng},{$toLat}";

        try {
            $res = Http::timeout(config('routing.timeout'))
                ->acceptJson()
                ->get($url, ['overview' => 'full', 'geometries' => 'geojson', 'steps' => 'false']);
        } catch (\Throwable $e) {
            return null;
        }

        if (! $res->ok() || $res->json('code') !== 'Ok' || empty($res->json('routes.0'))) {
            return null;
        }

        $r      = $res->json('routes.0');
        $coords = $r['geometry']['coordinates'] ?? [];

        // Keep the payload small on long routes: at most ~600 points
        $step = max(1, (int) ceil(count($coords) / 600));
        $line = [];
        foreach ($coords as $i => $c) {
            if ($i % $step === 0 || $i === count($coords) - 1) {
                $line[] = [$c[1], $c[0]]; // back to lat,lng for Leaflet
            }
        }

        return [
            'distanceM' => (int) round($r['distance']),
            'durationS' => (int) round($r['duration']),
            'etaS'      => (int) round($r['duration'] * config('routing.eta_factor')),
            'geometry'  => $line,
        ];
    }
}
