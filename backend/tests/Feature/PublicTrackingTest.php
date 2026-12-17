<?php

namespace Tests\Feature;

use App\Models\DriverLocation;
use App\Models\Order;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\Fixtures;
use Tests\TestCase;

class PublicTrackingTest extends TestCase
{
    use RefreshDatabase, Fixtures;

    private const STRONG_ID = 'TRK-ABCDEFGH23';   // new-style: TRK- + 10 characters

    private function movingParcel(array $attrs = []): array
    {
        $driver = $this->makeUser('driver');
        $order  = $this->makeOrder(array_merge([
            'tracking_id' => self::STRONG_ID, 'driver_uid' => $driver->id, 'assigned_driver' => $driver->id,
            'status' => 'outfordelivery', 'dest_lat' => 11.5700, 'dest_lng' => 104.9400,
            'customer_name' => 'Secret Customer', 'receiver_name' => 'Secret Receiver', 'phone' => '099888777',
            'address' => 'Secret Street 99', 'price' => 12.34,
        ], $attrs));

        return [$driver, $order];
    }

    private function osrmReply(): array
    {
        return ['code' => 'Ok', 'routes' => [[
            'distance' => 3000, 'duration' => 600,
            'geometry' => ['coordinates' => [[104.9282, 11.5564], [104.9400, 11.5700]]],
        ]]];
    }

    // ── the progress view: no login, no private data ─────────────────────────

    public function test_anyone_can_follow_a_parcel_with_just_its_tracking_id(): void
    {
        $order = $this->makeOrder(['tracking_id' => self::STRONG_ID, 'status' => 'transit', 'branch' => 'Phnom Penh', 'receiver_branch' => 'Siem Reap']);

        $this->getJson('/api/track/'.self::STRONG_ID)
            ->assertOk()
            ->assertJsonPath('tracking.status', 'transit')
            ->assertJsonPath('tracking.trackingId', self::STRONG_ID)
            ->assertJsonPath('tracking.branch', 'Phnom Penh')
            ->assertJsonPath('tracking.receiverBranch', 'Siem Reap');
    }

    public function test_the_tracking_id_is_not_case_sensitive(): void
    {
        $this->makeOrder(['tracking_id' => self::STRONG_ID]);

        $this->getJson('/api/track/'.strtolower(self::STRONG_ID))->assertOk();
    }

    public function test_nothing_private_is_ever_shown(): void
    {
        [, $order] = $this->movingParcel();

        $body = $this->getJson('/api/track/'.self::STRONG_ID)->assertOk()->getContent();

        foreach (['Secret Customer', 'Secret Receiver', '099888777', 'Secret Street', '12.34', 'destLat', 'dest_lat', 'phone', 'address', 'price', 'driverName', 'driverUid'] as $private) {
            $this->assertStringNotContainsString($private, $body, "the public view must not contain '{$private}'");
        }
    }

    public function test_an_unknown_or_badly_typed_id_is_a_plain_not_found(): void
    {
        $this->getJson('/api/track/TRK-DOESNOTEXIST')->assertNotFound();
        $this->getJson('/api/track/ab')->assertNotFound();
        $this->getJson('/api/track/'.str_repeat('A', 80))->assertNotFound();
        $this->getJson('/api/track/TRK-ABC%20DEF')->assertNotFound();
    }

    public function test_the_timeline_shows_statuses_and_times_only_and_merges_repeats(): void
    {
        $order = $this->makeOrder(['tracking_id' => self::STRONG_ID, 'status' => 'transit']);
        $order->history()->create(['status' => 'pending',  'note' => 'Order created.',                               'time' => now()->subHours(5)]);
        $order->history()->create(['status' => 'approved', 'note' => 'Approved by Admin Dara',                       'time' => now()->subHours(4)]);
        $order->history()->create(['status' => 'approved', 'note' => 'Payment received in cash: $5.00 — recorded by Driver Sok', 'time' => now()->subHours(3)]);
        $order->history()->create(['status' => 'transit',  'note' => 'On the way',                                   'time' => now()->subHours(1)]);

        $res = $this->getJson('/api/track/'.self::STRONG_ID)->assertOk();

        $this->assertSame(['pending', 'approved', 'transit'], collect($res->json('tracking.history'))->pluck('status')->all());
        $this->assertStringNotContainsString('Dara', $res->getContent());
        $this->assertStringNotContainsString('Payment', $res->getContent());
        $this->assertStringNotContainsString('$5.00', $res->getContent());
    }

    public function test_a_parcel_on_the_move_advertises_live_tracking(): void
    {
        $this->movingParcel();
        $this->getJson('/api/track/'.self::STRONG_ID)->assertJsonPath('tracking.liveAvailable', true);

        $this->makeOrder(['tracking_id' => 'TRK-ZZZZZZZZ22', 'status' => 'pending']);
        $this->getJson('/api/track/TRK-ZZZZZZZZ22')->assertJsonPath('tracking.liveAvailable', false);
    }

