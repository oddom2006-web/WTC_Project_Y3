<?php

namespace App\Policies;

use App\Models\User;

/**
 *   list    admin (everyone) · employee (customers only — enforced in the controller)
 *   view    yourself · admin · an employee looking at a customer
 *   update  yourself or admin (the controller limits what a non-admin may change)
 *   delete  admin, but never their own account
 *   create  admin (staff accounts)
 */
class UserPolicy
{
    public function viewAny(User $actor): bool
    {
        return $actor->isAdmin() || $actor->isEmployee();
    }

    public function view(User $actor, User $target): bool
    {
        return (int) $actor->id === (int) $target->id
            || $actor->isAdmin()
            || ($actor->isEmployee() && $target->isCustomer());
    }

    public function update(User $actor, User $target): bool
    {
        return (int) $actor->id === (int) $target->id || $actor->isAdmin();
    }

    public function delete(User $actor, User $target): bool
    {
        return $actor->isAdmin() && (int) $actor->id !== (int) $target->id;
    }

    public function create(User $actor): bool
    {
        return $actor->isAdmin();
    }
}
