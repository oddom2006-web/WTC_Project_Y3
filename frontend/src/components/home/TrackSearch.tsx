'use client';
// Public "track by ID" section for the homepage. No login needed.
import React, { useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { getPublicTracking, type PublicTracking } from '@/lib/firestore';
import { StatusBadge } from '@/components/ui';
import { fmtDateTime } from '@/lib/utils';
import { STATUS_LABELS, SERVICE_TYPE_LABELS, type OrderStatus, type ServiceType } from '@/types';
import styles from './TrackSearch.module.css';

const FLOW: OrderStatus[] = ['pending', 'approved', 'assigned', 'pickedup', 'transit', 'arrived', 'outfordelivery', 'delivered'];

type Result = PublicTracking | 'notfound' | 'error' | null;

export default function TrackSearch() {
  const { t } = useLanguage();
  const [query,    setQuery]    = useState('');
  const [searched, setSearched] = useState('');
  const [result,   setResult]   = useState<Result>(null);
  const [loading,  setLoading]  = useState(false);

  async function doTrack(e?: React.FormEvent) {
    e?.preventDefault();
    const id = query.trim().toUpperCase();
    if (!id || loading) return;

    setLoading(true);
    setSearched(id);
    setResult(null);

    // The timer starts now and we ALWAYS wait for it, even when the request fails fast
    const minWait = new Promise<void>(r => setTimeout(r, 1000));

    let next: Result;
    try {
      const found = await getPublicTracking(id);
      next = found ?? 'notfound';
    } catch (err) {
      console.error('Track error:', err);   // F12 → Console shows the real reason
      next = 'error';
    }

    await minWait;          // keep the spinner visible for at least 1.2s
    setResult(next);
    setLoading(false);      // button goes back to "🔍 Track"
  }                         // ← this closing brace was missing

  const data      = result && result !== 'notfound' && result !== 'error' ? result : null;
  const stepIndex = data ? FLOW.indexOf(data.status) : -1;
  const problem   = data && (data.status === 'failed' || data.status === 'rejected');

  return (
    <section className="section" id="track">
      <div className="container">

        <div className={`text-center ${styles.head}`}>
          <div className="section-label">{t('homepage.track.label')}</div>
          <h2 className="section-title">{t('homepage.track.title')}</h2>
          <p className="section-text">{t('homepage.track.desc')}</p>
        </div>

        <div className={styles.card}>
          <form className={styles.row} onSubmit={doTrack}>
            <input
              className={styles.input}
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t('homepage.track.placeholder')}
              aria-label={t('homepage.track.label')}
              autoComplete="off"
              spellCheck={false}
            />
            <button type="submit" className={styles.btn} disabled={loading || !query.trim()}>
              {loading ? (
                <>
                  <span className={styles.spinner} aria-hidden="true" />
                  {t('homepage.track.searching')}
                </>
              ) : (
                `🔍 ${t('homepage.track.btn')}`
              )}
            </button>
          </form>

          {result === 'notfound' && (
            <div className={styles.alert} key={`nf-${searched}`}>
              ❌ {t('homepage.track.notFound')} <strong>{searched}</strong>
              <div className={styles.alertHint}>{t('homepage.track.notFoundHint')}</div>
            </div>
          )}
          {result === 'error' && (
            <div className={styles.alert} key={`err-${searched}`}>
              ⚠️ {t('homepage.track.error')}
            </div>
          )}

          {data && (
            <div className={styles.result} key={data.trackingId}>
              <div className={styles.resultHead}>
                <span className={styles.trackId}>{data.trackingId}</span>
                <StatusBadge status={data.status} />
              </div>

              {problem ? (
                <div className={styles.alert}>⚠️ {t('homepage.track.problem')}</div>
              ) : (
                <ol className={styles.steps}>
                  {FLOW.map((s, i) => (
                    <li
                      key={s}
                      className={`${styles.step} ${i <= stepIndex ? styles.stepDone : ''} ${i === stepIndex ? styles.stepNow : ''}`}
                    >
                      <span className={styles.stepDot}>{i < stepIndex ? '✓' : i + 1}</span>
                      <span className={styles.stepLabel}>{STATUS_LABELS[s]}</span>
                    </li>
                  ))}
                </ol>
              )}

              <div className={styles.facts}>
                <div>
                  <div className={styles.factLabel}>{t('homepage.track.route')}</div>
                  <div>{data.branch}{data.receiverBranch ? ` → ${data.receiverBranch}` : ''}</div>
                </div>
                <div>
                  <div className={styles.factLabel}>{t('homepage.track.service')}</div>
                  <div>{data.serviceType ? SERVICE_TYPE_LABELS[data.serviceType as ServiceType] ?? data.serviceType : '—'}</div>
                </div>
                <div>
                  <div className={styles.factLabel}>{t('homepage.track.package')}</div>
                  <div>{data.packageType} · {data.weight} kg</div>
                </div>
                <div>
                  <div className={styles.factLabel}>{t('homepage.track.lastUpdate')}</div>
                  <div>{fmtDateTime(data.updatedAt)}</div>
                </div>
              </div>

              <div className={styles.historyLabel}>{t('homepage.track.history')}</div>
              <div>
                {data.history.map((h, i, arr) => (
                  <div key={i} className="tl-item">
                    {i < arr.length - 1 && <div className="tl-line" />}
                    <div className="tl-dot done">✓</div>
                    <div className="tl-content">
                      <div className="tl-status"><StatusBadge status={h.status} /></div>
                      <div className="tl-time">{fmtDateTime(h.time)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}