'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PublicTracker } from '@/components/PublicTracker';
import { ThemeToggle, LanguageToggle } from '@/components/ui/Toggles';

export default function TrackPage() {
  const [initialId, setInitialId] = useState<string | null>(null);

  // Read ?id=… after the page loads (keeps the page statically buildable)
  useEffect(() => {
    setInitialId(new URLSearchParams(window.location.search).get('id') ?? '');
  }, []);

  return (
    <div className="home-page" style={{ minHeight: '100vh' }}>
      <div style={{
        position: 'fixed', top: 12, left: 12, right: 12, zIndex: 50, display: 'flex', justifyContent: 'space-between',
        alignItems: 'center', gap: 12, padding: '10px 18px', borderRadius: 20,
        background: 'var(--glass-strong)', border: '1px solid var(--border2)',
        WebkitBackdropFilter: 'var(--filter-1)', backdropFilter: 'var(--filter-1)', boxShadow: 'var(--shadow-2), var(--edge)',
      }}>
        <Link href="/" style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>
          ← DOM <span style={{ color: 'var(--accent)' }}>EXPRESS</span>
        </Link>
        <div style={{ display: 'flex', gap: 10 }}><ThemeToggle /><LanguageToggle /></div>
      </div>

      {initialId !== null && <PublicTracker initialId={initialId} syncUrl />}
    </div>
  );
}
