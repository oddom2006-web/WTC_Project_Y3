'use client';
import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import { DEFAULT_CENTER, TILE_ATTR, TILE_URL, emojiIcon } from '@/lib/mapHelpers';
import type { Branch } from '@/types';

interface Props {
  branches: Branch[];
  sender:   string;                       // chosen drop-off branch name ('' = none)
  receiver: string;                       // chosen receiver branch name ('' = none)
  onPick:   (branchName: string) => void;
  height?:  number;
}

export function BranchPickerMap({ branches, sender, receiver, onPick, height = 300 }: Props) {
  const divRef    = useRef<HTMLDivElement>(null);
  const mapRef    = useRef<any>(null);
  const layerRef  = useRef<any>(null);
  const LRef      = useRef<any>(null);
  const fittedRef = useRef(false);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  const located = branches.filter(b => b.lat != null && b.lng != null);
  const missing = branches.length - located.length;

  function draw() {
    const L = LRef.current, map = mapRef.current, layer = layerRef.current;
    if (!L || !map || !layer) return;
    layer.clearLayers();
    const pts: [number, number][] = [];
    located.forEach(b => {
      const ll: [number, number] = [b.lat as number, b.lng as number];
      pts.push(ll);
      const role = b.name === sender ? '📤' : b.name === receiver ? '📥' : '🏢';
      const m = L.marker(ll, { icon: emojiIcon(L, role, role === '🏢' ? 34 : 42) })
        .bindTooltip(b.name, { permanent: true, direction: 'top', offset: [0, -30] })
        .addTo(layer);
      m.on('click', () => onPickRef.current(b.name));
    });
    if (!fittedRef.current && pts.length) {
      fittedRef.current = true;
      if (pts.length === 1) map.setView(pts[0], 14);
      else map.fitBounds(pts, { padding: [50, 50], maxZoom: 15 });
    }
  }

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
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null; layerRef.current = null; fittedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sig = located.map(b => `${b.id}:${b.lat}:${b.lng}:${b.name}`).join('|');
  useEffect(() => { draw(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [sig, sender, receiver]);

  return (
    <div>
      <div style={{ position: 'relative' }}>
        <div ref={divRef} style={{ height, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border2)' }} />
        {located.length === 0 && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(0,0,0,0.35)', color: '#fff', borderRadius: 12, fontSize: 14,
            textAlign: 'center', padding: 20, pointerEvents: 'none',
          }}>
            No branch has a map location yet — choose from the lists below.
          </div>
        )}
      </div>
      {missing > 0 && located.length > 0 && (
        <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 6 }}>
          {missing} branch{missing > 1 ? 'es are' : ' is'} not on the map yet — pick {missing > 1 ? 'them' : 'it'} from the lists.
        </div>
      )}
    </div>
  );
}
