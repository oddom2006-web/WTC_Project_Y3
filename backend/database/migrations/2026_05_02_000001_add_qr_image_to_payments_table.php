<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            // ABA PayWay's own styled QR card (a base64 PNG), shown to the payer exactly as ABA designed it.
            $table->longText('qr_image')->nullable()->after('qr_string');
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->dropColumn('qr_image');
        });
    }
};
