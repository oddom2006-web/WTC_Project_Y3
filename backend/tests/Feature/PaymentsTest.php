<?php

namespace Tests\Feature;

use App\Models\Notification as UserNotification;
use App\Models\Payment;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\Fixtures;
use Tests\TestCase;

class PaymentsTest extends TestCase
{
    use RefreshDatabase, Fixtures;

    /** A driver, the customer, and an order out for delivery that costs $5.00. @return array{0:\App\Models\User,1:\App\Models\User,2:\App\Models\Order} */
    private function deliveryInProgress(array $orderAttrs = []): array
    {
        $driver   = $this->makeUser('driver');
        $customer = $this->makeUser('customer');
        $order    = $this->makeOrder(array_merge([
            'customer_id' => $customer->id, 'driver_uid' => $driver->id, 'assigned_driver' => $driver->id,
            'status' => 'outfordelivery', 'price' => 5.00,
        ], $orderAttrs));

        return [$driver, $customer, $order];
    }

    private function enableBakong(): void
    {
        config([
            'payments.currency'           => 'USD',
            'payments.bakong.enabled'     => true,
            'payments.bakong.account_id'  => 'shop@test',
            'payments.bakong.token'       => 'test-token',
            'payments.bakong.base_url'    => 'https://bakong.test',
        ]);
    }

    // ── cash and bank transfers taken in person ──────────────────────────────

    public function test_the_assigned_driver_can_record_cash(): void
    {
        [$driver, $customer, $order] = $this->deliveryInProgress();
        Sanctum::actingAs($driver);

        $this->postJson("/api/orders/{$order->order_id}/payments/collect", ['method' => 'cash'])->assertCreated();

        $fresh = $order->fresh();
        $this->assertSame('paid', $fresh->payment_status);
        $this->assertSame('cod', $fresh->payment_method);

        $payment = Payment::where('order_id', $order->id)->first();
        $this->assertSame('paid', $payment->status);
        $this->assertSame('cash', $payment->method);
        $this->assertSame($driver->id, (int) $payment->collected_by);

        $this->assertTrue($order->history()->where('note', 'like', 'Payment received%')->exists());
        $this->assertTrue(UserNotification::where('uid', $customer->id)->where('title', 'Payment received')->exists());
    }

    public function test_a_different_driver_cannot_take_the_payment(): void
    {
        [, , $order] = $this->deliveryInProgress();
        Sanctum::actingAs($this->makeUser('driver'));

        $this->postJson("/api/orders/{$order->order_id}/payments/collect", ['method' => 'cash'])->assertForbidden();
        $this->assertSame('unpaid', $order->fresh()->payment_status);
    }

    public function test_the_customer_cannot_mark_it_paid_themselves(): void
    {
        [, $customer, $order] = $this->deliveryInProgress();
        Sanctum::actingAs($customer);

        $this->postJson("/api/orders/{$order->order_id}/payments/collect", ['method' => 'cash'])->assertForbidden();
        $this->assertSame('unpaid', $order->fresh()->payment_status);
    }

    public function test_an_order_cannot_be_paid_twice(): void
    {
        [$driver, , $order] = $this->deliveryInProgress();
        Sanctum::actingAs($driver);

        $this->postJson("/api/orders/{$order->order_id}/payments/collect", ['method' => 'cash'])->assertCreated();
        $this->postJson("/api/orders/{$order->order_id}/payments/collect", ['method' => 'cash'])->assertStatus(409);
        $this->assertSame(1, Payment::where('order_id', $order->id)->count());
    }

    public function test_a_bank_transfer_needs_the_bank_reference(): void
    {
        $emp   = $this->makeUser('employee', ['branch' => 'Phnom Penh']);
        $order = $this->makeOrder(['branch' => 'Phnom Penh', 'price' => 3.00]);
        Sanctum::actingAs($emp);

        $this->postJson("/api/orders/{$order->order_id}/payments/collect", ['method' => 'qr_manual'])->assertUnprocessable();
        $this->assertSame('unpaid', $order->fresh()->payment_status);

        $this->postJson("/api/orders/{$order->order_id}/payments/collect", ['method' => 'qr_manual', 'reference' => 'ABC12345'])->assertCreated();
        $this->assertSame('paid', $order->fresh()->payment_status);
        $this->assertSame('qr', $order->fresh()->payment_method);
    }

    public function test_an_employee_of_another_branch_cannot_take_the_payment(): void
    {
        $emp   = $this->makeUser('employee', ['branch' => 'Battambang']);
        $order = $this->makeOrder(['branch' => 'Phnom Penh', 'receiver_branch' => 'Siem Reap']);
        Sanctum::actingAs($emp);

        $this->postJson("/api/orders/{$order->order_id}/payments/collect", ['method' => 'cash'])->assertForbidden();
    }

    // ── admin correction ─────────────────────────────────────────────────────

