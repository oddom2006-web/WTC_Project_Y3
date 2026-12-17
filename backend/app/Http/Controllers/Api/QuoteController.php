<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\PricingService;
use Illuminate\Http\Request;

class QuoteController extends Controller
{
    // POST /api/quote — price preview for the order form (the real price is
    // always recomputed by the server when the order is created).
    //   direct       : fromLat/fromLng (pickup pin) + toLat/toLng (delivery pin)
    //   consolidated : branch (drop-off) + receiverBranch, by name
    public function show(Request $request, PricingService $pricing)
    {
        $d = $request->validate([
            'serviceType'    => ['required', 'in:direct,consolidated'],
            'weight'         => ['required', 'numeric', 'min:0', 'max:1000'],
            'fromLat'        => ['nullable', 'numeric', 'between:-90,90'],
            'fromLng'        => ['nullable', 'numeric', 'between:-180,180'],
            'toLat'          => ['nullable', 'numeric', 'between:-90,90'],
            'toLng'          => ['nullable', 'numeric', 'between:-180,180'],
            'branch'         => ['nullable', 'string', 'max:255'],
            'receiverBranch' => ['nullable', 'string', 'max:255'],
        ]);

        if ($d['serviceType'] === 'consolidated') {
            $from = $pricing->pointForBranch($d['branch'] ?? null);
            $to   = $pricing->pointForBranch($d['receiverBranch'] ?? null);
        } else {
            $from = isset($d['fromLat'], $d['fromLng']) ? ['lat' => (float) $d['fromLat'], 'lng' => (float) $d['fromLng']] : null;
            $to   = isset($d['toLat'], $d['toLng'])     ? ['lat' => (float) $d['toLat'],   'lng' => (float) $d['toLng']]   : null;
        }

        return response()->json($pricing->quote($d['serviceType'], (float) $d['weight'], $from, $to));
    }
}
