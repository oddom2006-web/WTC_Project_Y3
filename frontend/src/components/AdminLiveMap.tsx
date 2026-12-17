'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { getEcho } from '@/lib/echo';
import { getBranches, getDriverLocations, getRoute, type DriverOnMap, type RouteInfo } from '@/lib/firestore';
import {
  DEFAULT_CENTER, TILE_ATTR, TILE_URL, emojiIcon, distanceKm, timeAgo,
  formatClock, formatDistance, formatDuration,
} from '@/lib/mapHelpers';
import type { Branch } from '@/types';

const ONLINE_MS = 3 * 60 * 1000; // drivers send a heartbeat every 30s; 3 min of silence = offline
const isOnline  = (d: DriverOnMap, now: number) => !!d.updatedAt && now - new Date(d.updatedAt).getTime() < ONLINE_MS;
const hasPos    = (d: DriverOnMap) => d.lat != null && d.lng != null;

type AdminOrder = DriverOnMap['orders'][number] & { pickupLat?: number | null; pickupLng?: number | null };

// Where an order is heading RIGHT NOW: the pick-up point until the parcel is picked up, then the delivery pin.
function targetOf(o: AdminOrder): { lat: number; lng: number; kind: 'pickup' | 'delivery' } | null {
  if (o.status === 'assigned' && o.pickupLat != null && o.pickupLng != null) return { lat: o.pickupLat, lng: o.pickupLng, kind: 'pickup' };
  if (o.destLat != null && o.destLng != null) return { lat: o.destLat, lng: o.destLng, kind: 'delivery' };
  return null;
}

// Popup built with DOM nodes + textContent (names/addresses are user-supplied, so never innerHTML)
function popupEl(d: DriverOnMap, now: number): HTMLElement {
  const root = document.createElement('div');
  const add = (text: string, bold = false, color?: string) => {
    const el = document.createElement('div');
    el.textContent = text;
    if (bold) el.style.fontWeight = '700';
    if (color) el.style.color = color;
    root.appendChild(el);
  };
  add(`🛵 ${d.username}`, true);
  add(isOnline(d, now) ? '● Online' : '○ Offline', false, isOnline(d, now) ? '#16a34a' : '#888');
  add(`Last seen: ${timeAgo(d.updatedAt, now)}`);
  add(d.orders.length ? `${d.orders.length} active order${d.orders.length > 1 ? 's' : ''}:` : 'No active orders');
  d.orders.forEach(o => add(`• ${o.orderId} → ${o.receiverName}`));
  return root;
}

