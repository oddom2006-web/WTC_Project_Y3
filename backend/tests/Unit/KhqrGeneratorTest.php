<?php

namespace Tests\Unit;

use App\Services\Payments\KhqrGenerator;
use PHPUnit\Framework\TestCase;

class KhqrGeneratorTest extends TestCase
{
    private function sample(array $over = []): string
    {
        return (new KhqrGenerator())->dynamic(array_merge([
            'account_type'  => 'individual',
            'account_id'    => 'dara@aclb',
            'merchant_name' => 'DOM Express',
            'merchant_city' => 'Phnom Penh',
            'currency'      => 'USD',
            'amount'        => 3.3,
            'bill_number'   => 'DOM-ABC123',
            'created_ms'    => 1767225600000,
            'expires_ms'    => 1767226200000,
        ], $over));
    }

    public function test_the_checksum_matches_the_standard_test_vector(): void
    {
        $this->assertSame('29B1', (new KhqrGenerator())->crc16('123456789'));
    }

    public function test_the_qr_ends_with_a_valid_checksum(): void
    {
        $qr = $this->sample();

        $this->assertSame(substr($qr, -4), (new KhqrGenerator())->crc16(substr($qr, 0, -4)));
        $this->assertStringContainsString('6304', substr($qr, -8));
    }

    public function test_it_carries_the_account_amount_currency_and_country(): void
    {
        $qr = $this->sample();

        $this->assertStringContainsString('29130009dara@aclb', $qr);   // Bakong account
        $this->assertStringContainsString('5303840', $qr);             // USD
        $this->assertStringContainsString('54043.30', $qr);            // amount
        $this->assertStringContainsString('5802KH', $qr);              // Cambodia
        $this->assertStringContainsString('5911DOM Express', $qr);     // merchant name
        $this->assertStringContainsString('62140110DOM-ABC123', $qr);  // bill number
    }

    public function test_it_is_a_dynamic_qr_with_an_expiry(): void
    {
        $qr = $this->sample();

        $this->assertStringContainsString('000201010212', $qr);        // payload format 01, dynamic (12)
        $this->assertStringContainsString('99340013'.'1767225600000'.'0113'.'1767226200000', $qr);
    }

    public function test_riel_amounts_have_no_decimals(): void
    {
        $qr = $this->sample(['currency' => 'KHR', 'amount' => 13500]);

        $this->assertStringContainsString('5303116', $qr);
        $this->assertStringContainsString('540513500', $qr);
    }

    public function test_a_merchant_account_uses_its_own_section(): void
    {
        $qr = $this->sample(['account_type' => 'merchant', 'merchant_id' => '12345', 'acquiring_bank' => 'ABA Bank']);

        $this->assertStringContainsString('3034'.'0009dara@aclb'.'010512345'.'0208ABA Bank', $qr);
    }

    public function test_names_are_made_ascii_safe(): void
    {
        $qr = $this->sample(['merchant_name' => 'Café Phnom Penh']);

        $this->assertStringContainsString('5915Cafe Phnom Penh', $qr);
    }
}
