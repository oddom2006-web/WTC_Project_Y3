<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Payment;
use App\Services\Payments\PaymentException;
use App\Services\Payments\PaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentController extends Controller
{
    public function __construct(private PaymentService $payments) {}

    // GET /api/payments/config — which online methods are switched on (the app hides the rest)
    public function config(): JsonResponse
    {
        return response()->json($this->payments->methods());
    }

    // GET /api/orders/{orderId}/payments — payment history of an order
    public function index(Request $request, string $orderId): JsonResponse
    {
        $order = $this->order($orderId);
        abort_unless($this->payments->canView($request->user(), $order), 403, 'Not allowed.');

        $list = Payment::with(['collector', 'order'])->where('order_id', $order->id)->latest('id')->get();

        return response()->json(['payments' => $list->map(fn (Payment $p) => $p->toApiArray())->values()]);
    }

    // POST /api/orders/{orderId}/payments/online  { provider: bakong | aba }
    // Creates the QR the payer scans. The customer (own order), or a driver / branch employee / admin
    // standing in front of the payer, may start it.
    public function online(Request $request, string $orderId): JsonResponse
    {
        $data  = $request->validate(['provider' => ['required', 'in:bakong,aba']]);
        $order = $this->order($orderId);
        abort_unless($this->payments->canStartOnline($request->user(), $order), 403, 'Not allowed.');

        try {
            $payment = $this->payments->startOnline($order, $request->user(), $data['provider']);
        } catch (PaymentException $e) {
            return $this->fail($e);
        }

        return response()->json(['payment' => $payment->load(['collector', 'order'])->toApiArray(true)], 201);
    }

    // POST /api/orders/{orderId}/payments/collect  { method: cash | qr_manual, reference?, note? }
    // The driver / branch employee / admin confirms they received the full amount in person.
    public function collect(Request $request, string $orderId): JsonResponse
    {
        $data  = $request->validate([
            'method'    => ['required', 'in:cash,qr_manual'],
            'reference' => ['nullable', 'string', 'max:100'],
            'note'      => ['nullable', 'string', 'max:500'],
        ]);
        $order = $this->order($orderId);
        abort_unless($this->payments->canCollect($request->user(), $order), 403, 'You cannot take payment for this order.');

        try {
            $payment = $this->payments->recordCollected($order, $request->user(), $data['method'], $data['reference'] ?? null, $data['note'] ?? null);
        } catch (PaymentException $e) {
            return $this->fail($e);
        }

        return response()->json(['payment' => $payment->load(['collector', 'order'])->toApiArray()], 201);
    }

    // GET /api/payments/{payment} — current state; a pending online payment is re-checked with the bank first
    public function show(Request $request, Payment $payment): JsonResponse
    {
        $order = $payment->order;
        abort_unless($this->payments->canView($request->user(), $order) || $payment->collected_by === $request->user()->id, 403, 'Not allowed.');

        $payment = $this->payments->verify($payment);

        return response()->json(['payment' => $payment->load(['collector', 'order'])->toApiArray()]);
    }

    // POST /api/orders/{orderId}/payments/override  { paid: bool, reason }   (admin only — see routes)
    public function override(Request $request, string $orderId): JsonResponse
    {
        $data  = $request->validate(['paid' => ['required', 'boolean'], 'reason' => ['required', 'string', 'min:5', 'max:300']]);
        $order = $this->order($orderId);

        try {
            $this->payments->override($order, $request->user(), (bool) $data['paid'], $data['reason']);
        } catch (PaymentException $e) {
            return $this->fail($e);
        }

        return response()->json(['message' => 'Updated.']);
    }

    // POST /api/webhooks/payway — ABA calls this when a QR is paid. The body is NOT trusted:
    // it only tells us which payment to re-check, and the real answer comes from ABA's check-transaction API.
    public function paywayWebhook(Request $request): JsonResponse
    {
        $tran = (string) ($request->input('tran_id') ?? '');
        if ($tran !== '') {
            $payment = Payment::where('provider', 'payway')->where('reference', $tran)->first();
            if ($payment) {
                $this->payments->verify($payment);
            }
        }

        return response()->json(['ok' => true]);
    }

    private function order(string $orderId): Order
    {
        return Order::where('order_id', $orderId)->firstOrFail();
    }

    private function fail(PaymentException $e): JsonResponse
    {
        return response()->json(['message' => $e->getMessage()], $e->status);
    }
}
