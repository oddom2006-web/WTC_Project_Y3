<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\Order;
use App\Models\User;
use App\Support\OrderAccess;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    // GET /api/notifications  — always scoped to the caller (own notifications only)
    public function index(Request $request)
    {
        $notifs = Notification::where('uid', $request->user()->id)
            ->orderByDesc('time')
            ->limit(30)
            ->get();

        return response()->json([
            'notifications' => $notifs->map(fn (Notification $n) => $n->toApiArray()),
            'unread'        => $notifs->where('read', false)->count(),
        ]);
    }

    // GET /api/notifications/unread-count
    public function unreadCount(Request $request)
    {
        $count = Notification::where('uid', $request->user()->id)->where('read', false)->count();

        return response()->json(['unread' => $count]);
    }

    // POST /api/notifications — you may notify yourself, or someone you are actually working with
    public function store(Request $request)
    {
        $this->authorize('create', Notification::class);

        $data = $request->validate([
            'uid'   => ['required', 'exists:users,id'],
            'title' => ['required', 'string', 'max:255'],
            'body'  => ['required', 'string', 'max:1000'],
            'type'  => ['nullable', 'in:success,info,pending,warning'],
        ]);

        $to = User::findOrFail($data['uid']);
        abort_unless($this->mayNotify($request->user(), $to), 403, 'You cannot send a notification to this person.');

        $notif = Notification::create([
            'uid'   => $to->id,
            'title' => $data['title'],
            'body'  => $data['body'],
            'type'  => $data['type'] ?? 'info',
            'read'  => false,
            'time'  => now(),
        ]);

        return response()->json(['notification' => $notif->toApiArray()], 201);
    }

    // PATCH /api/notifications/mark-all-read
    public function markAllRead(Request $request)
    {
        Notification::where('uid', $request->user()->id)
            ->where('read', false)
            ->update(['read' => true]);

        return response()->json(['message' => 'All marked read.']);
    }

    /**
     *   yourself          always
     *   admin             anyone
     *   driver            the customer of an order they carry
     *   branch employee   customers who have an order in their branch
     */
    private function mayNotify(User $by, User $to): bool
    {
        if ((int) $by->id === (int) $to->id || $by->isAdmin()) {
            return true;
        }

        if ($by->isDriver()) {
            return Order::where('driver_uid', $by->id)->where('customer_id', $to->id)->exists();
        }

        if ($by->isEmployee() && $to->isCustomer()) {
            return OrderAccess::scope(Order::query(), $by)->where('customer_id', $to->id)->exists();
        }

        return false;
    }
}
