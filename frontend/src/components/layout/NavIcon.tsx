'use client';
import React from 'react';

const P: Record<string, React.ReactNode> = {
  dashboard: <><rect x="3" y="3" width="7" height="9" rx="2" /><rect x="14" y="3" width="7" height="5" rx="2" /><rect x="14" y="12" width="7" height="9" rx="2" /><rect x="3" y="16" width="7" height="5" rx="2" /></>,
  orders: <><path d="M21 8.5 12 3 3 8.5v7L12 21l9-5.5v-7Z" /><path d="M3 8.5 12 14l9-5.5" /><path d="M12 14v7" /></>,
  drivers: <><path d="M3 6h11v9H3z" /><path d="M14 9h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>,
  employees: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" /><path d="M3 13h18" /></>,
  customers: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" /><circle cx="17" cy="9" r="2.4" /><path d="M17.5 14.6c2.2.3 3.5 1.9 3.5 4.4" /></>,
  assign: <><path d="M12 21s7-5.6 7-11a7 7 0 0 0-14 0c0 5.4 7 11 7 11Z" /><circle cx="12" cy="10" r="2.6" /></>,
  branches: <><rect x="4" y="3" width="10" height="18" rx="1.5" /><path d="M14 9h4a2 2 0 0 1 2 2v10h-6" /><path d="M8 7h2M8 11h2M8 15h2" /></>,
  inventory: <><rect x="3" y="4" width="18" height="5" rx="1.5" /><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9" /><path d="M10 13h4" /></>,
  tracking: <><path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4Z" /><path d="M9 4v13M15 6.5v13" /></>,
  livemap: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" /><path d="M12 12 18 6" /><circle cx="12" cy="12" r="1" fill="currentColor" /></>,
  reports: <><path d="M3 21h18" /><rect x="5" y="11" width="3.5" height="7" rx="1" /><rect x="10.25" y="6" width="3.5" height="12" rx="1" /><rect x="15.5" y="13" width="3.5" height="5" rx="1" /></>,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7" /></>,
  create: <><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><path d="M12 8v8M8 12h8" /></>,
  'my-orders': <><rect x="5" y="4" width="14" height="17" rx="2.5" /><path d="M9 4.5h6" /><path d="M9 10h6M9 14h6M9 18h3" /></>,
  track: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>,
  notifications: <><path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z" /><path d="M10 21a2.2 2.2 0 0 0 4 0" /></>,
  'my-deliveries': <><path d="M3 6h11v9H3z" /><path d="M14 9h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>,
  history: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  incoming: <><path d="M5 13 7 5h10l2 8v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6Z" /><path d="M3 13h5l1.5 2.5h5L16 13h5" /></>,
  pickup: <><path d="M3 12V4h8l10 10-8 8L3 12Z" /><circle cx="7.5" cy="8.5" r="1.3" /></>,
  // ui
  logout: <><path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></>,
  sidebar: <><rect x="3" y="4" width="18" height="16" rx="3.5" /><path d="M9.5 4v16" /></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
};

// a few ids share a drawing
const ALIAS: Record<string, string> = { 'create-order': 'create', lookup: 'track' };

export function NavIcon({ id, fallback, size = 20 }: { id: string; fallback?: string; size?: number }) {
  const key  = ALIAS[id] ?? id;
  const path = P[key];
  if (!path) return <span aria-hidden style={{ fontSize: size - 2, lineHeight: 1 }}>{fallback}</span>;
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false"
    >
      {path}
    </svg>
  );
}
