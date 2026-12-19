<?php

namespace App\Console\Commands;

use App\Services\Payments\KhqrGenerator;
use Illuminate\Console\Command;

class KhqrTest extends Command
{
    protected $signature   = 'payments:khqr-test {amount=0.01 : amount in your payment currency}';
    protected $description = 'Prints a sample KHQR for your Bakong account so you can scan it with a banking app';

    public function handle(KhqrGenerator $khqr): int
    {
        $c = config('payments.bakong');
        if (blank($c['account_id'])) {
            $this->error('Set BAKONG_ACCOUNT_ID (e.g. yourname@aclb) in backend/.env.docker first.');

            return self::FAILURE;
        }

        $now = (int) round(microtime(true) * 1000);
        $qr  = $khqr->dynamic([
            'account_type'   => $c['account_type'],
            'account_id'     => $c['account_id'],
            'account_phone'  => $c['account_phone'],
            'merchant_id'    => $c['merchant_id'],
            'acquiring_bank' => $c['acquiring_bank'],
            'merchant_name'  => $c['merchant_name'],
            'merchant_city'  => $c['merchant_city'],
            'currency'       => config('payments.currency'),
            'amount'         => (float) $this->argument('amount'),
            'bill_number'    => 'TEST-'.date('His'),
            'terminal_label' => 'DomExpress',
            'created_ms'     => $now,
            'expires_ms'     => $now + 10 * 60 * 1000,
        ]);

        $crcOk = $khqr->crc16(substr($qr, 0, -4)) === substr($qr, -4);

        $this->line('');
        $this->info('KHQR string (valid for 10 minutes):');
        $this->line($qr);
        $this->line('');
        $this->line('md5 (what Bakong looks up): '.md5($qr));
        $this->line('CRC check: '.($crcOk ? 'OK' : 'FAILED'));
        $this->line('');
        $this->line('Paste the string into any online QR-code generator (type: text), then scan it with ABA / ACLEDA / Wing / Bakong.');
        $this->line('The app should show "'.$c['merchant_name'].'" and the amount. If it says the QR is invalid, tell me what it shows.');

        return $crcOk ? self::SUCCESS : self::FAILURE;
    }
}
