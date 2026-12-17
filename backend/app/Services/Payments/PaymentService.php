<?php

namespace App\Services\Payments;

use App\Models\Notification;
use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * The only code that is allowed to make an order "paid". Every path leaves a Payment row
 * (who, when, how much, how) and an entry in the order's history.
 */
class PaymentService
{
    /** An order is "in progress" (driver may collect money) in these statuses. */
    public const ACTIVE = ['assigned', 'pickedup', 'transit', 'arrived', 'outfordelivery'];

    public function __construct(private BakongGateway $bakong, private AbaPayWayGateway $aba) {}

    // ── who may do what ───────────────────────────────────────────────────────

    /** Take money in person (cash / confirm a bank transfer), or show a QR to the payer. */
    public function canCollect(User $u, Order $order): bool
    {
        if ($order->status === 'rejected') {
            return false;
        }
        if ($u->isAdmin()) {
            return true;
        }
        if ($u->isDriver()) {
            return $order->driver_uid === $u->id && in_array($order->status, self::ACTIVE, true);
        }
        if ($u->isEmployee()) {
            return filled($u->branch) && in_array($u->branch, [$order->branch, $order->receiver_branch], true);
        }

        return false;
    }

    public function canStartOnline(User $u, Order $order): bool
    {
        return ($order->status !== 'rejected' && $order->customer_id === $u->id) || $this->canCollect($u, $order);
    }

    public function canView(User $u, Order $order): bool
    {
        return $order->customer_id === $u->id || $this->canCollect($u, $order);
    }

    /** @return array{bakong:bool,aba:bool,currency:string,merchantName:?string} which online methods the app may offer */
    public function methods(): array
    {
        return [
            'bakong'       => $this->bakong->enabled(),
            'aba'          => $this->aba->enabled(),
            'currency'     => config('payments.currency'),
            'merchantName' => config('payments.bakong.merchant_name'),   // shown on the KHQR card
        ];
    }

    // ── in-person payments ────────────────────────────────────────────────────

    /** Staff/driver confirms they received the full amount. $method: cash | qr_manual */
    public function recordCollected(Order $order, User $by, string $method, ?string $reference = null, ?string $note = null): Payment
    {
        $amount = $this->amountDue($order);

        if ($method === 'qr_manual' && strlen(trim((string) $reference)) < 4) {
            throw new PaymentException('Enter the bank transaction reference you saw in the bank app.', 422);
        }

        return DB::transaction(function () use ($order, $by, $method, $reference, $note, $amount) {
            $locked = Order::whereKey($order->id)->lockForUpdate()->first();
            if ($locked->payment_status === 'paid') {
                throw new PaymentException('This order is already paid.', 409);
            }
            $this->voidPendingOnline($locked);

            $payment = Payment::create([
                'order_id'     => $locked->id,
                'method'       => $method,
                'status'       => 'paid',
                'amount'       => $amount,
                'currency'     => config('payments.currency'),
                'reference'    => $reference ? substr(trim($reference), 0, 100) : null,
                'collected_by' => $by->id,
                'note'         => $note ? substr($note, 0, 500) : null,
                'paid_at'      => now(),
            ]);

            $label = $method === 'cash' ? 'in cash' : 'by bank transfer';
            $this->settleOrder($locked, $payment, $method === 'cash' ? 'cod' : 'qr', "Payment received {$label}: ".$this->money($amount, $payment->currency)." — recorded by {$by->username}");

            return $payment;
        });
    }

    // ── online payments (KHQR / ABA) ──────────────────────────────────────────

    /** Creates (or re-uses) a pending QR payment. $provider: bakong | aba */
    public function startOnline(Order $order, User $by, string $provider): Payment
    {
        $gateway = $provider === 'bakong' ? $this->bakong : $this->aba;
        if (! $gateway->enabled()) {
            throw new PaymentException(($provider === 'bakong' ? 'KHQR' : 'ABA Pay').' payments are not switched on yet.', 503);
        }

        $amount = $this->amountDue($order);

        // Already paid? Or an unexpired QR for this order+provider that can simply be shown again?
        $existing = Payment::where('order_id', $order->id)->where('provider', $provider === 'bakong' ? 'bakong' : 'payway')
            ->where('status', 'pending')->where('expires_at', '>', now()->addMinute())->latest('id')->first();

        if ($order->payment_status === 'paid') {
            throw new PaymentException('This order is already paid.', 409);
        }
        if ($existing && abs($existing->amount - $amount) < 0.005 && $existing->qr_string) {
            return $existing;
        }

        $payment = Payment::create([
            'order_id'     => $order->id,
            'method'       => $provider === 'bakong' ? 'khqr' : 'aba',
            'provider'     => $provider === 'bakong' ? 'bakong' : 'payway',
            'status'       => 'pending',
            'amount'       => $amount,
            'currency'     => config('payments.currency'),
            'collected_by' => $by->id,
            'expires_at'   => now()->addMinutes(max(3, (int) config('payments.expire_minutes'))),
        ]);

        try {
            if ($provider === 'bakong') {
                $qr = $this->bakong->createQr($payment, $order);
                $payment->update(['qr_string' => $qr['qrString'], 'reference' => $qr['reference']]);
            } else {
                // PayWay wants our own unique transaction id (max 20 characters)
                $payment->update(['reference' => 'DX'.$payment->id.strtoupper(Str::random(6))]);
                $qr = $this->aba->createQr($payment, $order);
                $payment->update(['qr_string' => $qr['qrString'], 'deeplink' => $qr['deeplink'], 'qr_image' => $qr['qrImage'] ?? null]);
            }
        } catch (\Throwable $e) {
            $payment->update(['status' => 'failed', 'note' => substr($e->getMessage(), 0, 500)]);
            throw $e instanceof PaymentException ? $e : new PaymentException('Could not create the payment QR.', 500);
        }

        return $payment->fresh();
    }

