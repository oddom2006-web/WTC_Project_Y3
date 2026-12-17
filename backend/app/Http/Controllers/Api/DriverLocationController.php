<?php

namespace App\Http\Controllers\Api;

use App\Events\DriverLocationUpdated;
use App\Events\DriverMoved;
use App\Http\Controllers\Controller;
use App\Models\DriverLocation;
use App\Models\Order;
use App\Models\User;
use Illuminate\Http\Request;

class DriverLocationController extends Controller
{
    // POST /api/driver/location — the driver's browser calls this every few
    // seconds (via navigator.geolocation.watchPosition) while a delivery is active.
    public function store(Request $request)
    {
        $data = $request->validate([
            'lat'     => ['required', 'numeric', 'between:-90,90'],
            'lng'     => ['required', 'numeric', 'between:-180,180'],
            'heading' => ['nullable', 'numeric'],
            'speed'   => ['nullable', 'numeric'],
        ]);

        $driverId = $request->user()->id;
        // Always bump updated_at, even if the driver hasn't moved — that timestamp is
        // the "last seen" the admin map uses to decide online/offline.
        $location = DriverLocation::firstOrNew(['driver_id' => $driverId]);
        $location->fill($data);
        $location->updated_at = now();
        $location->save();

        // A driver can be mid-delivery on more than one order at once — push
        // to every one of their currently-active orders, not just the first.
        $active = Order::where('driver_uid', $driverId)
            ->whereNotIn('status', ['pending', 'approved', 'delivered', 'failed', 'rejected'])
            ->without('history')
            ->get(['order_id']);

        $active->each(fn (Order $order) => broadcast(new DriverLocationUpdated(
            $order->order_id,
            $location->lat,
            $location->lng,
            $location->heading,
            $location->updated_at->toISOString(),
        )));

        // …and to the staff-only channel, so the admin live map moves too.
        broadcast(new DriverMoved(
            (string) $driverId,
            $request->user()->username,
            $location->lat,
            $location->lng,
            $location->heading,
            $location->updated_at->toISOString(),
            $active->pluck('order_id')->all(),
        ));

        return response()->json(['message' => 'ok']);
    }

    // GET /api/driver-locations — every driver with their last known position and
    // the orders they are currently carrying (admin/employee only, see routes/api.php).
    public function index()
    {
        $locations = DriverLocation::all()->keyBy('driver_id');
        $drivers   = User::where('role', 'driver')->orderBy('username')->get();

        $orders = Order::whereIn('driver_uid', $drivers->pluck('id'))
            ->whereNotIn('status', ['pending', 'approved', 'delivered', 'failed', 'rejected'])
            ->without('history')
            ->get()
            ->groupBy('driver_uid');

        return response()->json([
            'drivers' => $drivers->map(function (User $u) use ($locations, $orders) {
                $loc = $locations->get($u->id);

                return [
                    'uid'       => (string) $u->id,
                    'username'  => $u->username,
                    'branch'    => $u->branch,
                    'status'    => $u->status,
                    'lat'       => $loc?->lat,
                    'lng'       => $loc?->lng,
                    'heading'   => $loc?->heading,
                    'updatedAt' => $loc?->updated_at?->toISOString(),
                    'orders'    => ($orders->get($u->id) ?? collect())->map(fn (Order $o) => [
                        'orderId'      => $o->order_id,
                        'status'       => $o->status,
                        'receiverName' => $o->receiver_name,
                        'address'      => $o->address,
                        'pickupLat'    => $o->pickup_lat,
                        'pickupLng'    => $o->pickup_lng,
                        'destLat'      => $o->dest_lat,
                        'destLng'      => $o->dest_lng,
                    ])->values(),
                ];
            })->values(),
        ]);
    }

    // GET /api/orders/{orderId}/location — initial marker position, so the
    // map has something to show before the first WebSocket push arrives.
    public function show(string $orderId)
    {
        $order = Order::where('order_id', $orderId)->firstOrFail();
        $this->authorize('view', $order);

        // Privacy: a driver's position is only shared while THIS order is actually in
        // progress — never before it is assigned, and never again once it is finished.
        if (! in_array($order->status, ['assigned', 'pickedup', 'transit', 'arrived', 'outfordelivery'], true)) {
            return response()->json(['location' => null]);
        }

        $location = $order->driver_uid
            ? DriverLocation::where('driver_id', $order->driver_uid)->first()
            : null;

        return response()->json([
            'location' => $location ? [
                'lat'       => $location->lat,
                'lng'       => $location->lng,
                'heading'   => $location->heading,
                'updatedAt' => $location->updated_at->toISOString(),
            ] : null,
        ]);
    }
}
