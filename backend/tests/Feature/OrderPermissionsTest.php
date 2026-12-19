<?php

namespace Tests\Feature;

use App\Models\Order;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\Fixtures;
use Tests\TestCase;

class OrderPermissionsTest extends TestCase
{
    use RefreshDatabase, Fixtures;

    // ── seeing orders ────────────────────────────────────────────────────────

    public function test_a_customer_only_sees_their_own_orders(): void
    {
        $alice = $this->makeUser('customer');
        $bob   = $this->makeUser('customer');
        $mine  = $this->makeOrder(['customer_id' => $alice->id]);
        $this->makeOrder(['customer_id' => $bob->id]);

        Sanctum::actingAs($alice);

        $ids = collect($this->getJson('/api/orders')->assertOk()->json('orders'))->pluck('orderId')->all();
        $this->assertSame([$mine->order_id], $ids);
    }

    public function test_a_customer_cannot_open_someone_elses_order(): void
    {
        $alice  = $this->makeUser('customer');
        $bob    = $this->makeUser('customer');
        $theirs = $this->makeOrder(['customer_id' => $bob->id]);

        Sanctum::actingAs($alice);

        $this->getJson('/api/orders/'.$theirs->order_id)->assertNotFound();
    }

    public function test_knowing_only_the_tracking_code_gives_a_stripped_down_view(): void
    {
        $alice  = $this->makeUser('customer');
        $bob    = $this->makeUser('customer');
        $theirs = $this->makeOrder(['customer_id' => $bob->id, 'status' => 'transit']);

        Sanctum::actingAs($alice);

        $res = $this->getJson('/api/orders/'.$theirs->tracking_id)->assertOk();
        $res->assertJsonPath('order.status', 'transit');
        $res->assertJsonPath('order.phone', '');
        $res->assertJsonPath('order.address', '');
        $res->assertJsonPath('order.receiverName', '');
        $res->assertJsonPath('order.customerId', null);
    }

    public function test_a_driver_only_sees_orders_assigned_to_them(): void
    {
        $d1 = $this->makeUser('driver');
        $d2 = $this->makeUser('driver');
        $mine = $this->makeOrder(['driver_uid' => $d1->id, 'assigned_driver' => $d1->id, 'status' => 'assigned']);
        $this->makeOrder(['driver_uid' => $d2->id, 'assigned_driver' => $d2->id, 'status' => 'assigned']);
        $this->makeOrder();

        Sanctum::actingAs($d1);

        $ids = collect($this->getJson('/api/orders')->assertOk()->json('orders'))->pluck('orderId')->all();
        $this->assertSame([$mine->order_id], $ids);
    }

    public function test_an_employee_only_sees_their_own_branch(): void
    {
        $emp       = $this->makeUser('employee', ['branch' => 'Phnom Penh']);
        $here      = $this->makeOrder(['branch' => 'Phnom Penh', 'receiver_branch' => 'Siem Reap']);
        $arriving  = $this->makeOrder(['branch' => 'Siem Reap', 'receiver_branch' => 'Phnom Penh']);
        $elsewhere = $this->makeOrder(['branch' => 'Battambang', 'receiver_branch' => 'Kampot']);

        Sanctum::actingAs($emp);

        $ids = collect($this->getJson('/api/orders')->assertOk()->json('orders'))->pluck('orderId')->sort()->values()->all();
        $expected = collect([$here->order_id, $arriving->order_id])->sort()->values()->all();
        $this->assertSame($expected, $ids);

        $this->getJson('/api/orders/'.$elsewhere->order_id)->assertNotFound();
    }

    public function test_an_admin_sees_everything(): void
    {
        $admin = $this->makeUser('admin');
        $this->makeOrder();
        $this->makeOrder();

        Sanctum::actingAs($admin);

        $this->assertCount(2, $this->getJson('/api/orders')->assertOk()->json('orders'));
    }

    public function test_only_people_on_an_order_can_ask_where_its_driver_is(): void
    {
        $owner    = $this->makeUser('customer');
        $stranger = $this->makeUser('customer');
        $driver   = $this->makeUser('driver');
        $order    = $this->makeOrder([
            'customer_id' => $owner->id, 'driver_uid' => $driver->id, 'assigned_driver' => $driver->id, 'status' => 'transit',
        ]);

        Sanctum::actingAs($stranger);
        $this->getJson('/api/orders/'.$order->order_id.'/location')->assertForbidden();

        Sanctum::actingAs($owner);
        $this->getJson('/api/orders/'.$order->order_id.'/location')->assertOk();
    }

