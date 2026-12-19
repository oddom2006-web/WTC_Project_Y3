'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useLanguage } from '@/context/LanguageContext';
import { StatusBadge } from '@/components/ui';
import { PublicLiveMap } from '@/components/PublicLiveMap';
import type { OrderStatus } from '@/types';

interface Tracking {
  trackingId:     string;
  status:         OrderStatus;
  serviceType:    'direct' | 'consolidated' | null;
  branch:         string | null;
  receiverBranch: string | null;
  createdAt:      string | null;
  updatedAt:      string | null;
  history:        { status: OrderStatus; time: string | null }[];
  liveAvailable:  boolean;
}

const FINAL = ['delivered', 'failed', 'rejected'];
const STEPS: OrderStatus[] = ['pending', 'approved', 'assigned', 'pickedup', 'transit', 'outfordelivery', 'delivered'];
const STEP_INDEX: Record<string, number> = {
  pending: 0, approved: 1, assigned: 2, pickedup: 3, transit: 4, arrived: 4, outfordelivery: 5, delivered: 6,
};

const TEXT = {
  en: {
    eyebrow: 'Track a parcel',
    title: 'Where is your parcel?',
    subtitle: 'Enter the tracking ID from your receipt or message. No account needed.',
    placeholder: 'e.g. TRK-7K3M9QX2ZP',
    track: 'Track', searching: 'Searching…',
    notFound: "We couldn't find that tracking ID. Please check it and try again.",
    tooMany: 'Too many searches. Please wait a minute and try again.',
    error: 'Something went wrong. Please try again.',
    steps: {
      pending: 'Order placed', approved: 'Approved', assigned: 'Driver assigned', pickedup: 'Picked up',
      transit: 'In transit', outfordelivery: 'Out for delivery', delivered: 'Delivered',
    } as Record<string, string>,
    failed: 'This delivery could not be completed. Please contact the sender or our branch.',
    rejected: 'This order was cancelled.',
    service: { direct: 'Direct delivery', consolidated: 'Branch drop-off' },
    route: 'Route', lastUpdate: 'Last update', history: 'Journey',
    liveTitle: 'Live location',
    liveSoon: 'Live tracking starts when the driver picks up the parcel.',
    waiting: "Waiting for the driver's location…", onTheWay: 'The driver is on the way',
    away: 'About {km} km away · arriving in about {min} min', updated: 'Location updated',
    share: 'Copy tracking link', copied: 'Link copied!',
  },
  km: {
    eyebrow: 'តាមដានកញ្ចប់ឥវ៉ាន់',
    title: 'កញ្ចប់ឥវ៉ាន់របស់អ្នកនៅឯណា?',
    subtitle: 'បញ្ចូលលេខកូដតាមដានពីបង្កាន់ដៃ ឬសារ។ មិនចាំបាច់មានគណនីទេ។',
    placeholder: 'ឧ. TRK-7K3M9QX2ZP',
    track: 'តាមដាន', searching: 'កំពុងស្វែងរក…',
    notFound: 'រកមិនឃើញលេខកូដតាមដាននេះទេ។ សូមពិនិត្យ ហើយសាកល្បងម្តងទៀត។',
    tooMany: 'ស្វែងរកច្រើនពេក។ សូមរង់ចាំមួយនាទី ហើយសាកល្បងម្តងទៀត។',
    error: 'មានបញ្ហាកើតឡើង។ សូមសាកល្បងម្តងទៀត។',
    steps: {
      pending: 'បានបញ្ជាទិញ', approved: 'បានអនុម័ត', assigned: 'បានចាត់អ្នកដឹក', pickedup: 'បានទទួលឥវ៉ាន់',
      transit: 'កំពុងដឹកជញ្ជូន', outfordelivery: 'កំពុងដឹកទៅដល់', delivered: 'ដឹកដល់ហើយ',
    } as Record<string, string>,
    failed: 'ការដឹកជញ្ជូននេះមិនបានសម្រេចទេ។ សូមទំនាក់ទំនងអ្នកផ្ញើ ឬសាខារបស់យើង។',
    rejected: 'ការបញ្ជាទិញនេះត្រូវបានបោះបង់។',
    service: { direct: 'ដឹកដល់ទីតាំង', consolidated: 'ដាក់នៅសាខា' },
    route: 'ផ្លូវ', lastUpdate: 'ធ្វើបច្ចុប្បន្នភាពចុងក្រោយ', history: 'ដំណើរកញ្ចប់ឥវ៉ាន់',
    liveTitle: 'ទីតាំងបច្ចុប្បន្ន',
    liveSoon: 'ការតាមដានផ្ទាល់នឹងចាប់ផ្តើម នៅពេលអ្នកដឹកទទួលកញ្ចប់ឥវ៉ាន់។',
    waiting: 'កំពុងរង់ចាំទីតាំងអ្នកដឹក…', onTheWay: 'អ្នកដឹកកំពុងធ្វើដំណើរមកដល់',
    away: 'នៅចម្ងាយប្រហែល {km} គ.ម · នឹងមកដល់ក្នុងរយៈពេលប្រហែល {min} នាទី', updated: 'ទីតាំងថ្មីបំផុតនៅម៉ោង',
    share: 'ចម្លងតំណតាមដាន', copied: 'បានចម្លងតំណ!',
  },
};

