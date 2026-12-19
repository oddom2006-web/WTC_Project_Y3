<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Order;
use App\Models\OrderHistory;
use App\Models\User;
use App\Services\Payments\PaymentException;
use App\Services\Payments\PaymentService;
use App\Services\PricingService;
use App\Support\OrderAccess;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Carbon;

class OrderController extends Controller
{
    // GET /api/orders?assignedDriver=&customerId=&status=
    // The original app fetched ALL orders and filtered client-side with a JS
    // predicate; we keep that working (frontend can still filter locally) but
    // also accept these query params so drivers/customers don't have to pull
    // every row in the table.
    public function index(Request $request)
    {
        $this->authorize('viewAny', Order::class);

        // Only the orders THIS person may see (admin: all · customer: own · driver: assigned · employee: own branch)
        $query = OrderAccess::scope(Order::query(), $request->user())->latest('created_at');

        if ($request->filled('assignedDriver')) {
            $query->where('assigned_driver', $request->string('assignedDriver'));
        }
        if ($request->filled('customerId')) {
            $query->where('customer_id', $request->string('customerId'));
        }
        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        return response()->json([
            'orders' => $query->get()->map(fn (Order $o) => $o->toApiArray()),
        ]);
    }

    // GET /api/orders/{order_id}  — accepts either the public order_id ("DOM-...")
    // or the tracking_id ("TRK-...") — the customer-facing track box searches by either.
    public function show(Request $request, string $orderId)
    {
        $order = Order::where('order_id', $orderId)
            ->orWhere('tracking_id', $orderId)
            ->firstOrFail();

        if (OrderAccess::canView($request->user(), $order)) {
            return response()->json(['order' => $order->toApiArray()]);
        }

        // Not part of this order, but knows its tracking code (a receiver, a friend…): they may follow its
        // progress — and only that. No names, phone numbers, addresses, prices or driver details.
        if ($order->tracking_id === $orderId) {
            return response()->json(['order' => $this->trackingView($order)]);
        }

        abort(404); // don't even confirm that the order exists
    }

    /** What an outsider with the tracking code may see. */
    private function trackingView(Order $o): array
    {
        return [
            'orderId'       => $o->tracking_id,
            'trackingId'    => $o->tracking_id,
            'customerId'    => null,
            'customerName'  => '',
            'senderName'    => '',
            'receiverName'  => '',
            'phone'         => '',
            'address'       => '',
            'packageType'   => '',
            'weight'        => 0,
            'branch'        => $o->branch,
            'receiverBranch'=> $o->receiver_branch,
            'assignedDriver'=> null,
            'driverName'    => null,
            'driverUid'     => null,
            'status'        => $o->status,
            'serviceType'   => $o->service_type,
            'createdAt'     => $o->created_at?->toISOString(),
            'updatedAt'     => $o->updated_at?->toISOString(),
            'history'       => $o->history->map(fn ($h) => [
                'status' => $h->status,
                'time'   => $h->time?->toISOString(),
                'note'   => '',
            ])->values(),
        ];
    }

