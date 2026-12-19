'use client';
import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { getEcho } from '@/lib/echo';
import { getOrderLocation, type LiveLocation } from '@/lib/firestore';
import { useRoute } from '@/lib/useRoute';
import {
  DEFAULT_CENTER, TILE_ATTR, TILE_URL, emojiIcon, distanceKm,
  formatClock, formatDistance, formatDuration, type LatLng,
} from '@/lib/mapHelpers';
import type { Order } from '@/types';

export function LiveTrackMap({ order }: { order: Order }) {
  const orderId = order.orderId;
  const pickup: LatLng | null = order.pickupLat != null && order.pickupLng != null ? { lat: order.pickupLat, lng: order.pickupLng } : null;
  const dest:   LatLng | null = order.destLat   != null && order.destLng   != null ? { lat: order.destLat,   lng: order.destLng   } : null;
  const toPickup = order.status === 'assigned' && !!pickup;       // driver still on the way to collect
  const target: LatLng | null = toPickup ? pickup : dest;

  const mapDivRef   = useRef<HTMLDivElement>(null);
  const mapRef      = useRef<any>(null);
  const LRef        = useRef<any>(null);
  const driverRef   = useRef<any>(null);
  const pickupRef   = useRef<any>(null);
  const destRef     = useRef<any>(null);
  const lineRef     = useRef<any>(null);   // straight dashed fallback
  const routeRef    = useRef<any>(null);   // real road route
  const fittedRef   = useRef(false);

  const [ready,  setReady]  = useState(false);
  const [status, setStatus] = useState<'loading' | 'waiting' | 'live'>('loading');
  const [driver, setDriver] = useState<LatLng | null>(null);
  const [updatedAt, setUpdatedAt] = useState('');

  const { route, failed, arrivalAt, remainingS } = useRoute(driver, target);

  // ── map + live position (created once per order) ─────────────────────────
  useEffect(() => {
    let cancelled = false;
    const channelName = `order.${orderId}`;

    async function init() {
      const L = (await import('leaflet')).default;
      if (cancelled || !mapDivRef.current) return;
      LRef.current = L;

      const map = L.map(mapDivRef.current).setView(DEFAULT_CENTER, 12);
      L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19 }).addTo(map);
      mapRef.current = map;
      setReady(true);

      const place = (lat: number, lng: number, at?: string) => {
        if (!driverRef.current) {
          driverRef.current = L.marker([lat, lng], { icon: emojiIcon(L, '🛵', 38) }).addTo(map);
        } else {
          driverRef.current.setLatLng([lat, lng]);
        }
        setDriver({ lat, lng });
        if (at) setUpdatedAt(at);
        setStatus('live');
      };

      // Last known position first, so the map isn't empty until the next push
      try {
        const initial = await getOrderLocation(orderId);
        if (cancelled) return;
        if (initial) place(initial.lat, initial.lng, initial.updatedAt); else setStatus('waiting');
      } catch { if (!cancelled) setStatus('waiting'); }

      // Then live pushes over Reverb
      getEcho()?.private(channelName).listen('.location.updated', (e: LiveLocation) => {
        place(e.lat, e.lng, e.updatedAt);
      });
    }

    init();

    return () => {
      cancelled = true;
      getEcho()?.leave(channelName);
      mapRef.current?.remove();
      mapRef.current = null; driverRef.current = null; pickupRef.current = null; destRef.current = null;
      lineRef.current = null; routeRef.current = null; fittedRef.current = false;
      setReady(false);
    };
  }, [orderId]);

  // ── pick-up (📦) and delivery (📍) markers ───────────────────────────────
  useEffect(() => {
    const L = LRef.current, map = mapRef.current;
    if (!ready || !L || !map) return;
    if (pickupRef.current) { pickupRef.current.remove(); pickupRef.current = null; }
    if (destRef.current)   { destRef.current.remove();   destRef.current = null; }
    if (pickup) pickupRef.current = L.marker([pickup.lat, pickup.lng], { icon: emojiIcon(L, '📦', 36) }).bindTooltip('Pick-up').addTo(map);
    if (dest)   destRef.current   = L.marker([dest.lat, dest.lng],     { icon: emojiIcon(L, '📍', 40) }).bindTooltip('Delivery').addTo(map);
    if (!driver && (target ?? dest)) { const p = (target ?? dest) as LatLng; map.setView([p.lat, p.lng], 15); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pickup?.lat, pickup?.lng, dest?.lat, dest?.lng]);

  // When the leg changes (to pick-up → to delivery), frame the map again
  useEffect(() => { fittedRef.current = false; }, [toPickup]);

  // ── lines: real road route, or a dashed straight line until/unless it arrives ─
  useEffect(() => {
    const L = LRef.current, map = mapRef.current;
    if (!ready || !L || !map || !driver) return;

    if (route) {
      if (!routeRef.current) routeRef.current = L.polyline(route.geometry, { color: '#f0a500', weight: 5, opacity: 0.9 }).addTo(map);
      else routeRef.current.setLatLngs(route.geometry);
      if (lineRef.current) { lineRef.current.remove(); lineRef.current = null; }
    } else if (routeRef.current) {
      routeRef.current.remove(); routeRef.current = null;
    }

    if (!route && target) {
      const pts: [number, number][] = [[driver.lat, driver.lng], [target.lat, target.lng]];
      if (!lineRef.current) lineRef.current = L.polyline(pts, { color: '#f0a500', weight: 3, dashArray: '6 8' }).addTo(map);
      else lineRef.current.setLatLngs(pts);
    }

    // Frame the trip once (don't fight the customer if they pan/zoom afterwards)
    if (!fittedRef.current) {
      if (route)                    { map.fitBounds(route.geometry, { padding: [40, 40], maxZoom: 16 }); fittedRef.current = true; }
      else if (target && failed)    { map.fitBounds([[driver.lat, driver.lng], [target.lat, target.lng]], { padding: [40, 40], maxZoom: 16 }); fittedRef.current = true; }
      else if (!target)             { map.setView([driver.lat, driver.lng], 15); fittedRef.current = true; }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, driver?.lat, driver?.lng, route, failed, target?.lat, target?.lng]);

  const km = driver && target ? distanceKm(driver, target) : null;
  const goal = toPickup ? 'the pick-up point' : 'you';

  return (
    <div>
      <div style={{ position: 'relative' }}>
        <div ref={mapDivRef} style={{ height: 320, borderRadius: 12, overflow: 'hidden' }} />
        {status !== 'live' && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
            justifyContent: 'center', background: 'rgba(0,0,0,0.35)', color: '#fff',
            borderRadius: 12, fontSize: 14, pointerEvents: 'none',
          }}>
            {status === 'loading' ? 'Loading map…' : 'Waiting for driver location…'}
          </div>
        )}
      </div>

      {status === 'live' && (
        <div style={{ marginTop: 8 }}>
          {route && arrivalAt && remainingS != null ? (
            <>
              <div style={{ fontSize: 15, color: 'var(--text)' }}>
                🛵 {toPickup ? 'Driver reaches the pick-up point about' : 'Arriving about'} <strong>{formatClock(arrivalAt)}</strong>
                <span style={{ color: 'var(--text2)' }}> · {remainingS < 60 ? 'less than 1 min' : formatDuration(remainingS)} · {formatDistance(route.distanceM)} by road</span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>
                Estimated from typical road speeds — traffic can change it.
              </div>
            </>
          ) : (
            <div style={{ fontSize: 13, color: 'var(--text2)' }}>
              🛵 {km != null
                ? `Driver is about ${formatDistance(km * 1000)} from ${goal}${failed ? '' : ' — calculating arrival time…'}`
                : 'Driver is on the way'}
            </div>
          )}
          {updatedAt && (
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>
              Location updated {new Date(updatedAt).toLocaleTimeString()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