function fmtDate(iso: string | null, lang: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString(lang === 'km' ? 'km-KH' : undefined, { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return new Date(iso).toLocaleString();
  }
}

export function PublicTracker({ initialId = '', asSection = false, syncUrl = false }: {
  initialId?: string; asSection?: boolean; syncUrl?: boolean;
}) {
  const { lang } = useLanguage();
  const L = TEXT[lang === 'km' ? 'km' : 'en'];

  const [input,    setInput]    = useState(initialId);
  const [tracking, setTracking] = useState<Tracking | null>(null);
  const [state,    setState]    = useState<'idle' | 'loading' | 'notfound' | 'toomany' | 'error'>('idle');
  const [copied,   setCopied]   = useState(false);
  const activeId = useRef('');

  const search = useCallback(async (raw: string, silent = false) => {
    const id = raw.trim().toUpperCase().replace(/\s+/g, '');
    if (id.length < 6) { setTracking(null); setState('notfound'); return; }
    if (!silent) setState('loading');
    try {
      const { tracking: t } = await api<{ tracking: Tracking }>(`/track/${encodeURIComponent(id)}`);
      activeId.current = id;
      setTracking(t);
      setState('idle');
      if (syncUrl && !silent) window.history.replaceState(null, '', `/track?id=${encodeURIComponent(id)}`);
    } catch (e) {
      if (silent) return;                      // a failed background refresh keeps what is on screen
      setTracking(null);
      const code = e instanceof ApiError ? e.status : 0;
      setState(code === 404 ? 'notfound' : code === 429 ? 'toomany' : 'error');
    }
  }, [syncUrl]);

  // A link like /track?id=TRK-… searches straight away
  useEffect(() => {
    if (initialId) { setInput(initialId); search(initialId); }
  }, [initialId, search]);

  // Keep the status fresh while the parcel is still travelling
  useEffect(() => {
    if (!tracking || FINAL.includes(tracking.status)) return;
    const id = setInterval(() => { if (!document.hidden) search(activeId.current, true); }, 30000);
    return () => clearInterval(id);
  }, [tracking?.trackingId, tracking?.status, search]);   // eslint-disable-line react-hooks/exhaustive-deps

  async function copyLink() {
    if (!tracking) return;
    const url = `${window.location.origin}/track?id=${encodeURIComponent(tracking.trackingId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(L.share, url);
    }
  }

  const failed    = tracking?.status === 'failed';
  const rejected  = tracking?.status === 'rejected';
  const stepIndex = tracking ? (STEP_INDEX[tracking.status] ?? -1) : -1;
  const showLive  = !!tracking && tracking.liveAvailable;
  const message   = state === 'notfound' ? L.notFound : state === 'toomany' ? L.tooMany : state === 'error' ? L.error : '';

  const glass: React.CSSProperties = {
    background: 'var(--glass-strong)', border: '1px solid var(--border2)',
    WebkitBackdropFilter: 'var(--filter-1)', backdropFilter: 'var(--filter-1)',
    boxShadow: 'var(--shadow-1), var(--edge)', borderRadius: 24,
  };

  const content = (
    <>
      <div style={{ textAlign: 'center', marginBottom: 28 }}>
        <span className="section-label">{L.eyebrow}</span>
        <h2 className="section-title">{L.title}</h2>
        <p className="section-text text-center">{L.subtitle}</p>
      </div>

      <form
        onSubmit={e => { e.preventDefault(); search(input); }}
        style={{ ...glass, display: 'flex', gap: 10, flexWrap: 'wrap', padding: 14, borderRadius: 22 }}
      >
        <input
          className="form-control"
          style={{ flex: '1 1 240px', fontFamily: 'var(--font-mono)', letterSpacing: 1, textTransform: 'uppercase' }}
          value={input} onChange={e => setInput(e.target.value)}
          placeholder={L.placeholder} aria-label={L.eyebrow}
          autoCapitalize="characters" autoComplete="off" spellCheck={false}
        />
        <button className="btn btn-primary btn-lg" disabled={state === 'loading' || !input.trim()}>
          {state === 'loading' ? L.searching : L.track}
        </button>
      </form>

      {message && (
        <div role="alert" style={{ marginTop: 16, padding: '14px 18px', borderRadius: 16, background: 'var(--red-dim)', border: '1px solid rgba(248,113,113,.3)', color: 'var(--red)', fontSize: 14, textAlign: 'center' }}>
          {message}
        </div>
      )}

      {tracking && (
        <div style={{ ...glass, marginTop: 20, padding: '24px 22px' }}>
          {/* header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 15, letterSpacing: 1, color: 'var(--accent)', fontWeight: 700 }}>{tracking.trackingId}</div>
              {tracking.serviceType && <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 2 }}>{L.service[tracking.serviceType]}</div>}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <StatusBadge status={tracking.status} />
              <button type="button" onClick={copyLink} className="btn btn-outline" style={{ padding: '7px 14px', fontSize: 13 }}>
                {copied ? '✓ ' + L.copied : '🔗 ' + L.share}
              </button>
            </div>
          </div>

          {/* progress */}
          {failed || rejected ? (
            <div style={{ padding: '14px 16px', borderRadius: 14, background: 'var(--red-dim)', border: '1px solid rgba(248,113,113,.3)', color: 'var(--red)', fontSize: 14, marginBottom: 18 }}>
              {failed ? L.failed : L.rejected}
            </div>
          ) : (
            <div style={{ overflowX: 'auto', paddingBottom: 6, marginBottom: 18 }}>
              <div style={{ display: 'flex', minWidth: 560 }}>
                {STEPS.map((s, i) => {
                  const done = i <= stepIndex;
                  return (
                    <div key={s} style={{ flex: 1, textAlign: 'center', position: 'relative' }}>
                      {i > 0 && <div style={{ position: 'absolute', top: 11, right: '50%', width: '100%', height: 2, background: i <= stepIndex ? 'var(--accent-fill)' : 'var(--border2)' }} />}
                      <div style={{
                        position: 'relative', width: 24, height: 24, margin: '0 auto', borderRadius: '50%', zIndex: 1,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800,
                        background: done ? 'var(--accent-fill)' : 'var(--bg3)', color: done ? '#1a1200' : 'var(--text3)',
                        border: done ? 'none' : '2px solid var(--border2)',
                        boxShadow: i === stepIndex ? '0 0 0 5px var(--accent-dim)' : 'none',
                      }}>{done ? '✓' : ''}</div>
                      <div style={{ fontSize: 12, marginTop: 8, padding: '0 4px', color: done ? 'var(--text)' : 'var(--text3)', fontWeight: i === stepIndex ? 700 : 500 }}>
                        {L.steps[s]}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* route between branches (drop-off orders) */}
          {tracking.serviceType === 'consolidated' && tracking.branch && tracking.receiverBranch && (
            <div style={{ fontSize: 14, color: 'var(--text2)', marginBottom: 18 }}>
              <strong style={{ color: 'var(--text)' }}>{L.route}:</strong> 🏢 {tracking.branch} → 🏢 {tracking.receiverBranch}
            </div>
          )}

          {/* live map */}
          {showLive ? (
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', marginBottom: 10 }}>📍 {L.liveTitle}</div>
              <PublicLiveMap
                trackingId={tracking.trackingId}
                labels={{ waiting: L.waiting, onTheWay: L.onTheWay, away: L.away, updated: L.updated }}
              />
            </div>
          ) : (
            !failed && !rejected && stepIndex >= 0 && stepIndex < 3 && (
              <div style={{ fontSize: 13, color: 'var(--text3)', marginBottom: 18 }}>📍 {L.liveSoon}</div>
            )
          )}

          {/* journey */}
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', margin: '6px 0 14px' }}>{L.history}</div>
          <div>
            {[...tracking.history].reverse().map((h, i, arr) => (
              <div key={i} className="tl-item">
                {i < arr.length - 1 && <div className="tl-line" />}
                <div className="tl-dot done">✓</div>
                <div className="tl-content">
                  <div className="tl-status"><StatusBadge status={h.status} /></div>
                  <div className="tl-time">{fmtDate(h.time, lang)}</div>
                </div>
              </div>
            ))}
          </div>

          {tracking.updatedAt && (
            <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 14 }}>{L.lastUpdate}: {fmtDate(tracking.updatedAt, lang)}</div>
          )}
        </div>
      )}
    </>
  );

  if (asSection) {
    return (
      <section className="section" id="track">
        <div className="container" style={{ maxWidth: 860 }}>{content}</div>
      </section>
    );
  }
  return <div className="container" style={{ maxWidth: 860, padding: '110px 24px 60px' }}>{content}</div>;
}