    /** Asks the bank/gateway whether a pending payment has been paid, and updates it. */
    public function verify(Payment $payment): Payment
    {
        if ($payment->status !== 'pending') {
            return $payment;
        }

        // Many screens poll every few seconds — don't hammer the bank for each one.
        if (! Cache::add("pay-check:{$payment->id}", 1, 3)) {
            return $payment;
        }

        $result = $payment->provider === 'bakong' ? $this->bakong->check($payment) : $this->aba->check($payment);

        if ($result === 'paid') {
            return $this->markPaid($payment);
        }
        if ($result === 'failed') {
            $payment->update(['status' => 'failed', 'note' => 'Declined or cancelled at the payment provider']);

            return $payment->fresh();
        }
        if ($payment->expires_at && $payment->expires_at->isPast() && $result === 'pending') {
            $payment->update(['status' => 'expired']);

            return $payment->fresh();
        }

        return $payment;
    }

    /** Called once a gateway has confirmed the money arrived. Safe to call twice. */
    public function markPaid(Payment $payment): Payment
    {
        return DB::transaction(function () use ($payment) {
            $p = Payment::whereKey($payment->id)->lockForUpdate()->first();
            if ($p->status === 'paid') {
                return $p;
            }

            $order = Order::whereKey($p->order_id)->lockForUpdate()->first();
            $p->update(['status' => 'paid', 'paid_at' => now()]);

            if ($order->payment_status === 'paid') {
                // Paid twice (e.g. cash taken while a QR was still open). Keep the evidence, flag it.
                $p->update(['note' => 'DUPLICATE — the order was already paid. Refund this payment.']);

                return $p->fresh();
            }

            $label = $p->provider === 'bakong' ? 'KHQR' : 'ABA Pay';
            $this->settleOrder($order, $p, $p->provider === 'bakong' ? 'khqr' : 'aba', "Payment received by {$label}: ".$this->money($p->amount, $p->currency)." (confirmed automatically)");

            return $p->fresh();
        });
    }

    // ── admin correction ──────────────────────────────────────────────────────

    /** The old "mark paid / unpaid" button, now with a mandatory reason and a paper trail. */
    public function override(Order $order, User $admin, bool $paid, string $reason): void
    {
        DB::transaction(function () use ($order, $admin, $paid, $reason) {
            $locked = Order::whereKey($order->id)->lockForUpdate()->first();

            if ($paid) {
                if ($locked->payment_status === 'paid') {
                    throw new PaymentException('This order is already paid.', 409);
                }
                $this->voidPendingOnline($locked);
                $payment = Payment::create([
                    'order_id' => $locked->id, 'method' => 'override', 'status' => 'paid',
                    'amount' => $this->amountDue($locked), 'currency' => config('payments.currency'),
                    'collected_by' => $admin->id, 'note' => substr($reason, 0, 500), 'paid_at' => now(),
                ]);
                $this->settleOrder($locked, $payment, null, "Marked PAID by admin {$admin->username}. Reason: {$reason}");
            } else {
                Payment::where('order_id', $locked->id)->where('status', 'paid')
                    ->update(['status' => 'voided', 'note' => substr("Voided by {$admin->username}: {$reason}", 0, 500)]);
                $locked->update(['payment_status' => 'unpaid']);
                $locked->history()->create(['status' => $locked->status, 'note' => "Payment voided by admin {$admin->username}. Reason: {$reason}", 'time' => now()]);
            }
        });
    }

    // ── helpers ───────────────────────────────────────────────────────────────

    private function amountDue(Order $order): float
    {
        $amount = (float) $order->price;
        if ($amount <= 0) {
            throw new PaymentException('This order has no price to pay yet.', 422);
        }

        return round($amount, 2);
    }

    /** Pending QR codes for an order that is being paid another way must not stay payable. */
    private function voidPendingOnline(Order $order): void
    {
        Payment::where('order_id', $order->id)->where('status', 'pending')
            ->update(['status' => 'expired', 'note' => 'Replaced by another payment']);
    }

    /** Flip the order to paid + leave the audit trail + tell the customer. */
    private function settleOrder(Order $order, Payment $payment, ?string $orderMethod, string $historyNote): void
    {
        $order->update(array_filter([
            'payment_status' => 'paid',
            'payment_method' => $orderMethod,
        ], fn ($v) => $v !== null));

        $order->history()->create(['status' => $order->status, 'note' => $historyNote, 'time' => now()]);

        if ($order->customer_id) {
            Notification::create([
                'uid'   => $order->customer_id,
                'title' => 'Payment received',
                'body'  => "We received {$this->money($payment->amount, $payment->currency)} for order {$order->order_id}. Thank you!",
                'type'  => 'success',
                'read'  => false,
                'time'  => now(),
            ]);
        }
    }

    private function money(float $amount, string $currency): string
    {
        return strtoupper($currency) === 'KHR' ? number_format($amount).' KHR' : '$'.number_format($amount, 2);
    }
}
