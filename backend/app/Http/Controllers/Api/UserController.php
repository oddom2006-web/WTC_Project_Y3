<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class UserController extends Controller
{
    // GET /api/users?role=driver
    //   admin    → anyone
    //   employee → customers only (to pick one for a walk-in order); the role filter is ignored
    //   others   → 403
    public function index(Request $request)
    {
        $this->authorize('viewAny', User::class);

        $actor = $request->user();
        $query = User::query();

        if ($actor->isEmployee()) {
            $query->where('role', 'customer');
        } elseif ($request->filled('role')) {
            $query->where('role', $request->string('role'));
        }

        return response()->json([
            'users' => $query->get()->map(fn (User $u) => $this->payload($u))->values(),
        ]);
    }

    // GET /api/users/{user}
    public function show(User $user)
    {
        $this->authorize('view', $user);

        return response()->json(['user' => $this->payload($user)]);
    }

    // PATCH /api/users/{user}
    public function update(Request $request, User $user)
    {
        $this->authorize('update', $user);

        $actor = $request->user();

        $data = $request->validate([
            'username' => ['sometimes', 'string', 'max:255'],
            'phone'    => ['sometimes', 'nullable', 'string', 'max:50'],
            'address'  => ['sometimes', 'nullable', 'string', 'max:255'],
            'vehicle'  => ['sometimes', 'nullable', 'string', 'max:255'],
            'branch'   => ['sometimes', 'nullable', 'string', 'max:255'],
            'status'   => ['sometimes', 'nullable', 'in:active,inactive'],
            'role'     => ['sometimes', 'in:admin,driver,customer,employee'],
        ]);

        if (! $actor->isAdmin()) {
            // Everyone may edit their own contact details (a driver also their vehicle). Who someone is,
            // which branch they work in and whether they are active is decided by an admin — a branch
            // employee who could change their own branch would see another branch's parcels.
            $data = array_intersect_key($data, array_flip(['username', 'phone', 'address', 'vehicle']));
            if (! $user->isDriver()) {
                unset($data['vehicle']);
            }
        } elseif ((int) $actor->id === (int) $user->id) {
            unset($data['role']); // an admin cannot demote themselves by accident
        }

        $user->update($data);

        return response()->json(['user' => $this->payload($user->fresh())]);
    }

    // POST /api/users  — admin only: "Add Driver" / "Add Employee"
    public function store(Request $request)
    {
        $this->authorize('create', User::class);

        $data = $request->validate([
            'username' => ['required', 'string', 'max:255'],
            'email'    => ['required', 'email', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
            'phone'    => ['nullable', 'string', 'max:50'],
            'role'     => ['required', 'in:admin,driver,customer,employee'],
            'vehicle'  => ['nullable', 'string', 'max:255'],
            'branch'   => ['nullable', 'string', 'max:255'],
            'status'   => ['nullable', 'in:active,inactive'],
        ]);

        $data['password'] = Hash::make($data['password']);
        $data['status']   = $data['status'] ?? ($data['role'] === 'driver' ? 'active' : null);

        $user = User::create($data);

        return response()->json(['user' => $this->payload($user)], 201);
    }

    // DELETE /api/users/{user}  — admin only, never yourself
    public function destroy(User $user)
    {
        $this->authorize('delete', $user);
        $user->delete();

        return response()->json(['message' => 'Deleted.']);
    }

    private function payload(User $u): array
    {
        return [
            'uid'       => (string) $u->id,
            'username'  => $u->username,
            'email'     => $u->email,
            'phone'     => $u->phone,
            'address'   => $u->address,
            'role'      => $u->role,
            'vehicle'   => $u->vehicle,
            'branch'    => $u->branch,
            'status'    => $u->status,
            'createdAt' => $u->created_at?->toISOString(),
        ];
    }
}
