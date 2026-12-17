<?php

namespace Database\Seeders;

use App\Models\Branch;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DemoSeeder extends Seeder
{
    public function run(): void
    {
        User::firstOrCreate(
            ['email' => 'admin@domexpress.com'],
            ['username' => 'Admin', 'password' => Hash::make('admin123'), 'role' => 'admin']
        );

        User::firstOrCreate(
            ['email' => 'driver@domexpress.com'],
            ['username' => 'Demo Driver', 'password' => Hash::make('driver123'), 'role' => 'driver', 'status' => 'active']
        );

        User::firstOrCreate(
            ['email' => 'customer@domexpress.com'],
            ['username' => 'Nii', 'password' => Hash::make('cust123'), 'role' => 'customer']
        );

        User::firstOrCreate(
            ['email' => 'customer1@domexpress.com'],
            ['username' => 'Dina', 'password' => Hash::make('cust1234'), 'role' => 'customer']
        );

        User::firstOrCreate(
            ['email' => 'employee@domexpress.com'],
            ['username' => 'Employee', 'password' => Hash::make('employee@123'), 'role' => 'employee']
        );

        foreach (['Phnom Penh Branch', 'Siem Reap Branch', 'Battambang Branch', 'Sihanoukville Branch', 'Kampot Branch'] as $name) {
            Branch::firstOrCreate(['name' => $name]);
        }
    }
}
