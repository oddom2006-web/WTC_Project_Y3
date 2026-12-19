export type LatLng = { lat: number; lng: number };
export type LeafletNS = typeof import('leaflet');

// Default view when nothing is known yet: Phnom Penh.
export const DEFAULT_CENTER: [number, number] = [11.5564, 104.9282];

export const TILE_URL  = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTR = '&copy; OpenStreetMap contributors';

// Emoji markers (L.divIcon) — no image files to bundle or download, so they
// never break under Next.js and work offline once the tiles are cached.
export function emojiIcon(L: LeafletNS, emoji: string, size = 36, opts: { dim?: boolean } = {}) {
  return L.divIcon({
    className: '', // drop Leaflet's default white box
    html: `<div style="font-size:${size - 8}px;line-height:${size}px;text-align:center;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45));${opts.dim ? 'opacity:.45;filter:grayscale(1);' : ''}">${emoji}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size - 2],
  });
}

// Straight-line distance in km (good enough for "driver is ~2.1 km away").
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function mapsDirectionsUrl(dest: LatLng): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}&travelmode=driving`;
}

// "just now" / "5 min ago" / "2 h ago" — for the admin map's last-seen text.
export function timeAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'never';
  const sec = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (sec < 45)    return 'just now';
  if (sec < 3600)  return `${Math.round(sec / 60)} min ago`;
  if (sec < 86400) return `${Math.round(sec / 3600)} h ago`;
  return `${Math.round(sec / 86400)} d ago`;
}

// ── formatting for road routes / ETA ──────────────────────────────────────────
export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`;
}

export function formatDuration(s: number): string {
  const min = Math.max(1, Math.round(s / 60));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

// Arrival clock time, e.g. "3:42 PM"
export function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
