<?php

namespace App\Services\Payments;

/**
 * Builds a dynamic KHQR string (EMV-co / NBC KHQR): one QR per payment, with a fixed amount
 * and an expiry. Any Bakong-connected banking app can scan it.
 *
 * Layout (tags ascending): 00 payload format · 01 initiation (12 = dynamic) · 29/30 Bakong
 * account · 52 category · 53 currency · 54 amount · 58 country · 59 name · 60 city ·
 * 62 additional data (bill number…) · 99 timestamps (created + expires) · 63 CRC16.
 */
class KhqrGenerator
{
    /** @param array{account_type?:string,account_id:string,account_phone?:?string,merchant_id?:?string,acquiring_bank?:?string,merchant_name:string,merchant_city:string,currency:string,amount:float,bill_number?:?string,store_label?:?string,terminal_label?:?string,created_ms:int,expires_ms:int,mcc?:string} $o */
    public function dynamic(array $o): string
    {
        $isKhr = strtoupper($o['currency']) === 'KHR';

        $p  = $this->tlv('00', '01');
        $p .= $this->tlv('01', '12');

        if (($o['account_type'] ?? 'individual') === 'merchant') {
            $p .= $this->tlv('30',
                $this->tlv('00', $o['account_id'])
                .$this->tlv('01', (string) ($o['merchant_id'] ?? ''))
                .$this->tlv('02', (string) ($o['acquiring_bank'] ?? ''))
            );
        } else {
            $acc = $this->tlv('00', $o['account_id']);
            if (! empty($o['account_phone']))   { $acc .= $this->tlv('01', $o['account_phone']); }
            if (! empty($o['acquiring_bank']))  { $acc .= $this->tlv('02', $o['acquiring_bank']); }
            $p .= $this->tlv('29', $acc);
        }

        $p .= $this->tlv('52', $o['mcc'] ?? '5999');
        $p .= $this->tlv('53', $isKhr ? '116' : '840');
        $p .= $this->tlv('54', $isKhr ? (string) (int) round($o['amount']) : number_format($o['amount'], 2, '.', ''));
        $p .= $this->tlv('58', 'KH');
        $p .= $this->tlv('59', $this->clean($o['merchant_name'], 25));
        $p .= $this->tlv('60', $this->clean($o['merchant_city'], 15));

        $extra = '';
        if (! empty($o['bill_number']))     { $extra .= $this->tlv('01', $this->clean($o['bill_number'], 25)); }
        if (! empty($o['store_label']))     { $extra .= $this->tlv('03', $this->clean($o['store_label'], 25)); }
        if (! empty($o['terminal_label']))  { $extra .= $this->tlv('07', $this->clean($o['terminal_label'], 25)); }
        if ($extra !== '') {
            $p .= $this->tlv('62', $extra);
        }

        $p .= $this->tlv('99', $this->tlv('00', (string) $o['created_ms']).$this->tlv('01', (string) $o['expires_ms']));

        $p .= '6304';

        return $p.$this->crc16($p);
    }

    public function tlv(string $tag, string $value): string
    {
        return $tag.str_pad((string) strlen($value), 2, '0', STR_PAD_LEFT).$value;
    }

    /** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) over everything including the "6304" header. */
    public function crc16(string $data): string
    {
        $crc = 0xFFFF;
        for ($i = 0, $n = strlen($data); $i < $n; $i++) {
            $crc ^= ord($data[$i]) << 8;
            for ($b = 0; $b < 8; $b++) {
                $crc = ($crc & 0x8000) ? ((($crc << 1) ^ 0x1021) & 0xFFFF) : (($crc << 1) & 0xFFFF);
            }
        }

        return strtoupper(str_pad(dechex($crc), 4, '0', STR_PAD_LEFT));
    }

    /** ASCII only (QR tags count bytes), trimmed to the field's maximum length. */
    private function clean(string $s, int $max): string
    {
        $s = preg_replace('/[^\x20-\x7E]/', '', \Illuminate\Support\Str::ascii($s)) ?? '';

        return substr(trim($s), 0, $max);
    }
}