    // POST /api/orders  — replaces createOrder() + genOrderId()
    // Order/tracking ids are generated server-side to avoid client-side collisions.
    public function store(Request $request, PricingService $pricing, PaymentService $payments)
    {
        $this->authorize('create', Order::class);

        $data = $request->validate([
            'customerId'     => ['nullable', Rule::exists('users', 'id')->where('role', 'customer')],
            'customerName'   => ['required', 'string', 'max:255'],
            'customerPhone'  => ['nullable', 'string', 'max:50'],
            'senderName'     => ['required', 'string', 'max:255'],
            'receiverName'   => ['required', 'string', 'max:255'],
            'phone'          => ['required', 'string', 'max:50'],
            'address'        => ['nullable', 'string', 'max:255'],
            'pickupLat'      => ['nullable', 'numeric', 'between:-90,90'],
            'pickupLng'      => ['nullable', 'numeric', 'between:-180,180'],
            'destLat'        => ['nullable', 'numeric', 'between:-90,90'],
            'destLng'        => ['nullable', 'numeric', 'between:-180,180'],
            'packageType'    => ['required', 'string', 'max:255'],
            'weight'         => ['required', 'numeric', 'min:0', 'max:1000'],
            'branch'         => ['nullable', 'string', 'max:255'],
            'receiverBranch' => ['nullable', 'string', 'max:255'],
            'paymentMethod'  => ['nullable', 'in:cod,qr,card,khqr,aba'],
            'paymentStatus'  => ['nullable', 'in:unpaid,paid'],   // only honoured for staff — see below
            'serviceType'    => ['nullable', 'in:direct,consolidated'],
            'createdByRole'  => ['nullable', 'in:customer,employee'],
            // NOTE: price / distanceKm from the browser are deliberately NOT accepted —
            // the server decides the price (see PricingService).
        ]);

        $by = $request->user();

        // Who is this order for? A customer can only order for themselves. Staff may order for a customer
        // or for a walk-in guest (no account).
        if ($by->isCustomer()) {
            $data['customerId']    = $by->id;
            $data['createdByRole'] = 'customer';
            unset($data['paymentStatus']);
        } else {
            $data['createdByRole'] = 'employee';
        }

        // A branch employee only creates orders for their own branch.
        if ($by->isEmployee() && filled($by->branch) && filled($data['branch'] ?? null) && $data['branch'] !== $by->branch) {
            throw ValidationException::withMessages(['branch' => 'You can only create orders for your own branch ('.$by->branch.').']);
        }

        $type    = $data['serviceType'] ?? 'direct';
        $branch  = $data['branch'] ?? null;
        $rBranch = $data['receiverBranch'] ?? null;

        // ── Branch drop-off: both branches are required and must exist ─────────────
        if ($type === 'consolidated') {
            if (! $branch || ! $rBranch) {
                throw ValidationException::withMessages(['branch' => 'Choose the drop-off branch and the receiver branch.']);
            }
            foreach (['branch' => $branch, 'receiverBranch' => $rBranch] as $field => $name) {
                if (! Branch::where('name', $name)->exists()) {
                    throw ValidationException::withMessages([$field => "Unknown branch: {$name}."]);
                }
            }
        }

        $point = fn ($lat, $lng) => ($lat !== null && $lng !== null)
            ? ['lat' => (float) $lat, 'lng' => (float) $lng]
            : null;

        $branchFrom = $pricing->pointForBranch($branch);
        $branchTo   = $pricing->pointForBranch($rBranch);

        // Where the parcel starts and ends on the map: the customer's pins win,
        // otherwise the chosen branches.
        $pickup = $point($data['pickupLat'] ?? null, $data['pickupLng'] ?? null) ?? $branchFrom;
        $dest   = $point($data['destLat'] ?? null, $data['destLng'] ?? null) ?? $branchTo;

        if ($type === 'direct') {
            if (blank($data['address'] ?? null)) {
                throw ValidationException::withMessages(['address' => 'Delivery address is required for direct delivery.']);
            }
            // Customers pin the map instead of picking branches, but branch dashboards
            // still need a branch on every order — attach the nearest one to each end.
            $branch  ??= $pricing->nearestBranchName($pickup);
            $rBranch ??= $pricing->nearestBranchName($dest);

            $priceFrom = $pickup;      // sender's pin -> receiver's pin
            $priceTo   = $dest;
        } else {
            $priceFrom = $branchFrom;  // drop-off branch -> receiver branch
            $priceTo   = $branchTo;
        }

        $quote = $pricing->quote($type, (float) $data['weight'], $priceFrom, $priceTo);

        [$publicId, $trackingId] = $this->genOrderId();

        $order = Order::create([
            'order_id'        => $publicId,
            'tracking_id'     => $trackingId,
            'customer_id'     => $data['customerId'] ?? null,
            'customer_name'   => $data['customerName'],
            'customer_phone'  => $data['customerPhone'] ?? null,
            'sender_name'     => $data['senderName'],
            'receiver_name'   => $data['receiverName'],
            'phone'           => $data['phone'],
            'address'         => $data['address'] ?? ('Collect at '.$rBranch),
            'pickup_lat'      => $pickup['lat'] ?? null,
            'pickup_lng'      => $pickup['lng'] ?? null,
            'dest_lat'        => $dest['lat'] ?? null,
            'dest_lng'        => $dest['lng'] ?? null,
            'package_type'    => $data['packageType'],
            'weight'          => $data['weight'],
            'branch'          => $branch,
            'receiver_branch' => $rBranch,
            'payment_method'  => $data['paymentMethod'] ?? null,
            'payment_status'  => 'unpaid',   // never trusted from the browser — only PaymentService can mark an order paid
            'service_type'    => $type,
            'distance_km'     => $quote['distanceKm'],
            'price'           => $quote['price'],
            'status'          => 'pending',
            'created_by_role' => $data['createdByRole'] ?? 'customer',
            'created_by_uid'  => $request->user()->id,
        ]);

        $order->history()->create([
            'status' => 'pending',
            'note'   => 'Order created.',
            'time'   => now(),
        ]);

        // Staff who took the cash at the counter while creating the order: record it properly
        // (who collected it, when) instead of trusting a "paid" flag.
        $by = $request->user();
        if (($data['paymentStatus'] ?? null) === 'paid' && ($by->isEmployee() || $by->isAdmin())) {
            try {
                $payments->recordCollected($order->fresh(), $by, 'cash', null, 'Collected when the order was created');
            } catch (PaymentException $e) {
                // order stays unpaid — it can be collected from the order screen
            }
        }

        return response()->json(['order' => $order->fresh()->toApiArray()], 201);
    }

