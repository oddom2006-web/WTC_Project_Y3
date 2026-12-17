<?php

namespace App\Providers;

use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        // The link in the "reset your password" email opens the website's page, not the API.
        ResetPassword::createUrlUsing(function ($user, string $token) {
            $base = rtrim((string) config('social.frontend_url'), '/');

            return $base.'/reset-password?token='.$token.'&email='.urlencode($user->getEmailForPasswordReset());
        });

        // Public parcel tracking has its own named allowances (per visitor IP). With the plain "throttle:30,1"
        // style, every route shares ONE counter per visitor, so a tracking page polling every few seconds
        // could lock the same person out of logging in.
        RateLimiter::for('track',      fn (Request $request) => Limit::perMinute(30)->by($request->ip()));
        RateLimiter::for('track-live', fn (Request $request) => Limit::perMinute(90)->by($request->ip()));
    }
}
