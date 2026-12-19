<?php

namespace Tests\Concerns;

use App\Models\Order;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;

/** Small helpers to build users and orders for the tests. */
trait Fixtures
{
    private int $fixtureCounter = 0;

    protected function makeUser(string $role = 'customer', array $attrs = []): User
    {
        $this->fixtureCounter++;

        return User::create(array_merge([
            'username' => ucfirst($role).' '.$this->fixtureCounter,
            'email'    => $role.$this->fixtureCounter.'@test.local',
            'password' => Hash::make('password123'),
            'role'     => $role,
        ], $attrs));
    }

    protected function makeOrder(array $attrs = []): Order
    {
        $this->fixtureCounter++;

        $order = Order::create(array_merge([
            'order_id'       => 'DOM-T'.$this->fixtureCounter,
            'tracking_id'    => 'TRK-T'.$this->fixtureCounter,
            'customer_name'  => 'Test Customer',
            'sender_name'    => 'Test Sender',
            'receiver_name'  => 'Test Receiver',
            'phone'          => '012345678',
            'address'        => 'Street 1, Phnom Penh',
            'package_type'   => 'Document',
            'weight'         => 1,
            'status'         => 'pending',
            'payment_status' => 'unpaid',
            'service_type'   => 'direct',
            'price'          => 5.00,
        ], $attrs));

        return $order->fresh();
    }

    /** Pretend the routing server is down, so prices use the straight-line estimate (no real network). */
    protected function fakeRoutingDown(): void
    {
        Http::fake(['*' => Http::response('', 500)]);
    }

    /** A valid "create order" request body for a direct delivery. */
    protected function directOrderPayload(array $extra = []): array
    {
        return array_merge([
            'customerName'  => 'Buyer',
            'senderName'    => 'Buyer',
            'receiverName'  => 'Receiver',
            'phone'         => '012345678',
            'address'       => 'Street 9, Phnom Penh',
            'packageType'   => 'Document',
            'weight'        => 1,
            'serviceType'   => 'direct',
            'pickupLat'     => 11.5564,
            'pickupLng'     => 104.9282,
            'destLat'       => 11.5700,
            'destLng'       => 104.9400,
        ], $extra);
    }
}
