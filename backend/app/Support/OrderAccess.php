<?php

namespace App\Support;

use App\Models\Order;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

/**
 * The ONE definition of "which orders may this person see". The policy, the order list and the
 * live-tracking channels all use it, so they can never disagree.
 *
 *   admin     every order
 *   customer  their own orders
 *   driver    orders assigned to them
 *   employee  orders of their own branch (as sender OR receiver branch) and orders they created
 */
class OrderAccess
{
    public static function canView(User $u, Order $o): bool
    {
        if ($u->isAdmin()) {
            return true;
        }

        if ($u->isCustomer()) {
            return $o->customer_id !== null && (int) $o->customer_id === (int) $u->id;
        }

        if ($u->isDriver()) {
            return ($o->driver_uid !== null && (int) $o->driver_uid === (int) $u->id)
                || ($o->assigned_driver !== null && (int) $o->assigned_driver === (int) $u->id);
        }

        if ($u->isEmployee()) {
            if ($o->created_by_uid !== null && (int) $o->created_by_uid === (int) $u->id) {
                return true;
            }

            return filled($u->branch) && in_array($u->branch, [$o->branch, $o->receiver_branch], true);
        }

        return false;
    }

    /** The same rule as canView(), as a database filter (for lists). */
    public static function scope(Builder $query, User $u): Builder
    {
        if ($u->isAdmin()) {
            return $query;
        }

        if ($u->isCustomer()) {
            return $query->where('customer_id', $u->id);
        }

        if ($u->isDriver()) {
            return $query->where(function (Builder $q) use ($u) {
                $q->where('driver_uid', $u->id)->orWhere('assigned_driver', $u->id);
            });
        }

        if ($u->isEmployee()) {
            return $query->where(function (Builder $q) use ($u) {
                $q->where('created_by_uid', $u->id);
                if (filled($u->branch)) {
                    $q->orWhere('branch', $u->branch)->orWhere('receiver_branch', $u->branch);
                }
            });
        }

        return $query->whereRaw('1 = 0');
    }
}
