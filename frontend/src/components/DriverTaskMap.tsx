'use client';
import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { useRoute } from '@/lib/useRoute';
import {
  DEFAULT_CENTER, TILE_ATTR, TILE_URL, emojiIcon, distanceKm, mapsDirectionsUrl,
  formatClock, formatDistance, formatDuration, type LatLng,
} from '@/lib/mapHelpers';
import type { Order } from '@/types';

export function DriverTaskMap({ order, height = 260 }: { order: Order; height?: number }) {
  const pickup: LatLng | null = order.pickupLat != null && order.pickupLng != null ? { lat: order.pickupLat, lng: order.pickupLng } : null;
  const dest:   LatLng | null = order.destLat   != null && order.destLng   != null ? { lat: order.destLat,   lng: order.destLng   } : null;
  const toPickup = order.status === 'assigned' && !!pickup;
  const target: LatLng | null = toPickup ? pickup : dest;

  const divRef     = useRef<HTMLDivElement>(null);
  const mapRef     = useRef<any>(null);
  const LRef       = useRef<any>(null);
  const meRef      = useRef<any>(null);
  const pickupRef  = useRef<any>(null);
  const destRef    = useRef<any>(null);
  const lineRef    = useRef<any>(null);
  const routeRef   = useRef<any>(null);
  const fittedRef  = useRef(false);

  const [ready,  setReady]  = useState(false);
  const [me,     setMe]     = useState<LatLng | null>(null);
  const [denied, setDenied] = useState(false);

  const { route, failed, arrivalAt, remainingS } = useRoute(me, target);

  // Map (once per order)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !divRef.current) return;
      LRef.current = L;
      const start = target ?? dest ?? pickup;
      const map = L.map(divRef.current).setView(start ? [start.lat, start.lng] : DEFAULT_CENTER, start ? 15 : 12);
      L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19 }).addTo(map);
      mapRef.current = map;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null; meRef.current = null; pickupRef.current = null; destRef.current = null;
      lineRef.current = null; routeRef.current = null; fittedRef.current = false;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.orderId]);

  // Pick-up and delivery markers
  useEffect(() => {
    const L = LRef.current, map = mapRef.current;
    if (!ready || !L || !map) return;
    if (pickupRef.current) { pickupRef.current.remove(); pickupRef.current = null; }
    if (destRef.current)   { destRef.current.remove();   destRef.current = null; }
    if (pickup) pickupRef.current = L.marker([pickup.lat, pickup.lng], { icon: emojiIcon(L, '📦', 36) }).bindTooltip('Pick-up').addTo(map);
    if (dest)   destRef.current   = L.marker([dest.lat, dest.lng],     { icon: emojiIcon(L, '📍', 40) }).bindTooltip('Delivery').addTo(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pickup?.lat, pickup?.lng, dest?.lat, dest?.lng]);

  useEffect(() => { fittedRef.current = false; }, [toPickup]);

  // Driver's own position, straight from the device GPS
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) { setDenied(true); return; }
    const id = navigator.geolocation.watchPosition(
      pos => setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      ()  => setDenied(true),
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // My marker + road route (dashed straight line only as a fallback)
  useEffect(() => {
    const L = LRef.current, map = mapRef.current;
    if (!ready || !L || !map || !me) return;

    if (!meRef.current) meRef.current = L.marker([me.lat, me.lng], { icon: emojiIcon(L, '🛵', 36) }).addTo(map);
    else meRef.current.setLatLng([me.lat, me.lng]);

    if (route) {
      if (!routeRef.current) routeRef.current = L.polyline(route.geometry, { color: '#f0a500', weight: 5, opacity: 0.9 }).addTo(map);
      else routeRef.current.setLatLngs(route.geometry);
      if (lineRef.current) { lineRef.current.remove(); lineRef.current = null; }
    } else {
      if (routeRef.current) { routeRef.current.remove(); routeRef.current = null; }
      if (target) {
        const pts: [number, number][] = [[me.lat, me.lng], [target.lat, target.lng]];
        if (!lineRef.current) lineRef.current = L.polyline(pts, { color: '#f0a500', weight: 3, dashArray: '6 8' }).addTo(map);
        else lineRef.current.setLatLngs(pts);
      }
    }

    if (!fittedRef.current && target) {
      if (route)       { map.fitBounds(route.geometry, { padding: [40, 40], maxZoom: 16 }); fittedRef.current = true; }
      else if (failed) { map.fitBounds([[me.lat, me.lng], [target.lat, target.lng]], { padding: [40, 40], maxZoom: 16 }); fittedRef.current = true; }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, me?.lat, me?.lng, route, failed, target?.lat, target?.lng]);

  if (!target) return null;

  const km    = me ? distanceKm(me, target) : null;
  const where = toPickup ? 'the pick-up point' : "the customer's delivery pin";

  let info: string;
  if (route && arrivalAt && remainingS != null) {
    info = `🧭 ${remainingS < 60 ? 'under 1 min' : formatDuration(remainingS)} · ${formatDistance(route.distanceM)} by road · arrive ≈ ${formatClock(arrivalAt)}`;
  } else if (km != null) {
    info = `🛵 ${formatDistance(km * 1000)} straight-line to ${where}${failed ? '' : ' — finding the road route…'}`;
  } else {
    info = denied ? 'Allow location access to see your route.' : 'Finding your location…';
  }

  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', marginBottom: 6 }}>
        {toPickup ? '📦 Next stop: collect the parcel' : '📍 Next stop: deliver the parcel'}
      </div>
      <div ref={divRef} style={{ height, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border2)' }} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, color: 'var(--text2)' }}>{info}</span>
        <a
          href={mapsDirectionsUrl(target)} target="_blank" rel="noopener noreferrer"
          style={{ padding: '8px 14px', borderRadius: 8, background: 'var(--accent)', color: '#111', fontWeight: 700, fontSize: 13, textDecoration: 'none' }}
        >🧭 Navigate to {toPickup ? 'pick-up' : 'delivery'}</a>
      </div>
    </div>
  );
}
