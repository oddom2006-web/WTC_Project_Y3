import type { User, Order, Branch, Notification, OrderStatus } from '@/types';
import { api, ApiError } from './api';

// ── ORDERS ────────────────────────────────────────────────────────────────────

export async function getOrders(filter?: (o: Order) => boolean): Promise<Order[]> {
  const { orders } = await api<{ orders: Order[] }>('/orders');
  return filter ? orders.filter(filter) : orders;
}

// New — supported because OrderController::index accepts ?assignedDriver=.
// Used by driver/page.tsx instead of its old direct Firestore query() call.
export async function getOrdersByDriver(driverUid: string): Promise<Order[]> {
  const { orders } = await api<{ orders: Order[] }>(`/orders?assignedDriver=${encodeURIComponent(driverUid)}`);
  return orders;
}

export async function getOrder(orderId: string): Promise<Order | null> {
  try {
    const { order } = await api<{ order: Order }>(`/orders/${encodeURIComponent(orderId)}`);
    return order;
  } catch {
    return null;
  }
}

// NOTE: order/tracking IDs are now generated server-side (OrderController::store)
// to avoid two clients generating the same ID at once, so `order` here should
// omit orderId/trackingId/status/history/createdAt/updatedAt — the API fills them in.
export async function createOrder(order: Partial<Order>): Promise<Order> {
  const { order: created } = await api<{ order: Order }>('/orders', { method: 'POST', body: order });
  return created;
}

export async function updateOrder(orderId: string, fields: Partial<Order>): Promise<void> {
  await api(`/orders/${encodeURIComponent(orderId)}`, { method: 'PATCH', body: fields });
}

export async function updateOrderStatus(
  orderId: string,
  newStatus: OrderStatus,
  note: string
): Promise<void> {
  await api(`/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'POST',
    body: { status: newStatus, note },
  });
}

export async function deleteOrder(orderId: string): Promise<void> {
  await api(`/orders/${encodeURIComponent(orderId)}`, { method: 'DELETE' });
}

// Kept for compatibility — no longer needed by callers (the API assigns IDs
// on create), but harmless to keep around if anything still imports it.
export async function genOrderId(): Promise<{ orderId: string; trackingId: string }> {
  const ts  = Date.now().toString(36).toUpperCase();
  const rnd = Math.random().toString(36).slice(2, 5).toUpperCase();
  return { orderId: `DOM-${ts}${rnd}`, trackingId: `TRK-${ts}${rnd}-2026` };
}

// ── USERS ─────────────────────────────────────────────────────────────────────

export async function getUser(uid: string): Promise<User | null> {
  try {
    const { user } = await api<{ user: User }>(`/users/${encodeURIComponent(uid)}`);
    return user;
  } catch {
    return null;
  }
}

export async function updateUser(uid: string, fields: Partial<User>): Promise<void> {
  await api(`/users/${encodeURIComponent(uid)}`, { method: 'PATCH', body: fields });
}

export async function getUsersByRole(role: string): Promise<User[]> {
  const { users } = await api<{ users: User[] }>(`/users?role=${encodeURIComponent(role)}`);
  return users;
}

// New — replaces the old admin/page.tsx "secondary Firebase app" hack.
// The Laravel API creates the auth account + profile in one request, admin-only
// (enforced by UserPolicy::create + the 'role:admin' route middleware).
export async function createStaffAccount(fields: {
  username: string; email: string; password: string; role: 'driver' | 'employee' | 'admin';
  phone?: string; vehicle?: string; branch?: string; status?: 'active' | 'inactive';
}): Promise<User> {
  const { user } = await api<{ user: User }>('/users', { method: 'POST', body: fields });
  return user;
}

export async function deleteUser(uid: string): Promise<void> {
  await api(`/users/${encodeURIComponent(uid)}`, { method: 'DELETE' });
}

// ── BRANCHES ──────────────────────────────────────────────────────────────────

export async function getBranches(): Promise<Branch[]> {
  const { branches } = await api<{ branches: Branch[] }>('/branches');
  return branches;
}

export async function addBranch(name: string, lat?: number, lng?: number): Promise<string> {
  const { branch } = await api<{ branch: Branch }>('/branches', { method: 'POST', body: { name, lat, lng } });
  return branch.id;
}

export async function updateBranch(id: string, name: string, lat?: number, lng?: number): Promise<void> {
  await api(`/branches/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name, lat, lng } });
}

