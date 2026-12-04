<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    // POST /api/register  — always creates a 'customer' account (same as old register())
    public function register(Request $request)
    {
        $data = Validator::make($request->all(), [
            'username' => ['required', 'string', 'max:255'],
            'email'    => ['required', 'email', 'unique:users,email'],
            'phone'    => ['nullable', 'string', 'max:50'],
            'password' => ['required', 'string', 'min:6'],
        ])->validate();

        $user = User::create([
            'username' => $data['username'],
            'email'    => $data['email'],
            'phone'    => $data['phone'] ?? null,
            'address'  => '',
            'password' => Hash::make($data['password']),
            'role'     => 'customer',
        ]);

        $token = $user->createToken('domexpress')->plainTextToken;

        return response()->json([
            'token' => $token,
            'user'  => $this->userPayload($user),
        ], 201);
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

        $token = $user->createToken('domexpress')->plainTextToken;

        return response()->json([
            'token' => $token,
            'user'  => $this->userPayload($user),
        ]);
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

    // POST /api/auth/google  — sign in OR sign up with a Google access token
    public function google(Request $request)
    {
        $data = $request->validate(['access_token' => ['required', 'string']]);

        // 1) The token must have been issued to OUR Google client (blocks tokens made for other apps)
        $check = Http::get('https://oauth2.googleapis.com/tokeninfo', ['access_token' => $data['access_token']]);
        if (! $check->ok() || $check->json('aud') !== config('services.google.client_id')) {
            return response()->json(['message' => 'Invalid Google token.'], 422);
        }

        // 2) Read the profile and require a verified email
        $info = Http::withToken($data['access_token'])->get('https://www.googleapis.com/oauth2/v3/userinfo');
        if (! $info->ok() || ! $info->json('email') || ! filter_var($info->json('email_verified'), FILTER_VALIDATE_BOOLEAN)) {
            return response()->json(['message' => 'Google account has no verified email.'], 422);
        }

        $email = strtolower($info->json('email'));
        $user  = User::where('email', $email)->first();
        $isNew = false;

        // 3) First time → sign up as a customer (random password: they sign in with Google)
        if (! $user) {
            $isNew = true;
            $user = User::create([
                'username' => $info->json('name') ?: Str::before($email, '@'),
                'email'    => $email,
                'phone'    => null,
                'address'  => '',
                'password' => Hash::make(Str::random(40)),
                'role'     => 'customer',
            ]);
        }

        return response()->json([
            'token' => $user->createToken('domexpress')->plainTextToken,
            'user'  => $this->userPayload($user),
            'isNew' => $isNew,
        ], $isNew ? 201 : 200);
    }
}
