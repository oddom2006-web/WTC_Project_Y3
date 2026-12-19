<?php

namespace App\Services\Payments;

/** A payment problem the API should report to the user (with an HTTP status). */
class PaymentException extends \RuntimeException
{
    public function __construct(string $message, public int $status = 422)
    {
        parent::__construct($message);
    }
}