    // ── editing orders ───────────────────────────────────────────────────────

    public function test_a_customer_cannot_edit_an_order(): void
    {
        $alice = $this->makeUser('customer');
        $order = $this->makeOrder(['customer_id' => $alice->id]);

        Sanctum::actingAs($alice);

        $this->patchJson('/api/orders/'.$order->order_id, ['price' => 0.01])->assertForbidden();
        $this->assertEquals(5.00, $order->fresh()->price);
    }

    public function test_an_employee_may_only_change_the_shelf_label(): void
    {
        $emp   = $this->makeUser('employee', ['branch' => 'Phnom Penh']);
        $order = $this->makeOrder(['branch' => 'Phnom Penh', 'status' => 'arrived']);

        Sanctum::actingAs($emp);

        $this->patchJson('/api/orders/'.$order->order_id, ['price' => 1, 'locationTag' => 'Shelf A3'])->assertOk();

        $fresh = $order->fresh();
        $this->assertEquals(5.00, $fresh->price);
        $this->assertSame('Shelf A3', $fresh->location_tag);
    }

    public function test_an_admin_can_assign_real_drivers_only(): void
    {
        $admin    = $this->makeUser('admin');
        $driver   = $this->makeUser('driver');
        $customer = $this->makeUser('customer');
        $order    = $this->makeOrder(['status' => 'approved']);

        Sanctum::actingAs($admin);

        $this->patchJson('/api/orders/'.$order->order_id, ['assignedDriver' => $customer->id, 'driverUid' => $customer->id])
            ->assertUnprocessable();

        $this->patchJson('/api/orders/'.$order->order_id, [
            'assignedDriver' => $driver->id, 'driverUid' => $driver->id, 'driverName' => $driver->username,
        ])->assertOk();

        $this->assertSame($driver->id, (int) $order->fresh()->driver_uid);
    }

    // ── status changes ───────────────────────────────────────────────────────

    public function test_a_customer_can_cancel_their_own_pending_order(): void
    {
        $alice = $this->makeUser('customer');
        $order = $this->makeOrder(['customer_id' => $alice->id]);

        Sanctum::actingAs($alice);

        $this->postJson("/api/orders/{$order->order_id}/status", ['status' => 'rejected', 'note' => 'Changed my mind'])->assertOk();
        $this->assertSame('rejected', $order->fresh()->status);
    }

    public function test_a_customer_cannot_mark_their_own_order_delivered(): void
    {
        $alice = $this->makeUser('customer');
        $order = $this->makeOrder(['customer_id' => $alice->id]);

        Sanctum::actingAs($alice);

        $this->postJson("/api/orders/{$order->order_id}/status", ['status' => 'delivered'])->assertUnprocessable();
        $this->assertSame('pending', $order->fresh()->status);
    }

    public function test_a_customer_cannot_cancel_once_the_order_is_approved(): void
    {
        $alice = $this->makeUser('customer');
        $order = $this->makeOrder(['customer_id' => $alice->id, 'status' => 'approved']);

        Sanctum::actingAs($alice);

        $this->postJson("/api/orders/{$order->order_id}/status", ['status' => 'rejected'])->assertUnprocessable();
        $this->assertSame('approved', $order->fresh()->status);
    }

    public function test_a_driver_follows_the_delivery_steps(): void
    {
        $driver = $this->makeUser('driver');
        $order  = $this->makeOrder(['driver_uid' => $driver->id, 'assigned_driver' => $driver->id, 'status' => 'assigned']);

        Sanctum::actingAs($driver);

        foreach (['pickedup', 'transit', 'outfordelivery', 'delivered'] as $next) {
            $this->postJson("/api/orders/{$order->order_id}/status", ['status' => $next])->assertOk();
            $this->assertSame($next, $order->fresh()->status);
        }
    }

    public function test_a_driver_cannot_skip_the_pickup(): void
    {
        $driver = $this->makeUser('driver');
        $order  = $this->makeOrder(['driver_uid' => $driver->id, 'assigned_driver' => $driver->id, 'status' => 'assigned']);

        Sanctum::actingAs($driver);

        $this->postJson("/api/orders/{$order->order_id}/status", ['status' => 'delivered'])->assertUnprocessable();
        $this->assertSame('assigned', $order->fresh()->status);
    }