    // PATCH /api/orders/{order_id}  — replaces the generic updateOrder()
    public function update(Request $request, string $orderId)
    {
        $order = Order::where('order_id', $orderId)->firstOrFail();
        $this->authorize('update', $order);

        $data = $request->validate([
            'branch'         => ['sometimes', 'nullable', 'string', 'max:255'],
            'receiverBranch' => ['sometimes', 'nullable', 'string', 'max:255'],
            'assignedDriver' => ['sometimes', 'nullable', Rule::exists('users', 'id')->where('role', 'driver')],
            'driverUid'      => ['sometimes', 'nullable', Rule::exists('users', 'id')->where('role', 'driver')],
            'driverName'     => ['sometimes', 'nullable', 'string', 'max:255'],
            'price'          => ['sometimes', 'nullable', 'numeric'],
            'distanceKm'     => ['sometimes', 'nullable', 'numeric'],
            'locationTag'    => ['sometimes', 'nullable', 'string', 'max:255'],
            'destLat'        => ['sometimes', 'nullable', 'numeric', 'between:-90,90'],
            'destLng'        => ['sometimes', 'nullable', 'numeric', 'between:-180,180'],
            'status'         => ['sometimes', 'in:pending,approved,assigned,pickedup,transit,arrived,outfordelivery,delivered,failed,rejected'],
            'scheduledDispatchAt'     => ['sometimes', 'nullable', 'date'],   
        ]);

        // Admins edit everything. A branch employee may only record where the parcel is shelved —
        // assigning drivers, prices, branches and map pins are admin work.
        if (! $request->user()->isAdmin()) {
            $data = array_intersect_key($data, array_flip(['locationTag']));
        }

        // Price is money: only an admin may change it, and never once the order has been paid.
        if (array_key_exists('price', $data)) {
            if (! $request->user()->isAdmin()) {
                unset($data['price']);
            } elseif ($order->payment_status === 'paid' && (float) $data['price'] !== (float) $order->price) {
                throw ValidationException::withMessages(['price' => 'This order is already paid — its price can no longer be changed.']);
            }
        }

        if (array_key_exists('scheduledDispatchAt', $data) && ! $request->user()->isAdmin()) {
            abort(403, 'Only admin can schedule dispatch.');
        }

        if (array_key_exists('scheduledDispatchAt', $data)) {
            $columns['scheduled_dispatch_at'] = $data['scheduledDispatchAt']
                ? Carbon::parse($data['scheduledDispatchAt'])->setTimezone(config('app.timezone'))
                : null;
        }



        $map = [
            'branch' => 'branch', 'receiverBranch' => 'receiver_branch',
            'assignedDriver' => 'assigned_driver', 'driverUid' => 'driver_uid',
            'driverName' => 'driver_name',
            'price' => 'price', 'distanceKm' => 'distance_km',
            'locationTag' => 'location_tag', 'status' => 'status',
            'destLat' => 'dest_lat', 'destLng' => 'dest_lng',
        ];

        $columns = [];
        foreach ($map as $apiKey => $column) {
            if (array_key_exists($apiKey, $data)) {
                $columns[$column] = $data[$apiKey];
            }
        }

        // If assigning a driver moved the order into "assigned", log it in history
        // too (mirrors admin/page.tsx: updateOrder({assignedDriver, driverName, driverUid}))
        if (isset($columns['assigned_driver']) && (string) $order->assigned_driver !== (string) $columns['assigned_driver']) {
            $order->history()->create([
                'status' => $columns['status'] ?? $order->status,
                'note'   => 'Driver assigned: '.($columns['driver_name'] ?? ''),
                'time'   => now(),
            ]);
        }

        $order->update($columns);

        return response()->json(['order' => $order->fresh()->toApiArray()]);
    }

