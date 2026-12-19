<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DriverLocation;
use App\Models\Order;
use App\Services\RoutingService;
use Illuminate\Http\JsonResponse;

/**
 * "Where is my parcel?" for people WITHOUT an account (the receiver, a friend…). The tracking ID works like
 * a secret link, so anyone holding it may follow the parcel — and only follow it:
 *   - never names, phone numbers, addresses, prices or payment details,
 *   - the timeline shows statuses and times only (history notes can mention people and money),
 *   - the live position of the driver is shown only while the parcel is on the move, only if it is fresh,
 *     and the delivery address itself is never revealed (just "about N minutes away").
 */
class PublicTrackingController extends Controller
{
    /** Statuses in which the driver's position may be shared. */
    private const LIVE_STATUSES = ['pickedup', 'transit', 'outfordelivery'];

    /** A GPS fix older than this is treated as "no signal" and not shown. */
    private const FRESH_MINUTES = 5;

    // GET /api/track/{trackingId}
    public function show(string $trackingId): JsonResponse
    {
        $order = $this->find($trackingId);

        // The very first status of each stretch only: "approved" noted three times (payment, assignment…)
        // is still just one step for the person watching.
        $history = [];
        $last    = null;
        foreach ($order->history as $h) {
            if ($h->status === $last) {
                continue;
            }
            $last      = $h->status;
            $history[] = ['status' => $h->status, 'time' => $h->time?->toISOString()];
        }

        return response()->json(['tracking' => [
            'trackingId'     => $order->tracking_id,
            'status'         => $order->status,
            'serviceType'    => $order->service_type,
            'branch'         => $order->branch,
            'receiverBranch' => $order->receiver_branch,
            'createdAt'      => $order->created_at?->toISOString(),
            'updatedAt'      => $order->updated_at?->toISOString(),
            'history'        => $history,
            'liveAvailable'  => $this->liveAllowed($order),
        ]])->header('Cache-Control', 'no-store');
    }

    // GET /api/track/{trackingId}/live  — polled every few seconds by the tracking page
    public function live(string $trackingId, RoutingService $routing): JsonResponse
    {
        $order = $this->find($trackingId);

        if (! $this->liveAllowed($order)) {
            return response()->json(['live' => false])->header('Cache-Control', 'no-store');
        }

        $location = DriverLocation::where('driver_id', $order->driver_uid)->first();
        if (! $location || $location->updated_at->lt(now()->subMinutes(self::FRESH_MINUTES))) {
            return response()->json(['live' => false])->header('Cache-Control', 'no-store');
        }

        $out = [
            'live'      => true,
            'lat'       => round((float) $location->lat, 5),
            'lng'       => round((float) $location->lng, 5),
            'updatedAt' => $location->updated_at->toISOString(),
        ];

        // How far away, without telling where "there" is
        if ($order->dest_lat !== null && $order->dest_lng !== null) {
            $route = $routing->route((float) $location->lat, (float) $location->lng, (float) $order->dest_lat, (float) $order->dest_lng);
            if ($route) {
                $out['etaMinutes'] = max(1, (int) round($route['etaS'] / 60));
                $out['distanceKm'] = round($route['distanceM'] / 1000, 1);
            }
        }

        return response()->json($out)->header('Cache-Control', 'no-store');
    }

    /** Same answer for "never existed" and "badly typed": nothing to learn by guessing. */
    private function find(string $trackingId): Order
    {
        abort_unless(preg_match('/^[A-Za-z0-9\-]{6,40}$/', $trackingId) === 1, 404);

        return Order::where('tracking_id', strtoupper($trackingId))->firstOr(fn () => abort(404));
    }

    /**
     * Live position only for the parcel's journey, and only for tracking IDs that cannot be guessed
     * (TRK- + 10 random characters, used for every new order). Older, guessable IDs still get the
     * progress timeline, but never the driver's position.
     */
    private function liveAllowed(Order $order): bool
    {
        return in_array($order->status, self::LIVE_STATUSES, true)
            && $order->driver_uid !== null
            && preg_match('/^TRK-[A-HJ-NP-Z2-9]{10}$/', (string) $order->tracking_id) === 1;
    }
}
