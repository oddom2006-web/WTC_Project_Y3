<?php

namespace App\Services\Payments;

use App\Models\Order;
use App\Models\Payment;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * ABA PayWay "QR API": PayWay returns an ABA KHQR (scannable from any Bakong app, and openable
 * straight in ABA Mobile on a phone). We then ask PayWay "check transaction" for the result.
 * Docs: developer.payway.com.kh  (ABA QR API + Check transaction)
 */
class AbaPayWayGateway
{
    public function enabled(): bool
    {
        $c = config('payments.payway');

        return (bool) $c['enabled'] && filled($c['merchant_id']) && filled($c['api_key']);
    }

    /** @return array{qrString:string,deeplink:?string,qrImage:?string} */
    public function createQr(Payment $payment, Order $order): array
    {
        $c        = config('payments.payway');
        $reqTime  = gmdate('YmdHis');
        $amount   = (float) number_format($payment->amount, 2, '.', '');
        $amountS  = $c['amount_hash_format'] === 'fixed2' ? number_format($amount, 2, '.', '') : (string) $amount;
        $name     = $this->splitName((string) $order->customer_name);
        $items    = base64_encode(json_encode([['name' => 'Delivery '.$order->order_id, 'quantity' => 1, 'price' => $amount]]));
        $callback = filled($c['callback_url']) ? base64_encode($c['callback_url']) : null;
        $lifetime = max(3, (int) config('payments.expire_minutes'));
        $currency = strtoupper($payment->currency);
        $template = $c['qr_template'];

        // The signature covers these values, in exactly this order (nulls count as empty text).
        $signed = $reqTime.$c['merchant_id'].$payment->reference.$amountS.$items
            .$name[0].$name[1].''.''             // first_name, last_name, email, phone
            .'purchase'.'abapay_khqr'.($callback ?? '').''.$currency  // purchase_type, payment_option, callback_url, return_deeplink(empty), currency
            .''.''.''                             // custom_fields, return_params, payout
            .$lifetime.$template;

        $body = [
            'req_time'        => $reqTime,
            'merchant_id'     => $c['merchant_id'],
            'tran_id'         => $payment->reference,
            'first_name'      => $name[0],
            'last_name'       => $name[1],
            'email'           => null,
            'phone'           => null,
            'amount'          => $amount,
            'currency'        => $currency,
            'purchase_type'   => 'purchase',
            'payment_option'  => 'abapay_khqr',
            'items'           => $items,
            'callback_url'    => $callback,
            'return_deeplink' => null,
            'custom_fields'   => null,
            'return_params'   => null,
            'payout'          => null,
            'lifetime'        => $lifetime,
            'qr_image_template' => $template,
            'hash'            => $this->sign($signed),
        ];

        try {
            $res = Http::timeout(15)->acceptJson()->asJson()
                ->post(rtrim($c['base_url'], '/').'/api/payment-gateway/v1/payments/generate-qr', $body);
        } catch (\Throwable $e) {
            Log::warning('PayWay generate-qr failed: '.$e->getMessage());
            throw new PaymentException('ABA PayWay is not reachable right now. Try again in a moment.', 502);
        }

        $j    = $res->json() ?? [];
        $code = (string) ($j['status']['code'] ?? '');
        if ($code !== '0' || empty($j['qrString'])) {
            Log::warning('PayWay generate-qr rejected', ['code' => $code, 'message' => $j['status']['message'] ?? null, 'trace' => $j['status']['trace_id'] ?? null]);
            throw new PaymentException('ABA PayWay refused the request (code '.($code ?: $res->status()).': '.($j['status']['message'] ?? 'unknown').').', 502);
        }

        // qrImage is ABA's own styled card (data:image/png;base64,…) — only accept a real image data URL
        $image = (isset($j['qrImage']) && is_string($j['qrImage']) && str_starts_with($j['qrImage'], 'data:image/')) ? $j['qrImage'] : null;

        return ['qrString' => $j['qrString'], 'deeplink' => $j['abapay_deeplink'] ?? null, 'qrImage' => $image];
    }

    /** @return 'paid'|'pending'|'failed'|'unknown' */
    public function check(Payment $payment): string
    {
        $c       = config('payments.payway');
        $reqTime = gmdate('YmdHis');

        try {
            $res = Http::timeout(10)->acceptJson()->asJson()
                ->post(rtrim($c['base_url'], '/').'/api/payment-gateway/v1/payments/check-transaction-2', [
                    'req_time'    => $reqTime,
                    'merchant_id' => $c['merchant_id'],
                    'tran_id'     => $payment->reference,
                    'hash'        => $this->sign($reqTime.$c['merchant_id'].$payment->reference),
                ]);
        } catch (\Throwable $e) {
            Log::warning('PayWay check failed: '.$e->getMessage());

            return 'unknown';
        }

        $j = $res->json();
        if (! $res->ok() || ! is_array($j)) {
            return 'unknown';
        }

        // The docs show the status block both inside and beside "data" — accept either.
        $d    = $j['data'] ?? [];
        $code = (string) ($j['status']['code'] ?? $d['status']['code'] ?? '');

        if ($code === '6') {
            return 'pending';               // "Transaction not found" — QR not paid yet
        }
        if ($code !== '00' && $code !== '0') {
            return 'unknown';               // invalid hash, rate limit, server error…
        }

        $state = (int) ($d['payment_status_code'] ?? -1);
        if ($state === 2) { return 'pending'; }
        if ($state === 3 || $state === 7) { return 'failed'; }
        if ($state !== 0) { return 'unknown'; }

        // 0 = APPROVED — make sure the amount really matches before we say "paid".
        $paid = (float) ($d['payment_amount'] ?? $d['total_amount'] ?? 0);
        if (abs($paid - $payment->amount) >= 0.005) {
            Log::warning('PayWay amount mismatch on payment #'.$payment->id, ['paid' => $paid, 'expected' => $payment->amount]);

            return 'pending';
        }

        return 'paid';
    }

    private function sign(string $data): string
    {
        return base64_encode(hash_hmac('sha512', $data, (string) config('payments.payway.api_key'), true));
    }

    /** PayWay rejects numbers/symbols in names: keep letters and spaces only. @return array{0:string,1:string} */
    private function splitName(string $full): array
    {
        $clean = trim(preg_replace('/[^A-Za-z ]+/', ' ', Str::ascii($full)) ?? '');
        $parts = preg_split('/\s+/', $clean, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $first = $parts[0] ?? 'Customer';
        $last  = count($parts) > 1 ? implode(' ', array_slice($parts, 1)) : 'DomExpress';

        return [substr($first, 0, 20), substr($last, 0, 20)];
    }
}
