<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            // Map pin the customer drops when ordering — where the driver delivers to.
            $table->decimal('dest_lat', 10, 7)->nullable()->after('address');
            $table->decimal('dest_lng', 10, 7)->nullable()->after('dest_lat');
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn(['dest_lat', 'dest_lng']);
        });
    }
};
