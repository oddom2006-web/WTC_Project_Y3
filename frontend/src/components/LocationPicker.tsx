'use client';
import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { DEFAULT_CENTER, TILE_ATTR, TILE_URL, emojiIcon, type LatLng } from '@/lib/mapHelpers';

interface Props {
  value:     LatLng | null;
  onChange:  (p: LatLng) => void;
  height?:   number;
}

export function LocationPicker({ value, onChange, height = 300 }: Props) {
  const divRef    = useRef<HTMLDivElement>(null);
  const mapRef    = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const LRef      = useRef<any>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [query,  setQuery]  = useState('');
  const [busy,   setBusy]   = useState(false);
  const [notice, setNotice] = useState('');

  // Put (or move) the pin and tell the parent.
  function placePin(p: LatLng, opts: { zoom?: boolean; notify?: boolean } = {}) {
    const L = LRef.current, map = mapRef.current;
    if (!L || !map) return;
    if (!markerRef.current) {
      const m = L.marker([p.lat, p.lng], { draggable: true, icon: emojiIcon(L, '📍', 40) }).addTo(map);
      m.on('dragend', () => {
        const ll = m.getLatLng();
        onChangeRef.current({ lat: ll.lat, lng: ll.lng });
      });
      markerRef.current = m;
    } else {
      markerRef.current.setLatLng([p.lat, p.lng]);
    }
    if (opts.zoom) map.setView([p.lat, p.lng], 17);
    if (opts.notify !== false) onChangeRef.current(p);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !divRef.current) return;
      LRef.current = L;

      const map = L.map(divRef.current).setView(
        value ? [value.lat, value.lng] : DEFAULT_CENTER, value ? 17 : 12
      );
      L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19 }).addTo(map);
      map.on('click', (e: any) => placePin({ lat: e.latlng.lat, lng: e.latlng.lng }));
      mapRef.current = map;
      if (value) placePin(value, { notify: false });
    })();

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Parent changed/cleared the value (e.g. form reset after submit)
  useEffect(() => {
    if (!mapRef.current) return;
    if (value) {
      placePin(value, { notify: false });
      // typed/changed from outside and now off-screen → bring it into view
      if (!mapRef.current.getBounds().contains([value.lat, value.lng])) {
        mapRef.current.setView([value.lat, value.lng], 16);
      }
    } else if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.lat, value?.lng]);

  async function search() {
    const q = query.trim();
    if (!q) return;
    setBusy(true); setNotice('');
    try {
      const res  = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=kh&q=${encodeURIComponent(q)}`,
        { headers: { Accept: 'application/json' } }
      );
      const list = await res.json();
      if (!list.length) { setNotice('No match found — try a nearby landmark, or click the map.'); return; }
      placePin({ lat: parseFloat(list[0].lat), lng: parseFloat(list[0].lon) }, { zoom: true });
    } catch {
      setNotice('Search is unavailable right now — click the map to drop the pin instead.');
    } finally { setBusy(false); }
  }

  function useMyLocation() {
    setNotice('');
    if (!navigator.geolocation) { setNotice('Location is not supported by this browser.'); return; }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      pos => { placePin({ lat: pos.coords.latitude, lng: pos.coords.longitude }, { zoom: true }); setBusy(false); },
      ()  => { setNotice('Could not get your location — allow location access, or click the map.'); setBusy(false); },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  const inputStyle: React.CSSProperties = {
    flex: 1, minWidth: 0, padding: '9px 12px', borderRadius: 8,
    border: '1px solid var(--border2)', background: 'var(--bg3)', color: 'var(--text)', fontSize: 14,
  };
  const btnStyle: React.CSSProperties = {
    padding: '9px 14px', borderRadius: 8, border: '1px solid var(--border2)',
    background: 'var(--bg3)', color: 'var(--text)', cursor: 'pointer', fontSize: 13, whiteSpace: 'nowrap',
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <input
          style={inputStyle}
          placeholder="Search a place or street (e.g. Aeon Mall Phnom Penh)"
          value={query}
          onChange={e => setQuery(e.target.value)}
          // Enter must search, not submit the surrounding order form
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); search(); } }}
        />
        <button type="button" style={btnStyle} onClick={search} disabled={busy}>🔍 Search</button>
        <button type="button" style={btnStyle} onClick={useMyLocation} disabled={busy}>🎯 My location</button>
      </div>

      <div ref={divRef} style={{ height, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border2)' }} />

      <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 6 }}>
        {notice
          ? notice
          : value
            ? `📍 Pin set (${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}) — drag it to fine-tune.`
            : 'Click the map to drop a pin on the delivery location.'}
      </div>
    </div>
  );
}
