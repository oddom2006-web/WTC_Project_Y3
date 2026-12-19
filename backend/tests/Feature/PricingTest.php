<?php

namespace Tests\Feature;

use App\Services\PricingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\Concerns\Fixtures;
use Tests\TestCase;

class PricingTest extends TestCase
{
    use RefreshDatabase, Fixtures;

    protected function setUp(): void
    {
        parent::setUp();

        // These tests use their OWN known rates, so they pass whatever prices you have configured for real
        // (for example tiny test prices in config/pricing.php).
        config([
            'pricing.direct'                 => ['base_fee' => 1.50, 'per_kg' => 0.60, 'per_km' => 0.15, 'min_price' => 2.00],
            'pricing.consolidated'           => ['base_fee' => 0.50, 'per_kg' => 0.35, 'per_km' => 0.05, 'min_price' => 1.00],
            'pricing.consolidated_max_ratio' => 0.85,
            'pricing.road_factor'            => 1.3,
        ]);
    }

    private function osrmReply(int $metres): array
    {
        return [
            'code'   => 'Ok',
            'routes' => [[
                'distance' => $metres,
                'duration' => 600,
                'geometry' => ['coordinates' => [[104.9282, 11.5564], [104.9400, 11.5700]]],
            ]],
        ];
    }

    public function test_branch_drop_off_is_always_cheaper_than_direct_delivery(): void
    {
        $this->fakeRoutingDown(); // straight-line estimate, no network
        $pricing = app(PricingService::class);
        $from    = ['lat' => 11.5564, 'lng' => 104.9282];

        foreach ([0.1, 0.5, 1, 5, 20, 100] as $kg) {
            foreach ([0.0, 0.02, 0.5, 3.0] as $delta) {
                $to      = ['lat' => $from['lat'] + $delta, 'lng' => $from['lng'] + $delta];
                $direct  = $pricing->quote('direct', $kg, $from, $to)['price'];
                $dropOff = $pricing->quote('consolidated', $kg, $from, $to)['price'];

                $this->assertLessThan($direct, $dropOff, "branch drop-off must be cheaper ({$kg} kg, delta {$delta})");
            }
        }
    }

    public function test_the_price_uses_the_road_distance_when_routing_works(): void
    {
        Http::fake(['*' => Http::response($this->osrmReply(5000))]);
        $pricing = app(PricingService::class);
        $from    = ['lat' => 11.5564, 'lng' => 104.9282];
        $to      = ['lat' => 11.5700, 'lng' => 104.9400];

        $direct = $pricing->quote('direct', 1, $from, $to);
        $this->assertSame('road', $direct['basis']);
        $this->assertEqualsWithDelta(5.0, $direct['distanceKm'], 0.01);
        $this->assertEqualsWithDelta(2.85, $direct['price'], 0.001);    // 1.50 + 0.60×1 kg + 0.15×5 km

        $dropOff = $pricing->quote('consolidated', 1, $from, $to);
        $this->assertEqualsWithDelta(1.10, $dropOff['price'], 0.001);   // 0.50 + 0.35×1 kg + 0.05×5 km
        $this->assertEqualsWithDelta(2.85, $dropOff['directPrice'], 0.001);
    }

    public function test_a_careless_rate_cannot_make_drop_off_dearer_than_the_safety_cap(): void
    {
        Http::fake(['*' => Http::response($this->osrmReply(5000))]);
        config(['pricing.consolidated.per_km' => 10.0]);
        $pricing = app(PricingService::class);
        $from    = ['lat' => 11.5564, 'lng' => 104.9282];
        $to      = ['lat' => 11.5700, 'lng' => 104.9400];

        $dropOff = $pricing->quote('consolidated', 1, $from, $to);

        $this->assertEqualsWithDelta(2.42, $dropOff['price'], 0.001);   // 85% of the direct 2.85
        $this->assertLessThan($pricing->quote('direct', 1, $from, $to)['price'], $dropOff['price']);
    }

    public function test_without_coordinates_only_base_fee_and_weight_count(): void
    {
        $pricing = app(PricingService::class);

        $q = $pricing->quote('direct', 2, null, null);

        $this->assertNull($q['distanceKm']);
        $this->assertSame('none', $q['basis']);
        $this->assertEqualsWithDelta(2.70, $q['price'], 0.001);          // 1.50 + 0.60×2 kg
    }

    public function test_tiny_parcels_still_pay_the_minimum(): void
    {
        $pricing = app(PricingService::class);

        $this->assertEqualsWithDelta(2.00, $pricing->quote('direct', 0.1, null, null)['price'], 0.001);
        $this->assertEqualsWithDelta(1.00, $pricing->quote('consolidated', 0.1, null, null)['price'], 0.001);
    }

    public function test_the_quote_endpoint_needs_a_login_and_returns_a_price(): void
    {
        $this->fakeRoutingDown();

        $this->postJson('/api/quote', ['serviceType' => 'direct', 'weight' => 1])->assertUnauthorized();

        \Laravel\Sanctum\Sanctum::actingAs($this->makeUser('customer'));
        $this->postJson('/api/quote', ['serviceType' => 'direct', 'weight' => 1])
            ->assertOk()
            ->assertJsonStructure(['price', 'distanceKm', 'basis', 'directPrice']);
    }
}
