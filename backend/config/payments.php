<?php

// Online payment settings. Nothing here is a secret by itself — put the real values in
// backend/.env.docker (BAKONG_*, PAYWAY_*). A method stays hidden in the app until it is
// enabled AND its credentials are filled in.
return [

    'currency'       => env('PAYMENT_CURRENCY', 'USD'),      // USD or KHR — must match your order prices
    'expire_minutes' => (int) env('PAYMENT_EXPIRE_MINUTES', 10),   // how long a QR can be paid

    // ── Bakong KHQR ────────────────────────────────────────────────────────────
    // Works with every Bakong-connected app (ABA, ACLEDA, Wing, Bakong…). The money goes straight
    // to YOUR Bakong account. The server confirms payments by asking Bakong (check_transaction_by_md5).
    // Bakong's production API only answers requests coming from servers inside Cambodia.
    'bakong' => [
        'enabled'        => (bool) env('BAKONG_ENABLED', false),
        'base_url'       => env('BAKONG_API_URL', 'https://api-bakong.nbc.gov.kh'),
        'token'          => env('BAKONG_TOKEN'),                      // from api-bakong.nbc.gov.kh/register
        'account_type'   => env('BAKONG_ACCOUNT_TYPE', 'individual'), // individual | merchant
        'account_id'     => env('BAKONG_ACCOUNT_ID'),                 // e.g. yourname@aclb
        'account_phone'  => env('BAKONG_ACCOUNT_PHONE'),              // optional (individual)
        'merchant_id'    => env('BAKONG_MERCHANT_ID'),                // merchant accounts only
        'acquiring_bank' => env('BAKONG_ACQUIRING_BANK'),             // merchant accounts (and optional for individual)
        'merchant_name'  => env('BAKONG_MERCHANT_NAME', 'DOM Express'),
        'merchant_city'  => env('BAKONG_MERCHANT_CITY', 'Phnom Penh'),
    ],

    // ── ABA PayWay (ABA Pay / ABA KHQR) ────────────────────────────────────────
    // Needs a PayWay merchant profile. Register a free sandbox at developer.payway.com.kh.
    'payway' => [
        'enabled'            => (bool) env('PAYWAY_ENABLED', false),
        'base_url'           => env('PAYWAY_BASE_URL', 'https://checkout-sandbox.payway.com.kh'),
        'merchant_id'        => env('PAYWAY_MERCHANT_ID'),
        'api_key'            => env('PAYWAY_API_KEY'),
        'qr_template'        => env('PAYWAY_QR_TEMPLATE', 'template3_color'),
        // plain = "3.3"  |  fixed2 = "3.30" — how the amount is written inside the signature.
        // If the sandbox answers "Wrong Hash" (code 1), flip this and try again.
        'amount_hash_format' => env('PAYWAY_AMOUNT_HASH_FORMAT', 'plain'),
        // Optional. Must be a public https address ABA can reach (not localhost). Without it the app
        // simply asks ABA "is it paid yet?" every few seconds, which works fine.
        'callback_url'       => env('PAYWAY_CALLBACK_URL'),
    ],
];
