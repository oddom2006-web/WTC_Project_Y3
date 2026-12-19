<?php

return [

    // "Sign in with Google". Only the public Client ID is needed — there is no client secret in this flow.
    // Create it at console.cloud.google.com → APIs & Services → Credentials → OAuth client ID (Web application).
    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
    ],

    // Where the website lives — password-reset emails link here (/reset-password?token=…).
    'frontend_url' => env('APP_FRONTEND_URL', 'http://localhost:3000'),
];
