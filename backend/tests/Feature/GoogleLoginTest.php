<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\Concerns\Fixtures;
use Tests\TestCase;

/**
 * Google sign-in, tested without Google: the tests make their own signing key, pretend that key is
 * Google's, and sign tokens with it — so the real checking code runs for real.
 */
class GoogleLoginTest extends TestCase
{
    use RefreshDatabase, Fixtures;

    /** @var \OpenSSLAsymmetricKey|false */
    private $key;

    protected function setUp(): void
    {
        parent::setUp();

        config(['social.google.client_id' => 'test-client-id']);

        $this->key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        if ($this->key === false) {
            $this->markTestSkipped('This PHP cannot create RSA keys (OpenSSL is not configured).');
        }

        $publicPem = openssl_pkey_get_details($this->key)['key'];
        Http::fake(['www.googleapis.com/oauth2/v1/certs' => Http::response(['test-kid' => $publicPem])]);
    }

    private function token(array $claims = [], string $kid = 'test-kid', $signWith = null): string
    {
        $header  = ['alg' => 'RS256', 'kid' => $kid, 'typ' => 'JWT'];
        $payload = array_merge([
            'iss' => 'https://accounts.google.com', 'aud' => 'test-client-id', 'sub' => 'g-123',
            'email' => 'new@test.local', 'email_verified' => true, 'name' => 'New Person', 'exp' => time() + 3600,
        ], $claims);

        $b64  = fn (string $d) => rtrim(strtr(base64_encode($d), '+/', '-_'), '=');
        $data = $b64(json_encode($header)).'.'.$b64(json_encode($payload));
        openssl_sign($data, $signature, $signWith ?? $this->key, OPENSSL_ALGO_SHA256);

        return $data.'.'.$b64($signature);
    }

    private function signIn(string $credential)
    {
        return $this->postJson('/api/auth/google', ['credential' => $credential]);
    }

    public function test_a_first_time_google_user_becomes_a_customer(): void
    {
        $this->signIn($this->token())
            ->assertOk()
            ->assertJsonPath('user.role', 'customer')
            ->assertJsonPath('user.email', 'new@test.local')
            ->assertJsonStructure(['token']);

        $user = User::where('email', 'new@test.local')->first();
        $this->assertSame('g-123', $user->google_id);
        $this->assertSame('New Person', $user->username);
    }

    public function test_the_same_google_account_signs_into_the_same_user(): void
    {
        $this->signIn($this->token())->assertOk();
        $this->signIn($this->token())->assertOk();

        $this->assertSame(1, User::where('google_id', 'g-123')->count());
    }

    public function test_an_existing_customer_is_linked_and_their_old_password_stops_working(): void
    {
        $existing = $this->makeUser('customer', ['email' => 'old@test.local', 'password' => Hash::make('oldpass123')]);
        $old      = $existing->createToken('old-session');

        $this->signIn($this->token(['sub' => 'g-9', 'email' => 'old@test.local']))->assertOk();

        $fresh = $existing->fresh();
        $this->assertSame('g-9', $fresh->google_id);
        $this->assertFalse(Hash::check('oldpass123', $fresh->password));
        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $old->accessToken->id]);
    }

    public function test_google_cannot_sign_into_a_staff_account(): void
    {
        $driver = $this->makeUser('driver', ['email' => 'driver@test.local']);

        $this->signIn($this->token(['email' => 'driver@test.local']))->assertForbidden();

        $this->assertNull($driver->fresh()->google_id);
    }

    public function test_a_token_made_for_another_website_is_refused(): void
    {
        $this->signIn($this->token(['aud' => 'someone-elses-client-id']))->assertUnauthorized();
        $this->assertSame(0, User::where('email', 'new@test.local')->count());
    }

    public function test_an_expired_token_is_refused(): void
    {
        $this->signIn($this->token(['exp' => time() - 3600]))->assertUnauthorized();
    }

    public function test_a_token_signed_with_the_wrong_key_is_refused(): void
    {
        $forger = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);

        $this->signIn($this->token([], 'test-kid', $forger))->assertUnauthorized();
        $this->assertSame(0, User::where('email', 'new@test.local')->count());
    }

    public function test_an_unverified_google_email_is_refused(): void
    {
        $this->signIn($this->token(['email_verified' => false]))->assertUnauthorized();
    }

    public function test_a_token_from_another_issuer_is_refused(): void
    {
        $this->signIn($this->token(['iss' => 'https://evil.example.com']))->assertUnauthorized();
    }

    public function test_an_unknown_signing_key_is_refused(): void
    {
        $this->signIn($this->token([], 'some-other-kid'))->assertStatus(503);
    }

    public function test_garbage_is_refused(): void
    {
        $this->signIn('this-is-not-a-token')->assertUnauthorized();
    }

    public function test_google_sign_in_is_unavailable_until_it_is_configured(): void
    {
        config(['social.google.client_id' => null]);

        $this->signIn($this->token())->assertStatus(503);
    }
}
