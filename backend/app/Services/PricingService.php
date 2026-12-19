<?php

namespace App\Services;

use App\Models\Branch;

/**
 * Decides what a delivery costs. Rates live in config/pricing.php.
 *  - direct       : price by road distance between the sender's pin and the receiver's pin
 *  - consolidated : branch drop-off; price by road distance between the two branches,
 *                   guaranteed cheaper than direct for the same parcel and distance
 */
class PricingService
{
    public function __construct(private RoutingService $routing) {}

    /**
     * @param  array{lat:float,lng:float}|null  $from
     * @param  array{lat:float,lng:float}|null  $to
     * @return array{price:float,distanceKm:?float,basis:string,directPrice:?float}
     *         basis: 'road' (routing server), 'estimated' (straight line x factor) or 'none' (no coordinates)
     */
    public function quote(string $serviceType, float $weightKg, ?array $from, ?array $to): array
    {
        $distanceKm = null;
        $basis      = 'none';

        if ($from && $to) {
            $route = $this->routing->route($from['lat'], $from['lng'], $to['lat'], $to['lng'], 600);
            if ($route) {
                $distanceKm = $route['distanceM'] / 1000;
                $basis      = 'road';
            } else {
                $distanceKm = $this->haversineKm($from, $to) * (float) config('pricing.road_factor', 1.3);
                $basis      = 'estimated';
            }
        }

        $price       = $this->priceFor($serviceType, $weightKg, $distanceKm);
        $directPrice = null;

        if ($serviceType === 'consolidated') {
            $directPrice = $this->priceFor('direct', $weightKg, $distanceKm);
            $cap         = round($directPrice * (float) config('pricing.consolidated_max_ratio', 0.85), 2);
            $price       = min($price, $cap);
        }

        return [
            'price'       => $price,
            'distanceKm'  => $distanceKm !== null ? round($distanceKm, 1) : null,
            'basis'       => $basis,
            'directPrice' => $directPrice,
        ];
    }

    private function priceFor(string $serviceType, float $weightKg, ?float $distanceKm): float
    {
        $r = config("pricing.{$serviceType}");
        $p = $r['base_fee'] + $weightKg * $r['per_kg'] + ($distanceKm ?? 0) * $r['per_km'];

        return round(max($p, $r['min_price']), 2);
    }

    /** @return array{lat:float,lng:float}|null  the branch's map position, or null if it has none yet */
    public function pointForBranch(?string $name): ?array
    {
        if (! $name) {
            return null;
        }
        $b = Branch::where('name', $name)->first();

        return ($b && $b->lat !== null && $b->lng !== null)
            ? ['lat' => (float) $b->lat, 'lng' => (float) $b->lng]
            : null;
    }

    /** Name of the branch closest to a point (only branches that have a location), or null. */
    public function nearestBranchName(?array $point): ?string
    {
        if (! $point) {
            return null;
        }

        $best = null;
        $bestKm = INF;
        foreach (Branch::whereNotNull('lat')->whereNotNull('lng')->get() as $b) {
            $km = $this->haversineKm($point, ['lat' => (float) $b->lat, 'lng' => (float) $b->lng]);
            if ($km < $bestKm) {
                $bestKm = $km;
                $best   = $b->name;
            }
        }

        return $best;
    }

    private function haversineKm(array $a, array $b): float
    {
        $r    = 6371.0;
        $dLat = deg2rad($b['lat'] - $a['lat']);
        $dLng = deg2rad($b['lng'] - $a['lng']);
        $h    = sin($dLat / 2) ** 2 + cos(deg2rad($a['lat'])) * cos(deg2rad($b['lat'])) * sin($dLng / 2) ** 2;

        return 2 * $r * asin(sqrt($h));
    }
}