export function AdminLiveMap() {
  const divRef     = useRef<HTMLDivElement>(null);
  const mapRef     = useRef<any>(null);
  const LRef       = useRef<any>(null);
  const markersRef = useRef<Record<string, any>>({});
  const branchLyr  = useRef<any>(null);
  const overlayLyr = useRef<any>(null);
  const fittedRef  = useRef(false);

  const [ready,    setReady]    = useState(false);
  const [drivers,  setDrivers]  = useState<DriverOnMap[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [now,      setNow]      = useState(Date.now());
  const [error,    setError]    = useState('');
  const [routes,   setRoutes]   = useState<Record<string, RouteInfo>>({});   // road route per order of the selected driver

  const load = useCallback(async () => {
    try { setDrivers(await getDriverLocations()); setError(''); }
    catch (e: any) { setError(e.message ?? 'Could not load drivers'); }
  }, []);
  const loadRef = useRef(load);
  loadRef.current = load;

  // ── map (created once) ────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !divRef.current) return;
      LRef.current = L;
      const map = L.map(divRef.current).setView(DEFAULT_CENTER, 12);
      L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19 }).addTo(map);
      branchLyr.current  = L.layerGroup().addTo(map);
      overlayLyr.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null; markersRef.current = {};
      branchLyr.current = null; overlayLyr.current = null; fittedRef.current = false;
    };
  }, []);

  // ── data: initial load + branches + live pushes + "online" clock ─────────
  useEffect(() => {
    load();
    getBranches().then(setBranches).catch(() => {});

    const echo = getEcho();
    echo?.private('drivers').listen('.driver.moved', (e: any) => {
      setDrivers(prev => {
        const cur = prev.find(d => d.uid === e.uid);
        // New driver, or their set of active orders changed → refetch for full details
        const known = cur ? cur.orders.map(o => o.orderId).sort().join(',') : null;
        const sent  = [...(e.orderIds ?? [])].sort().join(',');
        if (!cur || known !== sent) setTimeout(() => loadRef.current(), 0);
        if (!cur) return prev;
        return prev.map(d => d.uid === e.uid
          ? { ...d, lat: e.lat, lng: e.lng, heading: e.heading ?? null, updatedAt: e.updatedAt }
          : d);
      });
    });

    const clock = setInterval(() => setNow(Date.now()), 20000);
    return () => { clearInterval(clock); getEcho()?.leave('drivers'); };
  }, [load]);

  // ── branch markers ────────────────────────────────────────────────────────
  useEffect(() => {
    const L = LRef.current, layer = branchLyr.current;
    if (!ready || !L || !layer) return;
    layer.clearLayers();
    branches.filter(b => b.lat != null && b.lng != null).forEach(b => {
      L.marker([b.lat as number, b.lng as number], { icon: emojiIcon(L, '🏢', 28) })
        .bindTooltip(b.name, { direction: 'top', offset: [0, -24] })
        .addTo(layer);
    });
  }, [ready, branches]);

  // ── driver markers (created/moved in place so open popups don't flicker) ─
  useEffect(() => {
    const L = LRef.current, map = mapRef.current;
    if (!ready || !L || !map) return;
    const seen = new Set<string>();

    drivers.filter(hasPos).forEach(d => {
      seen.add(d.uid);
      const ll: [number, number] = [d.lat as number, d.lng as number];
      const icon = emojiIcon(L, '🛵', 38, { dim: !isOnline(d, now) });
      let m = markersRef.current[d.uid];
      if (!m) {
        m = L.marker(ll, { icon }).addTo(map);
        m.bindPopup(popupEl(d, now));
        m.on('click', () => setSelected(d.uid));
        markersRef.current[d.uid] = m;
      } else {
        m.setLatLng(ll);
        m.setIcon(icon);
        m.getPopup()?.setContent(popupEl(d, now));
      }
    });
    Object.keys(markersRef.current).forEach(uid => {
      if (!seen.has(uid)) { markersRef.current[uid].remove(); delete markersRef.current[uid]; }
    });

    // Fit everything once, the first time there is something to show
    if (!fittedRef.current) {
      const pts = drivers.filter(hasPos).map(d => [d.lat, d.lng] as [number, number]);
      if (pts.length) {
        fittedRef.current = true;
        if (pts.length === 1) map.setView(pts[0], 14);
        else map.fitBounds(pts, { padding: [60, 60], maxZoom: 15 });
      }
    }
  }, [ready, drivers, now]);

  // ── selected driver: road route + ETA for each of their orders ───────────
  // Fetched on selection, then every 45 s — NOT on every GPS ping (keeps the routing server calm).
  const driversRef = useRef(drivers);
  driversRef.current = drivers;
  const selDriver  = drivers.find(d => d.uid === selected) ?? null;
  const selOrdersKey = selDriver ? selDriver.orders.map(o => o.orderId).sort().join(',') : '';
  const selHasPos  = !!selDriver && hasPos(selDriver);

  useEffect(() => {
    setRoutes({});
    if (!selected || !selHasPos) return;
    let cancelled = false;

    const run = async () => {
      const d = driversRef.current.find(x => x.uid === selected);
      if (!d || !hasPos(d)) return;
      const from = { lat: d.lat as number, lng: d.lng as number };
      const next: Record<string, RouteInfo> = {};
      await Promise.all(
        d.orders
          .filter(o => targetOf(o as AdminOrder) != null)
          .slice(0, 6)
          .map(async o => {
            const t = targetOf(o as AdminOrder) as { lat: number; lng: number };
            try { next[o.orderId] = await getRoute(from, { lat: t.lat, lng: t.lng }); }
            catch { /* no route for this one — the straight line is drawn instead */ }
          })
      );
      if (!cancelled) setRoutes(next);
    };

    run();
    const id = setInterval(run, 45000);
    return () => { cancelled = true; clearInterval(id); };
  }, [selected, selHasPos, selOrdersKey]);

  // ── selected driver: draw where each of their orders is going ────────────
  useEffect(() => {
    const L = LRef.current, layer = overlayLyr.current;
    if (!ready || !L || !layer) return;
    layer.clearLayers();
    const d = drivers.find(x => x.uid === selected);
    if (!d || !hasPos(d)) return;
    d.orders.forEach(o => {
      const tg = targetOf(o as AdminOrder);
      if (!tg) return;
      const r = routes[o.orderId];
      if (r) L.polyline(r.geometry, { color: '#f0a500', weight: 5, opacity: 0.85 }).addTo(layer);
      else   L.polyline([[d.lat, d.lng], [tg.lat, tg.lng]], { color: '#f0a500', weight: 3, dashArray: '6 8' }).addTo(layer);
      L.marker([tg.lat, tg.lng], { icon: emojiIcon(L, tg.kind === 'pickup' ? '📦' : '📍', 34) })
        .bindTooltip(`${o.orderId} → ${tg.kind === 'pickup' ? 'pick-up' : o.receiverName}`, { direction: 'top', offset: [0, -28] })
        .addTo(layer);
    });
  }, [ready, drivers, selected, routes]);

  function focusDriver(d: DriverOnMap) {
    setSelected(d.uid);
    if (hasPos(d) && mapRef.current) {
      mapRef.current.setView([d.lat, d.lng], Math.max(mapRef.current.getZoom(), 14));
      markersRef.current[d.uid]?.openPopup();
    }
  }

  const online  = drivers.filter(d => isOnline(d, now)).length;
  const sel     = drivers.find(d => d.uid === selected) ?? null;

  return (
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'stretch' }}>
      <div style={{ flex: '1 1 520px', minWidth: 0 }}>
        <div ref={divRef} style={{ height: 600, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border2)' }} />
        <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 6 }}>
          🛵 driver (greyed = offline) · 🏢 branch · 📍 + road route for the selected driver's orders
        </div>
      </div>

      <div style={{
        flex: '0 1 300px', minWidth: 260, maxHeight: 640, overflowY: 'auto',
        background: 'var(--bg2)', border: '1px solid var(--border2)', borderRadius: 12, padding: 12,
      }}>
        <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 2 }}>Drivers</div>
        <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 10 }}>
          {online} online · {drivers.length - online} offline
        </div>
        {error && <div style={{ fontSize: 12, color: 'var(--red)', marginBottom: 8 }}>{error}</div>}

        {drivers.length === 0 && !error && (
          <div style={{ fontSize: 13, color: 'var(--text3)' }}>No drivers yet. Add one in the Drivers section.</div>
        )}

        {drivers.map(d => {
          const on = isOnline(d, now);
          const active = d.uid === selected;
          return (
            <button
              key={d.uid} type="button" onClick={() => focusDriver(d)}
              style={{
                display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer', marginBottom: 8,
                padding: '10px 12px', borderRadius: 10, color: 'var(--text)',
                border: active ? '2px solid var(--accent)' : '1px solid var(--border2)',
                background: active ? 'var(--accent-dim)' : 'var(--bg3)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <strong style={{ fontSize: 14 }}>{d.username}</strong>
                <span style={{ fontSize: 12, color: on ? '#16a34a' : 'var(--text3)' }}>{on ? '● online' : '○ offline'}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 2 }}>
                {hasPos(d) ? `seen ${timeAgo(d.updatedAt, now)}` : 'no location yet'}
                {d.branch ? ` · ${d.branch}` : ''}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2 }}>
                {d.orders.length ? `${d.orders.length} active order${d.orders.length > 1 ? 's' : ''}` : 'idle'}
              </div>
            </button>
          );
        })}

        {sel && sel.orders.length > 0 && (
          <div style={{ marginTop: 6, paddingTop: 10, borderTop: '1px solid var(--border2)' }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text)', marginBottom: 6 }}>{sel.username}'s orders</div>
            {sel.orders.map(o => {
              const tg = targetOf(o as AdminOrder);
              const km = hasPos(sel) && tg
                ? distanceKm({ lat: sel.lat as number, lng: sel.lng as number }, { lat: tg.lat, lng: tg.lng })
                : null;
              return (
                <div key={o.orderId} style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 8 }}>
                  <div><strong>{o.orderId}</strong> · {o.status}</div>
                  <div>{o.receiverName} — {o.address}</div>
                  {tg && <div style={{ color: 'var(--text3)' }}>{tg.kind === 'pickup' ? '📦 heading to the pick-up point' : '📍 heading to the delivery pin'}</div>}
                  <div style={{ color: 'var(--text3)' }}>
                    {routes[o.orderId]
                      ? `${formatDuration(routes[o.orderId].etaS)} · ${formatDistance(routes[o.orderId].distanceM)} by road · arrives ≈ ${formatClock(routes[o.orderId].fetchedAt + routes[o.orderId].etaS * 1000)}`
                      : km != null
                        ? `${formatDistance(km * 1000)} straight-line`
                        : 'no map location for this order'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
