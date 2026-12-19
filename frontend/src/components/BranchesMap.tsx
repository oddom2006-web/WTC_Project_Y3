'use client';
import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import { DEFAULT_CENTER, TILE_ATTR, TILE_URL, emojiIcon } from '@/lib/mapHelpers';
import type { Branch } from '@/types';

export function BranchesMap({ branches, height = 320 }: { branches: Branch[]; height?: number }) {
  const divRef   = useRef<HTMLDivElement>(null);
  const mapRef   = useRef<any>(null);
  const layerRef = useRef<any>(null);
  const LRef     = useRef<any>(null);

  const located = branches.filter(b => b.lat != null && b.lng != null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !divRef.current) return;
      LRef.current = L;
      const map = L.map(divRef.current).setView(DEFAULT_CENTER, 7);
      L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19 }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      draw();
    })();
    return () => { cancelled = true; mapRef.current?.remove(); mapRef.current = null; layerRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function draw() {
    const L = LRef.current, map = mapRef.current, layer = layerRef.current;
    if (!L || !map || !layer) return;
    layer.clearLayers();
    const pts: [number, number][] = [];
    located.forEach(b => {
      const ll: [number, number] = [b.lat as number, b.lng as number];
      pts.push(ll);
      L.marker(ll, { icon: emojiIcon(L, '🏢', 36) })
        .bindTooltip(b.name, { permanent: true, direction: 'top', offset: [0, -30] })
        .addTo(layer);
    });
    if (pts.length === 1) map.setView(pts[0], 14);
    else if (pts.length > 1) map.fitBounds(pts, { padding: [50, 50], maxZoom: 15 });
  }

  // Redraw when branches (or their coordinates) change
  const sig = located.map(b => `${b.id}:${b.lat}:${b.lng}:${b.name}`).join('|');
  useEffect(() => { draw(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [sig]);

  return (
    <div style={{ position: 'relative' }}>
      <div ref={divRef} style={{ height, borderRadius: 12, overflow: 'hidden' }} />
      {located.length === 0 && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(0,0,0,0.35)', color: '#fff', borderRadius: 12, fontSize: 14,
          textAlign: 'center', padding: 20, pointerEvents: 'none',
        }}>
          No branch has a location yet — edit a branch and drop its pin on the map.
        </div>
      )}
    </div>
  );
}
