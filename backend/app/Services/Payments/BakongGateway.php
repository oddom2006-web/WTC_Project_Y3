<?php

namespace App\Services\Payments;

use App\Models\Order;
use App\Models\Payment;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Bakong KHQR: we generate a one-off QR for the exact amount, the customer pays it from any
 * Bakong-connected banking app, and we confirm by asking Bakong whether a transaction exists
 * for the QR's md5 hash.
 */
class BakongGateway
{
    public function __construct(private KhqrGenerator $khqr) {}

    public function enabled(): bool
    {
        $c = config('payments.bakong');

        return (bool) $c['enabled'] && filled($c['account_id']) && filled($c['token']);
    }

    /** @return array{qrString:string,reference:string} reference = md5 of the QR (what Bakong looks up) */
    public function createQr(Payment $payment, Order $order): array
    {
        $c   = config('payments.bakong');
        $now = (int) round(microtime(true) * 1000);

        $qr = $this->khqr->dynamic([
            'account_type'   => $c['account_type'],
            'account_id'     => $c['account_id'],
            'account_phone'  => $c['account_phone'],
            'merchant_id'    => $c['merchant_id'],
            'acquiring_bank' => $c['acquiring_bank'],
            'merchant_name'  => $c['merchant_name'],
            'merchant_city'  => $c['merchant_city'],
            'currency'       => $payment->currency,
            'amount'         => $payment->amount,
            'bill_number'    => $order->order_id,
            'terminal_label' => 'DomExpress',
            'created_ms'     => $now,
            'expires_ms'     => $payment->expires_at->getTimestamp() * 1000,
        ]);

        return ['qrString' => $qr, 'reference' => md5($qr)];
    }

    /** @return 'paid'|'pending'|'unknown'  unknown = couldn't ask Bakong (network, token, blocked IP) — try again later */
    public function check(Payment $payment): string
    {
        $c = config('payments.bakong');

        try {
            $res = Http::withToken($c['token'])->timeout(8)->acceptJson()
                ->post(rtrim($c['base_url'], '/').'/v1/check_transaction_by_md5', ['md5' => $payment->reference]);
        } catch (\Throwable $e) {
            Log::warning('Bakong check failed: '.$e->getMessage());

            return 'unknown';
        }

        if (in_array($res->status(), [401, 403], true)) {
            // Expired token, or the request came from outside Cambodia.
            Log::warning('Bakong rejected the request ('.$res->status().') — token expired, or server not in Cambodia?');

            return 'unknown';
        }
        if (! $res->ok()) {
            return 'unknown';
        }

        $j = $res->json();
        if (($j['responseCode'] ?? null) !== 0 || empty($j['data'])) {
            return 'pending'; // "transaction could not be found" = not paid yet
        }

        // Found a transaction for this QR — make sure it really is OUR payment.
        $d = $j['data'];
        $okAccount  = ! isset($d['toAccountId']) || strcasecmp((string) $d['toAccountId'], (string) $c['account_id']) === 0;
        $okAmount   = isset($d['amount']) && abs((float) $d['amount'] - $payment->amount) < 0.005;
        $okCurrency = ! isset($d['currency']) || strtoupper((string) $d['currency']) === strtoupper($payment->currency);

        if (! ($okAccount && $okAmount && $okCurrency)) {
            Log::warning('Bakong transaction does not match payment #'.$payment->id, $d);

            return 'pending';
        }

        return 'paid';
    }
}
