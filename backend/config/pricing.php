<?php

// The ONE place delivery prices are decided. The server computes every order's
// price from these numbers — the browser's figure is only a preview and is ignored.
// Adjust to your real rates (currency = whatever you charge in, e.g. USD).
return [

    // Door-to-door: a driver collects from the sender's pin and delivers to the receiver's pin.
    /*
    'direct' => [
        'base_fee'  => 0,
        'per_kg'    => 0.01,
        'per_km'    => 0.01,
        'min_price' => 0.01,
    ],
*/
    
        'direct' => [
        'base_fee'  => 1.50,
        'per_kg'    => 0.60,
        'per_km'    => 0.15,
        'min_price' => 2.00,
    ],
    
    // Branch drop-off: customer drops the parcel at a branch, parcels are batched between
    // branches, so the trip cost is shared — always cheaper.
    'consolidated' => [
        'base_fee'  => 0.50,
        'per_kg'    => 0.05,
        'per_km'    => 0.01,
        'min_price' => 1.00,
    ],

    // Safety net: for the same weight and distance, branch drop-off may never cost more
    // than this share of the direct price (0.85 = at least 15% cheaper), even if the rates
    // above are edited carelessly.
    'consolidated_max_ratio' => 0.85,

    // When the routing server is unreachable, road distance is estimated as
    // straight-line distance x this factor.
    'road_factor' => 1.3,
];
