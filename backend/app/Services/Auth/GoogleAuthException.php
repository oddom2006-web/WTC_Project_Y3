<?php

namespace App\Services\Auth;

/** A Google sign-in problem the API should tell the user about (with an HTTP status). */
class GoogleAuthException extends \RuntimeException
{
    public function __construct(string $message, public int $status = 401)
    {
        parent::__construct($message);
    }
}
