<?php

namespace App\Policies;

use App\Models\Order;
use App\Models\User;
use App\Support\OrderAccess;

/**
 * Who may do what with an order. (This used to say "everyone may do everything", copied from the old
 * Firebase rules. It is strict now.)
 *   view    OrderAccess::canView  — admin all · customer own · driver assigned · employee own branch
 *   create  customer, employee, admin (not drivers)
 *   update  admin, or an employee of the order's branch (the controller limits employees to the shelf label)
 *   delete  admin
 * Status changes have their own step-by-step rules in OrderController::updateStatus.
 */
class OrderPolicy
{
    public function viewAny(User $actor): bool
    {
        return true; // the list itself is filtered with OrderAccess::scope()
    }

    public function view(User $actor, Order $order): bool
    {
        return OrderAccess::canView($actor, $order);
    }

    public function create(User $actor): bool
    {
        return $actor->isAdmin() || $actor->isEmployee() || $actor->isCustomer();
    }

    public function update(User $actor, Order $order): bool
    {
        return $actor->isAdmin() || ($actor->isEmployee() && OrderAccess::canView($actor, $order));
    }

    public function delete(User $actor, Order $order): bool
    {
        return $actor->isAdmin();
    }
}
