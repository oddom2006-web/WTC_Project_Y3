<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;

class TrackingController extends Controller
{
    // GET /api/track/{trackingId}  — PUBLIC (no login). Returns only non-personal fields.
    public function showTrackingId(string $trackingId)
    {
        $order = Order::where('tracking_id', strtoupper(trim($trackingId)))->first();

        if (!$order) {
            return response()->json(['message' => 'Not found'], 404);
        }

        $o = $order->toApiArray();

        return response()->json([
            'trackingId'     => $o['trackingId'],
            'status'         => $o['status'],
            'branch'         => $o['branch'] ?? '',
            'receiverBranch' => $o['receiverBranch'],
            'serviceType'    => $o['serviceType'],
            'packageType'    => $o['packageType'],
            'weight'         => $o['weight'],
            'createdAt'      => $o['createdAt'],
            'updatedAt'      => $o['updatedAt'],
            'scheduledDispatchAt' => $o['scheduledDispatchAt'] ?? null,
            // status + time only: history notes contain driver names
            'history'        => collect($o['history'])
                ->map(fn ($h) => ['status' => $h['status'], 'time' => $h['time']])
                ->values(),
        ]);
    }
}