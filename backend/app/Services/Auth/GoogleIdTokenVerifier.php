<?php

namespace App\Services\Auth;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Checks the "ID token" the Google button hands to the browser, WITHOUT trusting the browser:
 *   1. the signature must match one of Google's published certificates (RS256),
 *   2. it must be issued by Google, for OUR client id, and not expired,
 *   3. Google must say the email address is verified.
 * Only then is the person who they claim to be. No extra Composer package is needed.
 */
class GoogleIdTokenVerifier
{
    private const CERTS_URL = 'https://www.googleapis.com/oauth2/v1/certs';
    private const CACHE_KEY = 'google_oauth_certs';

    public function enabled(): bool
    {
        return filled(config('social.google.client_id'));
    }

    /** @return array<string,mixed> the verified claims (sub, email, name, picture…) */
    public function verify(string $idToken): array
    {
        if (! $this->enabled()) {
            throw new GoogleAuthException('Google sign-in is not switched on yet.', 503);
        }

        $parts = explode('.', $idToken);
        if (count($parts) !== 3) {
            throw new GoogleAuthException('Invalid Google sign-in. Please try again.');
        }
        [$h64, $p64, $s64] = $parts;

        $header = json_decode($this->decode($h64) ?? '', true);
        $claims = json_decode($this->decode($p64) ?? '', true);
        $sig    = $this->decode($s64);

        if (! is_array($header) || ! is_array($claims) || $sig === null
            || ($header['alg'] ?? '') !== 'RS256' || empty($header['kid'])) {
            throw new GoogleAuthException('Invalid Google sign-in. Please try again.');
        }

        $pem = $this->certificate((string) $header['kid']);
        if (! $pem) {
            throw new GoogleAuthException('Could not check the Google sign-in right now. Please try again in a moment.', 503);
        }

        if (openssl_verify($h64.'.'.$p64, $sig, $pem, OPENSSL_ALGO_SHA256) !== 1) {
            throw new GoogleAuthException('Invalid Google sign-in. Please try again.');
        }

        if (! in_array($claims['iss'] ?? '', ['accounts.google.com', 'https://accounts.google.com'], true)) {
            throw new GoogleAuthException('Invalid Google sign-in. Please try again.');
        }
        if (($claims['aud'] ?? null) !== config('social.google.client_id')) {
            throw new GoogleAuthException('This Google sign-in was not made for this website.');
        }
        if ((int) ($claims['exp'] ?? 0) < time() - 30) {
            throw new GoogleAuthException('The Google sign-in expired. Please try again.');
        }
        if (empty($claims['sub']) || empty($claims['email'])) {
            throw new GoogleAuthException('Google did not share an email address.');
        }
        if (! filter_var($claims['email_verified'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
            throw new GoogleAuthException('Your Google email address is not verified.');
        }

        return $claims;
    }

    /** base64url → bytes (null if it is not valid base64) */
    private function decode(string $s): ?string
    {
        $s = strtr($s, '-_', '+/');
        $s .= str_repeat('=', (4 - strlen($s) % 4) % 4);
        $d = base64_decode($s, true);

        return $d === false ? null : $d;
    }

    private function certificate(string $kid): ?string
    {
        $certs = Cache::get(self::CACHE_KEY);

        // Unknown key id → Google may have rotated its keys: fetch fresh ones once.
        if (! is_array($certs) || ! isset($certs[$kid])) {
            $certs = $this->fetchCerts();
        }

        return $certs[$kid] ?? null;
    }

    /** @return array<string,string> kid => PEM certificate */
    private function fetchCerts(): array
    {
        try {
            $res = Http::timeout(8)->acceptJson()->get(self::CERTS_URL);
        } catch (\Throwable $e) {
            Log::warning('Could not fetch Google certificates: '.$e->getMessage());

            return [];
        }

        $certs = $res->ok() ? $res->json() : null;
        if (! is_array($certs) || $certs === []) {
            return [];
        }

        // Keep them as long as Google says they are valid (between 5 minutes and a day).
        $ttl = 3600;
        if (preg_match('/max-age=(\d+)/', (string) $res->header('Cache-Control'), $m)) {
            $ttl = min(max((int) $m[1], 300), 86400);
        }
        Cache::put(self::CACHE_KEY, $certs, $ttl);

        return $certs;
    }
}
