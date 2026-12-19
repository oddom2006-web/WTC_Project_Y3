<?php

// Road routing for the live maps (distance, driving time, route line).
// Read through config() — not env() — so it still works after `config:cache`.
return [

    // OSRM-compatible server. The public demo server is fine for development
    // (light use only, car profile only). For production, run your own OSRM and
    // point ROUTING_URL at it, e.g. http://osrm:5000
    'url' => env('ROUTING_URL', 'https://router.project-osrm.org'),

    // OSRM reports free-flow car speeds. Phnom Penh traffic and motorbike stops
    // make real trips slower, so the ETA is stretched by this factor.
    'eta_factor' => (float) env('ROUTE_ETA_FACTOR', 1.3),

    'timeout' => (int) env('ROUTING_TIMEOUT', 6),
];
