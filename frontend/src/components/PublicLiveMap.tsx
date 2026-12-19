'use client';
import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { api } from '@/lib/api';
import { DEFAULT_CENTER, TILE_ATTR, TILE_URL, emojiIcon } from '@/lib/mapHelpers';

interface LiveInfo {
  live:        boolean;
  lat?:        number;
  lng?:        number;
  updatedAt?:  string;
  etaMinutes?: number;
  distanceKm?: number;
}

export interface LiveLabels {
  waiting:  string;   // "Waiting for the driver's location…"
  onTheWay: string;   // "The driver is on the way"
  away:     string;   // "About {km} km away · arriving in about {min} min"
  updated:  string;   // "Location updated"
}

export function PublicLiveMap({ trackingId, labels }: { trackingId: string; labels: LiveLabels }) {
  const divRef       = useRef<HTMLDivElement>(null);
  const mapRef       = useRef<any>(null);
  const LRef         = useRef<any>(null);
  const markerRef    = useRef<any>(null);
  const userMovedRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [live,  setLive]  = useState<LiveInfo | null>(null);

  // Map (once)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !divRef.current) return;
      LRef.current = L;
      const map = L.map(divRef.current).setView(DEFAULT_CENTER, 12);
      L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19 }).addTo(map);
      map.on('dragstart', () => { userMovedRef.current = true; });   // stop following once the visitor pans
      mapRef.current = map;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null; markerRef.current = null; userMovedRef.current = false;
      setReady(false);
    };
  }, [trackingId]);

  // Ask for the position every 10 s (skipped while the tab is hidden)
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const r = await api<LiveInfo>(`/track/${encodeURIComponent(trackingId)}/live`);
        if (!cancelled) setLive(r);
      } catch { /* a missed update is fine, the next one will do */ }
    };
    tick();
    const id = setInterval(tick, 10000);
    return () => { cancelled = true; clearInterval(id); };
  }, [trackingId]);

  // Move the marker
  useEffect(() => {
    const L = LRef.current, map = mapRef.current;
    if (!ready || !L || !map || !live?.live || live.lat == null || live.lng == null) return;
    const ll: [number, number] = [live.lat, live.lng];
    if (!markerRef.current) {
      markerRef.current = L.marker(ll, { icon: emojiIcon(L, '🛵', 40) }).addTo(map);
      map.setView(ll, 15);
    } else {
      markerRef.current.setLatLng(ll);
      if (!userMovedRef.current) map.panTo(ll);
    }
  }, [ready, live]);

  const hasPosition = !!live?.live && live.lat != null;

  let info = labels.onTheWay;
  if (hasPosition && live?.etaMinutes != null && live.distanceKm != null) {
    info = labels.away.replace('{km}', String(live.distanceKm)).replace('{min}', String(live.etaMinutes));
  }

  return (
    <div>
      <div style={{ position: 'relative' }}>
        <div ref={divRef} style={{ height: 300, borderRadius: 16, overflow: 'hidden', border: '1px solid var(--border2)' }} />
        {!hasPosition && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(0,0,0,0.35)', color: '#fff', borderRadius: 16, fontSize: 14, textAlign: 'center',
            padding: 16, pointerEvents: 'none',
          }}>
            {labels.waiting}
          </div>
        )}
      </div>
      {hasPosition && (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 15, color: 'var(--text)', fontWeight: 600 }}>🛵 {info}</div>
          {live?.updatedAt && (
            <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 2 }}>
              {labels.updated} {new Date(live.updatedAt).toLocaleTimeString()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