    public function test_an_admin_correction_needs_a_reason_and_leaves_a_trail(): void
    {
        $admin = $this->makeUser('admin');
        $order = $this->makeOrder();
        Sanctum::actingAs($admin);

        $this->postJson("/api/orders/{$order->order_id}/payments/override", ['paid' => true])->assertUnprocessable();

        $this->postJson("/api/orders/{$order->order_id}/payments/override", ['paid' => true, 'reason' => 'Customer paid at the office'])->assertOk();
        $this->assertSame('paid', $order->fresh()->payment_status);
        $this->assertTrue($order->history()->where('note', 'like', 'Marked PAID by admin%')->exists());

        $this->postJson("/api/orders/{$order->order_id}/payments/override", ['paid' => false, 'reason' => 'Entered by mistake'])->assertOk();
        $this->assertSame('unpaid', $order->fresh()->payment_status);
        $this->assertTrue(Payment::where('order_id', $order->id)->where('status', 'voided')->exists());
    }

    public function test_the_price_of_a_paid_order_is_frozen(): void
    {
        [$driver, , $order] = $this->deliveryInProgress();
        Sanctum::actingAs($driver);
        $this->postJson("/api/orders/{$order->order_id}/payments/collect", ['method' => 'cash'])->assertCreated();

        Sanctum::actingAs($this->makeUser('admin'));
        $this->patchJson('/api/orders/'.$order->order_id, ['price' => 1.00])->assertUnprocessable();
        $this->assertEquals(5.00, $order->fresh()->price);
    }

    // ── online payments (KHQR / Bakong) ──────────────────────────────────────

    public function test_online_payment_is_refused_while_the_method_is_switched_off(): void
    {
        config(['payments.bakong.enabled' => false]);
        [, $customer, $order] = $this->deliveryInProgress();
        Sanctum::actingAs($customer);

        $this->postJson("/api/orders/{$order->order_id}/payments/online", ['provider' => 'bakong'])->assertStatus(503);
    }

    public function test_someone_else_cannot_start_an_online_payment_for_my_order(): void
    {
        $this->enableBakong();
        [, , $order] = $this->deliveryInProgress();
        Sanctum::actingAs($this->makeUser('customer'));

        $this->postJson("/api/orders/{$order->order_id}/payments/online", ['provider' => 'bakong'])->assertForbidden();
    }

    public function test_a_bakong_payment_becomes_paid_when_the_bank_confirms(): void
    {
        $this->enableBakong();
        [, $customer, $order] = $this->deliveryInProgress(['price' => 3.30, 'status' => 'pending']);
        Sanctum::actingAs($customer);

        $start = $this->postJson("/api/orders/{$order->order_id}/payments/online", ['provider' => 'bakong'])->assertCreated();
        $start->assertJsonPath('payment.status', 'pending');
        $this->assertNotEmpty($start->json('payment.qrString'));
        $id = $start->json('payment.id');

        Http::fake(['bakong.test/*' => Http::response([
            'responseCode' => 0,
            'data'         => ['toAccountId' => 'shop@test', 'amount' => 3.30, 'currency' => 'USD'],
        ])]);

        $this->getJson("/api/payments/{$id}")->assertOk()->assertJsonPath('payment.status', 'paid');

        $fresh = $order->fresh();
        $this->assertSame('paid', $fresh->payment_status);
        $this->assertSame('khqr', $fresh->payment_method);
    }

    public function test_a_bakong_transaction_of_the_wrong_amount_is_not_accepted(): void
    {
        $this->enableBakong();
        [, $customer, $order] = $this->deliveryInProgress(['price' => 3.30, 'status' => 'pending']);
        Sanctum::actingAs($customer);

        $id = $this->postJson("/api/orders/{$order->order_id}/payments/online", ['provider' => 'bakong'])->assertCreated()->json('payment.id');

        Http::fake(['bakong.test/*' => Http::response([
            'responseCode' => 0,
            'data'         => ['toAccountId' => 'shop@test', 'amount' => 0.10, 'currency' => 'USD'],
        ])]);

        $this->getJson("/api/payments/{$id}")->assertOk()->assertJsonPath('payment.status', 'pending');
        $this->assertSame('unpaid', $order->fresh()->payment_status);
    }

    public function test_a_bakong_transaction_to_a_different_account_is_not_accepted(): void
    {
        $this->enableBakong();
        [, $customer, $order] = $this->deliveryInProgress(['price' => 3.30, 'status' => 'pending']);
        Sanctum::actingAs($customer);

        $id = $this->postJson("/api/orders/{$order->order_id}/payments/online", ['provider' => 'bakong'])->assertCreated()->json('payment.id');

        Http::fake(['bakong.test/*' => Http::response([
            'responseCode' => 0,
            'data'         => ['toAccountId' => 'someone-else@test', 'amount' => 3.30, 'currency' => 'USD'],
        ])]);

        $this->getJson("/api/payments/{$id}")->assertOk()->assertJsonPath('payment.status', 'pending');
    }

    public function test_an_unpaid_bakong_qr_stays_pending(): void
    {
        $this->enableBakong();
        [, $customer, $order] = $this->deliveryInProgress(['price' => 3.30, 'status' => 'pending']);
        Sanctum::actingAs($customer);

        $id = $this->postJson("/api/orders/{$order->order_id}/payments/online", ['provider' => 'bakong'])->assertCreated()->json('payment.id');

        Http::fake(['bakong.test/*' => Http::response(['responseCode' => 1, 'responseMessage' => 'Transaction could not be found', 'errorCode' => 3])]);

        $this->getJson("/api/payments/{$id}")->assertOk()->assertJsonPath('payment.status', 'pending');
    }
}
