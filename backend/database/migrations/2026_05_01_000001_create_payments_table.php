<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Every payment attempt is a row, so "paid" always has a who / when / how behind it.
        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained('orders')->cascadeOnDelete();

            // cash | qr_manual (bank-app transfer confirmed by staff) | khqr (Bakong, auto) | aba (ABA PayWay, auto) | override (admin)
            $table->string('method', 20);
            $table->string('provider', 20)->nullable();            // bakong | payway
            $table->string('status', 20)->default('pending');      // pending | paid | failed | expired | voided

            $table->decimal('amount', 10, 2);
            $table->char('currency', 3)->default('USD');

            $table->string('reference', 100)->nullable()->index();  // Bakong md5, PayWay tran_id, or the bank reference typed by staff
            $table->text('qr_string')->nullable();                  // the KHQR content the customer scans
            $table->text('deeplink')->nullable();                   // ABA Mobile deeplink

            $table->foreignId('collected_by')->nullable()->constrained('users')->nullOnDelete();  // who took / started it
            $table->string('note', 500)->nullable();

            $table->timestamp('expires_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();

            $table->index(['order_id', 'status']);
        });

        // Orders can now also say "KHQR" or "ABA Pay" as the chosen payment method.
        // Orders can also say "KHQR" or "ABA Pay" as their payment method now.
        if (DB::getDriverName() === 'mysql') {
            DB::statement("ALTER TABLE orders MODIFY payment_method ENUM('cod','qr','card','khqr','aba') NULL");
        } else {
            // SQLite (used only by the automated tests) stores an ENUM as a CHECK rule that cannot be edited,
            // so the column is replaced by a plain text column there.
            Schema::table('orders', function (Blueprint $table) {
                $table->dropColumn('payment_method');
            });
            Schema::table('orders', function (Blueprint $table) {
                $table->string('payment_method', 10)->nullable();
            });
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'mysql') {
            DB::statement("UPDATE orders SET payment_method = 'qr' WHERE payment_method = 'khqr'");
            DB::statement("UPDATE orders SET payment_method = 'card' WHERE payment_method = 'aba'");
            DB::statement("ALTER TABLE orders MODIFY payment_method ENUM('cod','qr','card') NULL");
        }
        Schema::dropIfExists('payments');
    }
};
