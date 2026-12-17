<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Queue\SerializesModels;

/**
 * Pushed on EVERY driver GPS ping to the staff-only "drivers" channel, so the
 * admin live map can move each driver's marker without polling.
 * (DriverLocationUpdated is the per-order version the customer listens to.)
 */
class DriverMoved implements ShouldBroadcastNow
{
    use InteractsWithSockets, SerializesModels;

    public function __construct(
        public string $uid,
        public string $username,
        public float $lat,
        public float $lng,
        public ?float $heading,
        public string $updatedAt,
        public array $orderIds,
    ) {}

    public function broadcastOn(): array
    {
        return [new PrivateChannel('drivers')];
    }

    public function broadcastAs(): string
    {
        return 'driver.moved';
    }

    public function broadcastWith(): array
    {
        return [
            'uid'       => $this->uid,
            'username'  => $this->username,
            'lat'       => $this->lat,
            'lng'       => $this->lng,
            'heading'   => $this->heading,
            'updatedAt' => $this->updatedAt,
            'orderIds'  => $this->orderIds,
        ];
    }
}
