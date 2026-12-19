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
        // Admin account
        User::firstOrCreate(
            ['email' => 'admin@domexpress.com'],
            [
                'username' => 'Admin',
                'password' => Hash::make('admin123'),
                'role' => 'admin'
            ]
        );

        // Driver account
        User::firstOrCreate(
            ['email' => 'driver@domexpress.com'],
            [
                'username' => 'Demo Driver',
                'password' => Hash::make('driver123'),
                'role' => 'driver',
                'status' => 'active'
            ]
        );

        // Customer accounts
        User::firstOrCreate(
            ['email' => 'customer@domexpress.com'],
            [
                'username' => 'Nii',
                'password' => Hash::make('cust123'),
                'role' => 'customer'
            ]
        );

        User::firstOrCreate(
            ['email' => 'customer1@domexpress.com'],
            [
                'username' => 'Dina',
                'password' => Hash::make('cust1234'),
                'role' => 'customer'
            ]
        );

        // Employee account
        User::firstOrCreate(
            ['email' => 'employee@domexpress.com'],
            [
                'username' => 'Employee',
                'password' => Hash::make('employee@123'),
                'role' => 'employee'
            ]
        );

        // ==========================================
        // DOM EXPRESS BRANCHES - ALL 25 PROVINCES
        // Approximate coordinates of provincial cities
        // ==========================================

        $branches = [

            // Capital
            ['name' => 'Phnom Penh Branch', 'lat' => 11.5564, 'lng' => 104.9282],

            // 24 Provinces
            ['name' => 'Banteay Meanchey Branch', 'lat' => 13.5859, 'lng' => 102.9737],
            ['name' => 'Battambang Branch', 'lat' => 13.0957, 'lng' => 103.2022],
            ['name' => 'Kampong Cham Branch', 'lat' => 11.9934, 'lng' => 105.4635],
            ['name' => 'Kampong Chhnang Branch', 'lat' => 12.2500, 'lng' => 104.6667],
            ['name' => 'Kampong Speu Branch', 'lat' => 11.4533, 'lng' => 104.5209],
            ['name' => 'Kampong Thom Branch', 'lat' => 12.7111, 'lng' => 104.8887],
            ['name' => 'Kampot Branch', 'lat' => 10.6104, 'lng' => 104.1815],
            ['name' => 'Kandal Branch', 'lat' => 11.4833, 'lng' => 104.9500],
            ['name' => 'Kep Branch', 'lat' => 10.4833, 'lng' => 104.3167],
            ['name' => 'Koh Kong Branch', 'lat' => 11.6153, 'lng' => 102.9838],
            ['name' => 'Kratie Branch', 'lat' => 12.4881, 'lng' => 106.0188],
            ['name' => 'Mondulkiri Branch', 'lat' => 12.4558, 'lng' => 107.1881],
            ['name' => 'Oddar Meanchey Branch', 'lat' => 14.1817, 'lng' => 103.5176],
            ['name' => 'Pailin Branch', 'lat' => 12.8489, 'lng' => 102.6093],
            ['name' => 'Preah Vihear Branch', 'lat' => 13.8073, 'lng' => 104.9805],
            ['name' => 'Prey Veng Branch', 'lat' => 11.4868, 'lng' => 105.3253],
            ['name' => 'Pursat Branch', 'lat' => 12.5388, 'lng' => 103.9192],
            ['name' => 'Ratanakiri Branch', 'lat' => 13.7394, 'lng' => 106.9873],
            ['name' => 'Siem Reap Branch', 'lat' => 13.3622, 'lng' => 103.8597],
            ['name' => 'Preah Sihanouk Branch', 'lat' => 10.6253, 'lng' => 103.5234],
            ['name' => 'Stung Treng Branch', 'lat' => 13.5259, 'lng' => 105.9683],
            ['name' => 'Svay Rieng Branch', 'lat' => 11.0879, 'lng' => 105.7993],
            ['name' => 'Takeo Branch', 'lat' => 10.9908, 'lng' => 104.7849],
            ['name' => 'Tboung Khmum Branch', 'lat' => 11.9117, 'lng' => 105.6583],
        ];

        // Insert or update branches
        foreach ($branches as $branch) {
            Branch::updateOrCreate(
                ['name' => $branch['name']],
                [
                    'lat' => $branch['lat'],
                    'lng' => $branch['lng'],
                ]
            );
        }
    }
}