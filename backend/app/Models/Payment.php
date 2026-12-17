<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Payment extends Model
{
    protected $fillable = [
        'order_id', 'method', 'provider', 'status', 'amount', 'currency', 'reference',
        'qr_string', 'qr_image', 'deeplink', 'collected_by', 'note', 'expires_at', 'paid_at',
    ];

    protected function casts(): array
    {
        return [
            'amount'     => 'float',
            'expires_at' => 'datetime',
            'paid_at'    => 'datetime',
        ];
    }

    public function order()
    {
        return $this->belongsTo(Order::class);
    }

    public function collector()
    {
        return $this->belongsTo(User::class, 'collected_by');
    }

    /** $withImage: include ABA's (large) styled QR image — only needed once, when the QR is first shown. */
    public function toApiArray(bool $withImage = false): array
    {
        return [
            'id'              => (string) $this->id,
            'orderId'         => $this->order?->order_id,
            'method'          => $this->method,
            'provider'        => $this->provider,
            'status'          => $this->status,
            'amount'          => $this->amount,
            'currency'        => $this->currency,
            'reference'       => $this->reference,
            'qrString'        => $this->status === 'pending' ? $this->qr_string : null,
            'qrImage'         => ($withImage && $this->status === 'pending') ? $this->qr_image : null,
            'deeplink'        => $this->status === 'pending' ? $this->deeplink : null,
            'expiresAt'       => $this->expires_at?->toISOString(),
            'paidAt'          => $this->paid_at?->toISOString(),
            'collectedByName' => $this->collector?->username,
            'note'            => $this->note,
            'createdAt'       => $this->created_at?->toISOString(),
        ];
    }
}