    public function test_a_driver_cannot_change_another_drivers_order(): void
    {
        $mine   = $this->makeUser('driver');
        $other  = $this->makeUser('driver');
        $order  = $this->makeOrder(['driver_uid' => $other->id, 'assigned_driver' => $other->id, 'status' => 'assigned']);

        Sanctum::actingAs($mine);

        $this->postJson("/api/orders/{$order->order_id}/status", ['status' => 'pickedup'])->assertForbidden();
        $this->assertSame('assigned', $order->fresh()->status);
    }

    public function test_finished_orders_are_locked_except_for_admins(): void
    {
        $driver = $this->makeUser('driver');
        $admin  = $this->makeUser('admin');
        $order  = $this->makeOrder(['driver_uid' => $driver->id, 'assigned_driver' => $driver->id, 'status' => 'delivered']);

        Sanctum::actingAs($driver);
        $this->postJson("/api/orders/{$order->order_id}/status", ['status' => 'failed'])->assertUnprocessable();

        Sanctum::actingAs($admin);
        $this->postJson("/api/orders/{$order->order_id}/status", ['status' => 'failed', 'note' => 'Correction'])->assertOk();
        $this->assertSame('failed', $order->fresh()->status);
    }

    public function test_an_employee_records_arrival_and_handover_but_cannot_approve(): void
    {
        $emp   = $this->makeUser('employee', ['branch' => 'Phnom Penh']);
        $order = $this->makeOrder(['branch' => 'Siem Reap', 'receiver_branch' => 'Phnom Penh', 'status' => 'transit']);

        Sanctum::actingAs($emp);

        $this->postJson("/api/orders/{$order->order_id}/status", ['status' => 'arrived'])->assertOk();
        $this->postJson("/api/orders/{$order->order_id}/status", ['status' => 'delivered'])->assertOk();
        $this->assertSame('delivered', $order->fresh()->status);

        $pending = $this->makeOrder(['branch' => 'Phnom Penh']);
        $this->postJson("/api/orders/{$pending->order_id}/status", ['status' => 'approved'])->assertUnprocessable();
    }

    // ── creating orders ──────────────────────────────────────────────────────

    public function test_a_customer_can_only_create_orders_for_themselves(): void
    {
        $this->fakeRoutingDown();
        $alice = $this->makeUser('customer');
        $bob   = $this->makeUser('customer');

        Sanctum::actingAs($alice);

        $res = $this->postJson('/api/orders', $this->directOrderPayload(['customerId' => $bob->id, 'paymentStatus' => 'paid']))
            ->assertCreated();

        $order = Order::where('order_id', $res->json('order.orderId'))->first();
        $this->assertSame($alice->id, (int) $order->customer_id);
        $this->assertSame('unpaid', $order->payment_status);
    }

    public function test_the_price_comes_from_the_server_not_the_browser(): void
    {
        $this->fakeRoutingDown();
        config(['pricing.direct' => ['base_fee' => 1.50, 'per_kg' => 0.60, 'per_km' => 0.15, 'min_price' => 2.00]]);
        $alice = $this->makeUser('customer');

        Sanctum::actingAs($alice);

        $res = $this->postJson('/api/orders', $this->directOrderPayload(['price' => 0.01]))->assertCreated();

        $order = Order::where('order_id', $res->json('order.orderId'))->first();
        $this->assertGreaterThanOrEqual(2.0, (float) $order->price); // direct delivery has a 2.00 minimum
    }

    public function test_a_driver_cannot_create_orders(): void
    {
        $this->fakeRoutingDown();
        Sanctum::actingAs($this->makeUser('driver'));

        $this->postJson('/api/orders', $this->directOrderPayload())->assertForbidden();
    }

    public function test_a_branch_employee_cannot_create_orders_for_another_branch(): void
    {
        $this->fakeRoutingDown();
        Sanctum::actingAs($this->makeUser('employee', ['branch' => 'Phnom Penh']));

        $this->postJson('/api/orders', $this->directOrderPayload(['branch' => 'Siem Reap']))->assertUnprocessable();
    }
}
