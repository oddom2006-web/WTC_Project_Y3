<?php

namespace Tests\Feature;

use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Tests\Concerns\Fixtures;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase, Fixtures;

    // ── register / login ─────────────────────────────────────────────────────

    public function test_registering_needs_a_password_of_eight_characters(): void
    {
        $base = ['username' => 'New Person', 'email' => 'new@test.local'];

        $this->postJson('/api/register', $base + ['password' => 'short'])->assertUnprocessable();

        $this->postJson('/api/register', $base + ['password' => 'longenough1'])
            ->assertCreated()
            ->assertJsonPath('user.role', 'customer')
            ->assertJsonStructure(['token', 'user' => ['uid', 'email', 'role']]);
    }

    public function test_the_same_email_cannot_register_twice(): void
    {
        $this->makeUser('customer', ['email' => 'taken@test.local']);

        $this->postJson('/api/register', ['username' => 'Copy', 'email' => 'taken@test.local', 'password' => 'longenough1'])
            ->assertUnprocessable();
    }

    public function test_login_works_with_the_right_password_only(): void
    {
        $user = $this->makeUser('customer', ['email' => 'me@test.local']);

        $this->postJson('/api/login', ['email' => 'me@test.local', 'password' => 'wrong-password'])->assertUnprocessable();

        $this->postJson('/api/login', ['email' => 'me@test.local', 'password' => 'password123'])
            ->assertOk()
            ->assertJsonPath('user.uid', (string) $user->id)
            ->assertJsonStructure(['token']);
    }

    public function test_login_is_rate_limited(): void
    {
        $this->makeUser('customer', ['email' => 'target@test.local']);

        $last = null;
        for ($i = 0; $i < 12; $i++) {
            $last = $this->postJson('/api/login', ['email' => 'target@test.local', 'password' => 'guess-'.$i]);
        }

        $last->assertStatus(429);
    }

    // ── forgot / reset password ──────────────────────────────────────────────

    public function test_forgot_password_emails_real_accounts_but_answers_everyone_the_same(): void
    {
        Notification::fake();
        $user = $this->makeUser('customer', ['email' => 'real@test.local']);

        $known   = $this->postJson('/api/forgot-password', ['email' => 'real@test.local'])->assertOk();
        $unknown = $this->postJson('/api/forgot-password', ['email' => 'nobody@test.local'])->assertOk();

        $this->assertSame($known->json('message'), $unknown->json('message'));
        Notification::assertSentTo($user, ResetPassword::class);
        Notification::assertSentTimes(ResetPassword::class, 1);
    }

    public function test_the_reset_link_points_at_the_website(): void
    {
        Notification::fake();
        $user = $this->makeUser('customer', ['email' => 'real@test.local']);

        $this->postJson('/api/forgot-password', ['email' => 'real@test.local'])->assertOk();

        Notification::assertSentTo($user, ResetPassword::class, function ($notification) use ($user) {
            $url = $notification->toMail($user)->actionUrl;

            return str_starts_with($url, 'http://localhost:3000/reset-password?token=')
                && str_contains($url, 'email=real%40test.local');
        });
    }

    public function test_a_reset_link_changes_the_password_once_and_signs_everyone_out(): void
    {
        $user = $this->makeUser('customer');
        $user->createToken('old-session');
        $token = Password::createToken($user);
        $body  = ['token' => $token, 'email' => $user->email, 'password' => 'brandnew123', 'password_confirmation' => 'brandnew123'];

        $this->postJson('/api/reset-password', $body)->assertOk();

        $this->assertTrue(Hash::check('brandnew123', $user->fresh()->password));
        $this->assertSame(0, $user->tokens()->count());

        // the same link cannot be used a second time
        $this->postJson('/api/reset-password', $body)->assertUnprocessable();
    }

    public function test_a_wrong_reset_token_is_refused(): void
    {
        $user = $this->makeUser('customer');

        $this->postJson('/api/reset-password', [
            'token' => 'not-a-real-token', 'email' => $user->email, 'password' => 'brandnew123', 'password_confirmation' => 'brandnew123',
        ])->assertUnprocessable();

        $this->assertTrue(Hash::check('password123', $user->fresh()->password));
    }

    public function test_the_new_password_must_be_long_enough_and_confirmed(): void
    {
        $user  = $this->makeUser('customer');
        $token = Password::createToken($user);

        $this->postJson('/api/reset-password', ['token' => $token, 'email' => $user->email, 'password' => 'short', 'password_confirmation' => 'short'])
            ->assertUnprocessable();

        $this->postJson('/api/reset-password', ['token' => $token, 'email' => $user->email, 'password' => 'brandnew123', 'password_confirmation' => 'different123'])
            ->assertUnprocessable();
    }
}
