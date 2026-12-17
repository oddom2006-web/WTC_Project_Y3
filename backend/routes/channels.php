<?php

use App\Models\Order;
use App\Support\OrderAccess;
use Illuminate\Support\Facades\Broadcast;

// Live tracking of one order: exactly the people who may see that order (OrderAccess), no more.
Broadcast::channel('order.{orderId}', function ($user, string $orderId) {
    $order = Order::where('order_id', $orderId)->first();

    return $order && OrderAccess::canView($user, $order);
});

// Every driver's position at once (the admin live map) — admins only.
Broadcast::channel('drivers', function ($user) {
    return $user->isAdmin();
});
