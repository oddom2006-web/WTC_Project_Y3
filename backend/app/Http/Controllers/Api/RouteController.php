<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\RoutingService;
use Illuminate\Http\Request;

class RouteController extends Controller
{
    // GET /api/route?from=lat,lng&to=lat,lng
    // Thin proxy to the routing server (see RoutingService): keeps the provider
    // swappable, avoids browser CORS problems, and caches answers briefly so ten
    // people watching the same driver cost one routing request, not ten.
    public function show(Request $request, RoutingService $routing)
    {
        $rule = ['required', 'regex:/^-?\d{1,3}(\.\d+)?,-?\d{1,3}(\.\d+)?$/'];
        $data = $request->validate(['from' => $rule, 'to' => $rule]);

        [$fromLat, $fromLng] = array_map('floatval', explode(',', $data['from']));
        [$toLat, $toLng]     = array_map('floatval', explode(',', $data['to']));

        foreach ([[$fromLat, $toLat], [$fromLng, $toLng]] as $i => $pair) {
            $max = $i === 0 ? 90 : 180;
            foreach ($pair as $v) {
                abort_if(abs($v) > $max, 422, 'Coordinates out of range.');
            }
        }

        $route = $routing->route($fromLat, $fromLng, $toLat, $toLng);

        if (! $route) {
            return response()->json(['message' => 'Routing service unavailable.'], 502);
        }

        return response()->json($route);
    }
}