export async function deleteBranch(id: string): Promise<void> {
  await api(`/branches/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ── NOTIFICATIONS ─────────────────────────────────────────────────────────────

export async function getNotifications(uid: string): Promise<Notification[]> {
  // uid kept in the signature for compatibility; the API always scopes to
  // the authenticated caller (mirrors the old Firestore security rule).
  const { notifications } = await api<{ notifications: Notification[] }>('/notifications');
  return notifications;
}

export async function addNotification(
  uid:   string,
  title: string,
  body:  string,
  type:  Notification['type'] = 'info'
): Promise<void> {
  await api('/notifications', { method: 'POST', body: { uid, title, body, type } });
}

export async function markAllNotifsRead(uid: string): Promise<void> {
  await api('/notifications/mark-all-read', { method: 'PATCH' });
}

export async function getUnreadCount(uid: string): Promise<number> {
  const { unread } = await api<{ unread: number }>('/notifications/unread-count');
  return unread;
}

// ── LIVE TRACKING ─────────────────────────────────────────────────────────────

export interface LiveLocation {
  lat: number;
  lng: number;
  heading: number | null;
  updatedAt: string;
}

// Called from the driver's browser (via navigator.geolocation.watchPosition)
// every few seconds while a delivery is active.
export async function updateDriverLocation(
  lat: number, lng: number, heading?: number | null, speed?: number | null
): Promise<void> {
  await api('/driver/location', { method: 'POST', body: { lat, lng, heading, speed } });
}

// Initial marker position for the tracking map, before the first WebSocket push arrives.
export async function getOrderLocation(orderId: string): Promise<LiveLocation | null> {
  const { location } = await api<{ location: LiveLocation | null }>(
    `/orders/${encodeURIComponent(orderId)}/location`
  );
  return location;
}

// ── ADMIN LIVE MAP ────────────────────────────────────────────────────────────

export interface DriverOnMap {
  uid:       string;
  username:  string;
  branch?:   string | null;
  status?:   string | null;
  lat:       number | null;
  lng:       number | null;
  heading:   number | null;
  updatedAt: string | null;
  orders: {
    orderId: string; status: string; receiverName: string; address: string;
    destLat: number | null; destLng: number | null;
  }[];
}

// Every driver with last known position + the orders they're carrying (admin/employee only).
export async function getDriverLocations(): Promise<DriverOnMap[]> {
  const { drivers } = await api<{ drivers: DriverOnMap[] }>('/driver-locations');
  return drivers;
}

// ── ROAD ROUTE + ETA ──────────────────────────────────────────────────────────

export interface RouteInfo {
  distanceM: number;               // metres by road
  durationS: number;               // raw driving time from the routing engine
  etaS:      number;               // durationS stretched for real traffic — use this for ETA
  geometry:  [number, number][];   // [lat, lng] points of the road route
  fetchedAt: number;               // Date.now() when received (arrival = fetchedAt + etaS * 1000)
}

// Road route between two points, via the API's /route proxy (OSRM). Throws if the
// routing service is down — callers fall back to a straight line.
export async function getRoute(
  from: { lat: number; lng: number }, to: { lat: number; lng: number }
): Promise<RouteInfo> {
  const q = `from=${from.lat},${from.lng}&to=${to.lat},${to.lng}`;
  const r = await api<Omit<RouteInfo, 'fetchedAt'>>(`/route?${q}`);
  return { ...r, fetchedAt: Date.now() };
}


// ── PRICE QUOTE ───────────────────────────────────────────────────────────────

export interface Quote {
  price:       number;
  distanceKm:  number | null;
  basis:       'road' | 'estimated' | 'none';   // road = real routing distance; estimated = straight line x factor
  directPrice: number | null;                   // branch drop-off only: what direct delivery would cost for the same trip
}

// Price preview for the order form. The server recomputes the real price when the order is created.
export async function getQuote(p: {
  serviceType: 'direct' | 'consolidated'; weight: number;
  fromLat?: number; fromLng?: number; toLat?: number; toLng?: number;   // direct: pick-up pin -> delivery pin
  branch?: string; receiverBranch?: string;                             // branch drop-off: by branch name
}): Promise<Quote> {
  return api<Quote>('/quote', { method: 'POST', body: p });
}

// ── PAYMENTS ──────────────────────────────────────────────────────────────────
// The server is the only thing that can mark an order paid. These just call it.

export interface PaymentInfo {
  id:        string;
  orderId:   string;
  method:    'cash' | 'qr_manual' | 'khqr' | 'aba' | 'override';
  provider:  'bakong' | 'payway' | null;
  status:    'pending' | 'paid' | 'failed' | 'expired' | 'voided';
  amount:    number;
  currency:  string;
  reference: string | null;
  qrString:  string | null;      // only while pending — the QR the payer scans
  deeplink:  string | null;      // ABA Mobile deeplink (only while pending)
  expiresAt: string | null;
  paidAt:    string | null;
  collectedByName: string | null;
  note:      string | null;
  createdAt: string;
}

export interface PaymentConfig { bakong: boolean; aba: boolean; currency: string }

// Which online methods the server has switched on (hide the rest in the UI)
export async function getPaymentConfig(): Promise<PaymentConfig> {
  return api<PaymentConfig>('/payments/config');
}

export async function getOrderPayments(orderId: string): Promise<PaymentInfo[]> {
  const { payments } = await api<{ payments: PaymentInfo[] }>(`/orders/${encodeURIComponent(orderId)}/payments`);
  return payments;
}

// Creates (or re-shows) the QR for a KHQR / ABA payment
export async function startOnlinePayment(orderId: string, provider: 'bakong' | 'aba'): Promise<PaymentInfo> {
  const { payment } = await api<{ payment: PaymentInfo }>(`/orders/${encodeURIComponent(orderId)}/payments/online`, { method: 'POST', body: { provider } });
  return payment;
}

// Current state of one payment (the server re-checks the bank if it is still pending)
export async function getPayment(id: string): Promise<PaymentInfo> {
  const { payment } = await api<{ payment: PaymentInfo }>(`/payments/${encodeURIComponent(id)}`);
  return payment;
}

// Driver / branch employee / admin confirms the money was handed over
export async function collectPayment(orderId: string, body: { method: 'cash' | 'qr_manual'; reference?: string; note?: string }): Promise<PaymentInfo> {
  const { payment } = await api<{ payment: PaymentInfo }>(`/orders/${encodeURIComponent(orderId)}/payments/collect`, { method: 'POST', body });
  return payment;
}

// Admin correction — a reason is mandatory and ends up in the order history
export async function overridePayment(orderId: string, paid: boolean, reason: string): Promise<void> {
  await api(`/orders/${encodeURIComponent(orderId)}/payments/override`, { method: 'POST', body: { paid, reason } });
}

// ── PUBLIC TRACKING ───────────────────────────────
export interface PublicTracking {
  trackingId:     string;
  status:         OrderStatus;
  branch:         string;
  receiverBranch: string | null;
  serviceType:    string | null;
  packageType:    string;
  weight:         number;
  createdAt:      string;
  updatedAt:      string;
  history:        { status: OrderStatus; time: string }[];
  scheduledDispatchAt?: string | null;
}

export async function getPublicTracking(trackingId: string): Promise<PublicTracking | null> {
  try {
    return await api<PublicTracking>(`/track/${encodeURIComponent(trackingId)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}