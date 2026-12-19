'use client';
import { useEffect, useRef, useState } from 'react';
import { getRoute, type RouteInfo } from '@/lib/firestore';
import { distanceKm, type LatLng } from '@/lib/mapHelpers';

const MOVE_KM     = 0.15;
const REFRESH_MS  = 60_000;
const RETRY_MS    = 30_000;

export function useRoute(from: LatLng | null, to: LatLng | null) {
  const [route,  setRoute]  = useState<RouteInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick,   setTick]   = useState(0);          // 30 s heartbeat: re-checks staleness, counts the ETA down
  const [now,    setNow]    = useState(Date.now());

  const lastFrom = useRef<LatLng | null>(null);
  const lastAt   = useRef(0);
  const busy     = useRef(false);
  const failedRef = useRef(false);
  const toKey = to ? `${to.lat},${to.lng}` : '';

  // New destination → forget the old route
  useEffect(() => {
    lastFrom.current = null; lastAt.current = 0; failedRef.current = false;
    setRoute(null); setFailed(false);
  }, [toKey]);

  useEffect(() => {
    const id = setInterval(() => { setTick(t => t + 1); setNow(Date.now()); }, 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!from || !to || busy.current) return;
    const moved  = lastFrom.current ? distanceKm(lastFrom.current, from) : Infinity;
    const age    = Date.now() - lastAt.current;
    const maxAge = failedRef.current ? RETRY_MS : REFRESH_MS;
    if (moved < MOVE_KM && age < maxAge) return;

    busy.current = true;
    const start = from;
    getRoute(from, to)
      .then(r  => { setRoute(r); setFailed(false); failedRef.current = false; })
      .catch(() => { setFailed(true); failedRef.current = true; })
      .finally(() => { lastFrom.current = start; lastAt.current = Date.now(); busy.current = false; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from?.lat, from?.lng, toKey, tick]);

  const arrivalAt  = route ? route.fetchedAt + route.etaS * 1000 : null;
  const remainingS = arrivalAt ? Math.max(0, Math.round((arrivalAt - now) / 1000)) : null;

  return { route, failed, arrivalAt, remainingS };
}
