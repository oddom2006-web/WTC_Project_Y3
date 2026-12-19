<?php

namespace Tests\Feature;

use App\Models\Notification as UserNotification;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\Fixtures;
use Tests\TestCase;

class UsersAndNotificationsTest extends TestCase
{
    use RefreshDatabase, Fixtures;

    // ── who may list / read users ────────────────────────────────────────────

    public function test_customers_and_drivers_cannot_list_users(): void
    {
        Sanctum::actingAs($this->makeUser('customer'));
        $this->getJson('/api/users')->assertForbidden();

        Sanctum::actingAs($this->makeUser('driver'));
        $this->getJson('/api/users?role=driver')->assertForbidden();
    }

    public function test_an_employee_only_ever_sees_customers(): void
    {
        $this->makeUser('driver');
        $this->makeUser('customer');
        Sanctum::actingAs($this->makeUser('employee'));

        $roles = collect($this->getJson('/api/users?role=driver')->assertOk()->json('users'))->pluck('role')->unique()->values()->all();
        $this->assertSame(['customer'], $roles);
    }

    public function test_an_admin_can_list_by_role(): void
    {
        $this->makeUser('driver');
        $this->makeUser('customer');
        Sanctum::actingAs($this->makeUser('admin'));

        $roles = collect($this->getJson('/api/users?role=driver')->assertOk()->json('users'))->pluck('role')->unique()->values()->all();
        $this->assertSame(['driver'], $roles);
    }

    public function test_a_customer_cannot_read_a_drivers_profile(): void
    {
        $driver = $this->makeUser('driver');
        Sanctum::actingAs($this->makeUser('customer'));

        $this->getJson('/api/users/'.$driver->id)->assertForbidden();
    }

    // ── who may change users ─────────────────────────────────────────────────

    public function test_a_driver_can_change_contact_details_but_not_branch_or_status(): void
    {
        $driver = $this->makeUser('driver', ['branch' => 'Phnom Penh', 'status' => 'active']);
        Sanctum::actingAs($driver);

        $this->patchJson('/api/users/'.$driver->id, [
            'phone' => '099111222', 'vehicle' => 'Honda Dream', 'branch' => 'Siem Reap', 'status' => 'inactive',
        ])->assertOk();

        $fresh = $driver->fresh();
        $this->assertSame('099111222', $fresh->phone);
        $this->assertSame('Honda Dream', $fresh->vehicle);
        $this->assertSame('Phnom Penh', $fresh->branch);
        $this->assertSame('active', $fresh->status);
    }

    public function test_an_employee_cannot_move_themselves_to_another_branch(): void
    {
        $emp = $this->makeUser('employee', ['branch' => 'Phnom Penh']);
        Sanctum::actingAs($emp);

        $this->patchJson('/api/users/'.$emp->id, ['branch' => 'Siem Reap'])->assertOk();

        $this->assertSame('Phnom Penh', $emp->fresh()->branch);
    }

    public function test_nobody_can_edit_someone_elses_account_except_an_admin(): void
    {
        $victim = $this->makeUser('customer');

        Sanctum::actingAs($this->makeUser('customer'));
        $this->patchJson('/api/users/'.$victim->id, ['username' => 'Hacked'])->assertForbidden();

        Sanctum::actingAs($this->makeUser('admin'));
        $this->patchJson('/api/users/'.$victim->id, ['username' => 'Renamed by admin'])->assertOk();
        $this->assertSame('Renamed by admin', $victim->fresh()->username);
    }

    public function test_an_admin_cannot_demote_themselves(): void
    {
        $admin = $this->makeUser('admin');
        Sanctum::actingAs($admin);

        $this->patchJson('/api/users/'.$admin->id, ['role' => 'driver'])->assertOk();

        $this->assertSame('admin', $admin->fresh()->role);
    }

    public function test_only_an_admin_can_create_or_delete_accounts(): void
    {
        $victim = $this->makeUser('customer');

        Sanctum::actingAs($this->makeUser('employee'));
        $this->postJson('/api/users', [
            'username' => 'New Admin', 'email' => 'new-admin@test.local', 'password' => 'password123', 'role' => 'admin',
        ])->assertForbidden();
        $this->deleteJson('/api/users/'.$victim->id)->assertForbidden();

        $admin = $this->makeUser('admin');
        Sanctum::actingAs($admin);
        $this->deleteJson('/api/users/'.$victim->id)->assertOk();
        $this->deleteJson('/api/users/'.$admin->id)->assertForbidden(); // not their own account
    }

    // ── notifications ────────────────────────────────────────────────────────

    public function test_a_customer_can_notify_themselves_but_nobody_else(): void
    {
        $alice = $this->makeUser('customer');
        $bob   = $this->makeUser('customer');
        Sanctum::actingAs($alice);

        $payload = ['title' => 'Hello', 'body' => 'Test message'];

        $this->postJson('/api/notifications', $payload + ['uid' => $alice->id])->assertCreated();
        $this->postJson('/api/notifications', $payload + ['uid' => $bob->id])->assertForbidden();
        $this->assertSame(0, UserNotification::where('uid', $bob->id)->count());
    }

    public function test_a_driver_can_notify_only_the_customer_of_an_order_they_carry(): void
    {
        $driver   = $this->makeUser('driver');
        $mine     = $this->makeUser('customer');
        $stranger = $this->makeUser('customer');
        $this->makeOrder(['customer_id' => $mine->id, 'driver_uid' => $driver->id, 'assigned_driver' => $driver->id, 'status' => 'transit']);

        Sanctum::actingAs($driver);
        $payload = ['title' => 'On the way', 'body' => 'Your parcel is moving'];

        $this->postJson('/api/notifications', $payload + ['uid' => $mine->id])->assertCreated();
        $this->postJson('/api/notifications', $payload + ['uid' => $stranger->id])->assertForbidden();
    }

    public function test_an_employee_can_notify_customers_of_their_branch_but_not_drivers(): void
    {
        $emp      = $this->makeUser('employee', ['branch' => 'Phnom Penh']);
        $customer = $this->makeUser('customer');
        $driver   = $this->makeUser('driver');
        $this->makeOrder(['customer_id' => $customer->id, 'branch' => 'Phnom Penh', 'receiver_branch' => 'Siem Reap']);

        Sanctum::actingAs($emp);
        $payload = ['title' => 'Arrived', 'body' => 'Your parcel is at our branch'];

        $this->postJson('/api/notifications', $payload + ['uid' => $customer->id])->assertCreated();
        $this->postJson('/api/notifications', $payload + ['uid' => $driver->id])->assertForbidden();
    }

    public function test_an_admin_can_notify_anyone(): void
    {
        $someone = $this->makeUser('driver');
        Sanctum::actingAs($this->makeUser('admin'));

        $this->postJson('/api/notifications', ['uid' => $someone->id, 'title' => 'New job', 'body' => 'Check your orders'])->assertCreated();
    }

    public function test_notifications_are_only_visible_to_their_owner(): void
    {
        $alice = $this->makeUser('customer');
        $bob   = $this->makeUser('customer');
        UserNotification::create(['uid' => $bob->id, 'title' => 'Private', 'body' => 'For Bob', 'type' => 'info', 'read' => false, 'time' => now()]);

        Sanctum::actingAs($alice);

        $this->assertCount(0, $this->getJson('/api/notifications')->assertOk()->json('notifications'));
    }
}
