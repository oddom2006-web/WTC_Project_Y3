<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Auth\GoogleAuthException;
use App\Services\Auth\GoogleIdTokenVerifier;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    // POST /api/register  — always creates a 'customer' account
    public function register(Request $request)
    {
        $data = Validator::make($request->all(), [
            'username' => ['required', 'string', 'max:255'],
            'email'    => ['required', 'email', 'unique:users,email'],
            'phone'    => ['nullable', 'string', 'max:50'],
            'password' => ['required', 'string', 'min:8'],
        ])->validate();

        $user = User::create([
            'username' => $data['username'],
            'email'    => $data['email'],
            'phone'    => $data['phone'] ?? null,
            'address'  => '',
            'password' => Hash::make($data['password']),
            'role'     => 'customer',
        ]);

        return $this->session($user, 201);
    }

    // POST /api/login
    public function login(Request $request)
    {
        $data = $request->validate([
            'email'    => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', $data['email'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Invalid credentials.'], 422);
        }

        return $this->session($user);
    }

    // POST /api/auth/google  { credential }  — the ID token from the "Sign in with Google" button
    public function google(Request $request, GoogleIdTokenVerifier $google)
    {
        $data = $request->validate(['credential' => ['required', 'string', 'max:4096']]);

        try {
            $claims = $google->verify($data['credential']);
        } catch (GoogleAuthException $e) {
            return response()->json(['message' => $e->getMessage()], $e->status);
        }

        $googleId = (string) $claims['sub'];
        $email    = Str::lower((string) $claims['email']);

        $user = User::where('google_id', $googleId)->first();

        if (! $user) {
            $existing = User::where('email', $email)->first();

            if ($existing) {
                // Google may only log in CUSTOMER accounts. A driver/employee/admin row could carry a
                // mistyped email, and that must never hand their access to a stranger.
                if (! $existing->isCustomer()) {
                    return response()->json(['message' => 'Staff accounts must sign in with their email and password.'], 403);
                }

                // Same email as an account made with a password. Google has just proved this person owns
                // the mailbox, so link it — but the old password may have been set by someone else who
                // signed up with this address first (nobody verifies emails at sign-up), so it is
                // invalidated and every old session is signed out. The owner can still use Google, or
                // "Forgot password" to choose a new password.
                $existing->forceFill([
                    'google_id' => $googleId,
                    'password'  => Hash::make(Str::random(40)),
                ])->save();
                $existing->tokens()->delete();
                $user = $existing;
            } else {
                $user = User::create([
                    'username' => Str::limit((string) ($claims['name'] ?? Str::before($email, '@')), 60, ''),
                    'email'    => $email,
                    'address'  => '',
                    'password' => Hash::make(Str::random(40)),   // no password until they choose one via "Forgot password"
                    'role'     => 'customer',
                ]);
                $user->forceFill(['google_id' => $googleId])->save();
            }
        } elseif (! $user->isCustomer()) {
            return response()->json(['message' => 'Staff accounts must sign in with their email and password.'], 403);
        }

        return $this->session($user);
    }

    // POST /api/forgot-password  { email }
    // Always answers the same way, so nobody can use this to find out which emails have an account.
    public function forgotPassword(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email']]);

        try {
            Password::sendResetLink(['email' => Str::lower($data['email'])]);
        } catch (\Throwable $e) {
            // Mail server down / misconfigured: the caller learns nothing, the admin finds it in the log.
            Log::error('Password reset email could not be sent: '.$e->getMessage());
        }

        return response()->json([
            'message' => 'If that email has an account, we have sent a link to reset the password. Check your inbox and spam folder.',
        ]);
    }

    // POST /api/reset-password  { token, email, password, password_confirmation }
    public function resetPassword(Request $request)
    {
        $data = $request->validate([
            'token'    => ['required', 'string'],
            'email'    => ['required', 'email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $status = Password::reset(
            [
                'email'                 => $data['email'],
                'password'              => $data['password'],
                'password_confirmation' => $request->input('password_confirmation'),
                'token'                 => $data['token'],
            ],
            function (User $user, string $password) {
                $user->forceFill(['password' => Hash::make($password)])->setRememberToken(Str::random(60));
                $user->save();
                $user->tokens()->delete();            // sign out everywhere — whoever had the old password is out
                event(new PasswordReset($user));
            }
        );

        if ($status !== Password::PASSWORD_RESET) {
            return response()->json(['message' => 'This reset link is invalid or has expired. Please request a new one.'], 422);
        }

        return response()->json(['message' => 'Your password has been changed. You can sign in now.']);
    }

    // POST /api/logout
    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json(['message' => 'Logged out.']);
    }

    // GET /api/me — used on app load instead of Firebase's onAuthStateChanged
    public function me(Request $request)
    {
        return response()->json(['user' => $this->userPayload($request->user())]);
    }

    private function session(User $user, int $status = 200)
    {
        return response()->json([
            'token' => $user->createToken('domexpress')->plainTextToken,
            'user'  => $this->userPayload($user),
        ], $status);
    }

    private function userPayload(User $user): array
    {
        return [
            'uid'       => (string) $user->id,
            'username'  => $user->username,
            'email'     => $user->email,
            'phone'     => $user->phone,
            'address'   => $user->address,
            'role'      => $user->role,
            'vehicle'   => $user->vehicle,
            'branch'    => $user->branch,
            'status'    => $user->status,
            'createdAt' => $user->created_at?->toISOString(),
        ];
    }
}