    // ── live position ────────────────────────────────────────────────────────

    public function test_the_live_position_and_eta_are_shared_without_revealing_the_destination(): void
    {
        Http::fake(['*' => Http::response($this->osrmReply())]);
        [$driver] = $this->movingParcel();
        DriverLocation::create(['driver_id' => $driver->id, 'lat' => 11.5564, 'lng' => 104.9282]);

        $res = $this->getJson('/api/track/'.self::STRONG_ID.'/live')->assertOk();

        $res->assertJsonPath('live', true);
        $res->assertJsonPath('lat', 11.5564);
        $res->assertJsonPath('lng', 104.9282);
        $this->assertGreaterThanOrEqual(1, $res->json('etaMinutes'));
        $this->assertEqualsWithDelta(3.0, $res->json('distanceKm'), 0.01);
        // exactly these fields — in particular, nothing that says where the parcel is going
        $this->assertEqualsCanonicalizing(['live', 'lat', 'lng', 'updatedAt', 'etaMinutes', 'distanceKm'], array_keys($res->json()));
    }

    public function test_there_is_still_a_position_when_the_routing_server_is_down(): void
    {
        $this->fakeRoutingDown();
        [$driver] = $this->movingParcel();
        DriverLocation::create(['driver_id' => $driver->id, 'lat' => 11.5564, 'lng' => 104.9282]);

        $res = $this->getJson('/api/track/'.self::STRONG_ID.'/live')->assertOk();

        $res->assertJsonPath('live', true);
        $this->assertArrayNotHasKey('etaMinutes', $res->json());
    }

    public function test_old_guessable_tracking_ids_never_get_a_live_position(): void
    {
        [$driver] = $this->movingParcel(['tracking_id' => 'TRK-MABC123XYZ-2026']);   // the old format
        DriverLocation::create(['driver_id' => $driver->id, 'lat' => 11.5564, 'lng' => 104.9282]);

        $this->getJson('/api/track/TRK-MABC123XYZ-2026')->assertOk()->assertJsonPath('tracking.liveAvailable', false);
        $this->getJson('/api/track/TRK-MABC123XYZ-2026/live')->assertOk()->assertJsonPath('live', false);
    }

    public function test_no_live_position_once_the_parcel_is_delivered(): void
    {
        [$driver] = $this->movingParcel(['status' => 'delivered']);
        DriverLocation::create(['driver_id' => $driver->id, 'lat' => 11.5564, 'lng' => 104.9282]);

        $this->getJson('/api/track/'.self::STRONG_ID.'/live')->assertOk()->assertJsonPath('live', false);
    }

    public function test_no_live_position_before_pickup(): void
    {
        [$driver] = $this->movingParcel(['status' => 'assigned']);
        DriverLocation::create(['driver_id' => $driver->id, 'lat' => 11.5564, 'lng' => 104.9282]);

        $this->getJson('/api/track/'.self::STRONG_ID.'/live')->assertOk()->assertJsonPath('live', false);
    }

    public function test_a_stale_gps_fix_is_not_shown(): void
    {
        [$driver] = $this->movingParcel();
        DriverLocation::create(['driver_id' => $driver->id, 'lat' => 11.5564, 'lng' => 104.9282]);
        DriverLocation::where('driver_id', $driver->id)->update(['updated_at' => now()->subMinutes(10)]);

        $this->getJson('/api/track/'.self::STRONG_ID.'/live')->assertOk()->assertJsonPath('live', false);
    }

    public function test_no_position_when_the_driver_has_never_sent_one(): void
    {
        $this->movingParcel();

        $this->getJson('/api/track/'.self::STRONG_ID.'/live')->assertOk()->assertJsonPath('live', false);
    }

    // ── tracking IDs of new orders ───────────────────────────────────────────

    public function test_new_orders_get_unguessable_tracking_ids(): void
    {
        $this->fakeRoutingDown();
        Sanctum::actingAs($this->makeUser('customer'));

        $ids = [];
        for ($i = 0; $i < 3; $i++) {
            $res = $this->postJson('/api/orders', $this->directOrderPayload())->assertCreated();
            $ids[] = $res->json('order.trackingId');
        }

        foreach ($ids as $id) {
            $this->assertMatchesRegularExpression('/^TRK-[A-HJ-NP-Z2-9]{10}$/', $id);
        }
        $this->assertCount(3, array_unique($ids));
    }

    public function test_the_tracking_endpoints_are_rate_limited(): void
    {
        $last = null;
        for ($i = 0; $i < 35; $i++) {
            $last = $this->getJson('/api/track/TRK-NOTREALXX'.$i);
        }

        $last->assertStatus(429);
    }
}
