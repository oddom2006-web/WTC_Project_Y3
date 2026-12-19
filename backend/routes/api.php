<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BranchController;
use App\Http\Controllers\Api\DriverLocationController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\PublicTrackingController;
use App\Http\Controllers\Api\QuoteController;
use App\Http\Controllers\Api\RouteController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Route;

// ── Public ────────────────────────────────────────────────────────────────
// Throttled: a few attempts a minute per visitor stops password guessing and email flooding.
Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
Route::post('/login',    [AuthController::class, 'login'])->middleware('throttle:10,1');
Route::post('/auth/google',      [AuthController::class, 'google'])->middleware('throttle:20,1');
Route::post('/forgot-password',  [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
Route::post('/reset-password',   [AuthController::class, 'resetPassword'])->middleware('throttle:10,1');

// Public parcel tracking — no account needed, keyed by the tracking ID. Own named limits (see AppServiceProvider)
// so the page's live polling never uses up the login / password-reset allowance.
Route::get('/track/{trackingId}',      [PublicTrackingController::class, 'show'])->middleware('throttle:track');
Route::get('/track/{trackingId}/live', [PublicTrackingController::class, 'live'])->middleware('throttle:track-live');

// ── Authenticated (Sanctum bearer token) ────────────────────────────────────
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me',      [AuthController::class, 'me']);

    // Users
    Route::get('/users',        [UserController::class, 'index']);   // ?role=driver
    Route::get('/users/{user}', [UserController::class, 'show']);
    Route::patch('/users/{user}', [UserController::class, 'update']);
    Route::post('/users', [UserController::class, 'store'])->middleware('role:admin');       // Add Driver / Add Employee
    Route::delete('/users/{user}', [UserController::class, 'destroy'])->middleware('role:admin');

    // Orders
    Route::get('/orders',             [OrderController::class, 'index']);
    Route::get('/orders/{orderId}',   [OrderController::class, 'show']);
    Route::post('/orders',            [OrderController::class, 'store']);
    Route::patch('/orders/{orderId}', [OrderController::class, 'update']);
    Route::post('/orders/{orderId}/status', [OrderController::class, 'updateStatus']);
    Route::delete('/orders/{orderId}', [OrderController::class, 'destroy'])->middleware('role:admin');

    // Branches
    Route::get('/branches', [BranchController::class, 'index']);
    Route::post('/branches', [BranchController::class, 'store'])->middleware('role:admin');
    Route::patch('/branches/{branch}', [BranchController::class, 'update'])->middleware('role:admin');
    Route::delete('/branches/{branch}', [BranchController::class, 'destroy'])->middleware('role:admin');

    // Notifications
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
    Route::post('/notifications', [NotificationController::class, 'store']);
    Route::patch('/notifications/mark-all-read', [NotificationController::class, 'markAllRead']);

    // Live tracking
    Route::post('/driver/location', [DriverLocationController::class, 'store'])->middleware('role:driver');
    Route::get('/driver-locations', [DriverLocationController::class, 'index'])->middleware('role:admin');

    // Road route + ETA between two points (proxy to OSRM, cached, rate-limited)
    Route::get('/route', [RouteController::class, 'show'])->middleware('throttle:60,1');

    // Price preview for the order form (the server recomputes the real price on create)
    Route::post('/quote', [QuoteController::class, 'show'])->middleware('throttle:60,1');

    // Payments — the ONLY way an order becomes "paid" (see PaymentService)
    Route::get('/payments/config', [PaymentController::class, 'config']);
    Route::get('/payments/{payment}', [PaymentController::class, 'show'])->middleware('throttle:120,1');
    Route::get('/orders/{orderId}/payments', [PaymentController::class, 'index']);
    Route::post('/orders/{orderId}/payments/online', [PaymentController::class, 'online'])->middleware('throttle:20,1');
    Route::post('/orders/{orderId}/payments/collect', [PaymentController::class, 'collect'])->middleware('throttle:30,1');
    Route::post('/orders/{orderId}/payments/override', [PaymentController::class, 'override'])->middleware('role:admin');
    Route::get('/orders/{orderId}/location', [DriverLocationController::class, 'show']);

    // Reverb/Echo private-channel authorization — Bearer-token based since we
    // don't use Sanctum's cookie/SPA mode (see AuthContext.tsx on the frontend).
    Route::post('/broadcasting/auth', fn (Request $request) => Broadcast::auth($request));
});

// ABA PayWay tells us a QR was paid (public on purpose — the body is never trusted, we re-check with ABA)
Route::post('/webhooks/payway', [PaymentController::class, 'paywayWebhook'])->middleware('throttle:60,1');

// Required for Broadcast::channel() registrations in routes/channels.php to
// take effect — Laravel's minimal skeleton doesn't auto-load this file the
// way older versions' BroadcastServiceProvider used to.
require __DIR__.'/channels.php';