    // POST /api/orders/{order_id}/status  — replaces updateOrderStatus()
    public function updateStatus(Request $request, string $orderId)
    {
        $order = Order::where('order_id', $orderId)->firstOrFail();
        abort_unless(OrderAccess::canView($request->user(), $order), 403, 'Not allowed.');

        $data = $request->validate([
            'status' => ['required', 'in:pending,approved,assigned,pickedup,transit,arrived,outfordelivery,delivered,failed,rejected'],
            'note'   => ['nullable', 'string', 'max:500'],
        ]);

        $this->assertTransition($request->user(), $order, $data['status']);

        $order->update(['status' => $data['status']]);

        $order->history()->create([
            'status' => $data['status'],
            'note'   => $data['note'] ?? '',
            'time'   => now(),
        ]);

        return response()->json(['order' => $order->fresh()->toApiArray()]);
    }

    // DELETE /api/orders/{order_id}  — admin-only
    public function destroy(string $orderId)
    {
        $order = Order::where('order_id', $orderId)->firstOrFail();
        $this->authorize('delete', $order);
        $order->delete();

        return response()->json(['message' => 'Deleted.']);
    }

    /**
     * Who may move an order to which status. Admins may do anything (a correction); everyone else follows
     * the real-world flow, so nobody can mark their own parcel "delivered" or jump a step.
     *
     *   customer  cancels their own order, only while it is still pending
     *   driver    their own order: assigned → picked up → in transit → out for delivery → delivered (or failed)
     *   employee  own branch: parcel arrived at the branch, then handed over (delivered)
     *   finished orders (delivered / failed / rejected) are locked for everyone but admins
     */
    private function assertTransition(User $u, Order $order, string $to): void
    {
        if ($u->isAdmin()) {
            return;
        }

        $from = $order->status;

        if (in_array($from, ['delivered', 'failed', 'rejected'], true)) {
            throw ValidationException::withMessages(['status' => "This order is already {$from} — only an admin can change it."]);
        }
        if ($from === $to) {
            throw ValidationException::withMessages(['status' => "The order is already {$from}."]);
        }

        $allowed = [];

        if ($u->isCustomer()) {
            $allowed = $from === 'pending' ? ['rejected'] : [];
        } elseif ($u->isDriver()) {
            $allowed = match ($from) {
                'assigned'       => ['pickedup', 'failed'],
                'pickedup'       => ['transit', 'outfordelivery', 'delivered', 'failed'],
                'transit'        => ['outfordelivery', 'delivered', 'failed'],
                'arrived'        => ['outfordelivery', 'delivered', 'failed'],
                'outfordelivery' => ['delivered', 'failed'],
                default          => [],
            };
        } elseif ($u->isEmployee()) {
            $allowed = match ($from) {
                'assigned', 'pickedup', 'transit', 'outfordelivery' => ['arrived'],
                'arrived'                                          => ['delivered'],
                default                                            => [],
            };
        }

        if (! in_array($to, $allowed, true)) {
            throw ValidationException::withMessages(['status' => "You cannot change an order from {$from} to {$to}."]);
        }
    }

    private function genOrderId(): array
    {
        // Millisecond timestamp in base36, uppercased — mirrors the original
        // client-side genOrderId(), just computed server-side to avoid collisions.
        $ms  = (int) round(microtime(true) * 1000);
        $ts  = strtoupper($this->toBase36($ms));
        $rnd = strtoupper(Str::random(3));

        // The tracking ID is what lets a receiver follow a parcel without an account, so it must not be
        // guessable: 10 random characters (about 10^15 possibilities), no 0/O/1/I so it can be read out loud.
        return ["DOM-{$ts}{$rnd}", 'TRK-'.$this->randomCode(10)];
    }

    private function randomCode(int $length): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $code     = '';
        for ($i = 0; $i < $length; $i++) {
            $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }

        return $code;
    }

    private function toBase36(int $number): string
    {
        $digits = '0123456789abcdefghijklmnopqrstuvwxyz';
        $result = '';
        while ($number > 0) {
            $result = $digits[$number % 36].$result;
            $number = intdiv($number, 36);
        }

        return $result ?: '0';
    }
}
