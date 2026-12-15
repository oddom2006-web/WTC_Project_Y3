'use client';
// src/app/pricing/page.tsx — public page (no login): how delivery prices are calculated
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import { ThemeToggle, LanguageToggle } from '@/components/ui/Toggles';
import { PRICING, priceBreakdown } from '@/lib/utils';
import { PRICING_TEXT } from './content';
import styles from './pricing.module.css';

type Service = 'direct' | 'consolidated';

const money = (n: number) => `$${n.toFixed(2)}`;
const EXAMPLE_WEIGHTS   = [1, 5, 10, 20];
const EXAMPLE_DISTANCES = [10, 50, 100, 300];

export default function PricingPage() {
  const { lang } = useLanguage();
  const tx = PRICING_TEXT[lang];

  const [weight,   setWeight]   = useState('5');
  const [distance, setDistance] = useState(100);
  const [service,  setService]  = useState<Service>('direct');

  const w = Math.max(0, parseFloat(weight) || 0);

  const { direct, cons } = useMemo(() => ({
    direct: priceBreakdown(w, distance, 'direct'),
    cons:   priceBreakdown(w, distance, 'consolidated'),
  }), [w, distance]);

  const sel    = service === 'direct' ? direct : cons;
  const rates  = PRICING[service];
  const saving = direct.total - cons.total;

  const cards = [
    { key: 'direct' as const,       name: tx.directName, tag: tx.directTag, desc: tx.directDesc, pts: tx.directPoints, icon: '🚚' },
    { key: 'consolidated' as const, name: tx.consName,   tag: tx.consTag,   desc: tx.consDesc,   pts: tx.consPoints,   icon: '🏢' },
  ];

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>

        {/* Top bar */}
        <div className={styles.topBar}>
          <Link href="/" className={styles.backBtn}>← {tx.back}</Link>
          <div className={styles.topBarRight}><ThemeToggle /><LanguageToggle /></div>
        </div>

        {/* Hero */}
        <header className={styles.hero}>
          <h1>{tx.title}</h1>
          <p>{tx.subtitle}</p>
        </header>

        {/* Formula */}
        <section className={styles.card}>
          <h2>{tx.formulaTitle}</h2>
          <div className={styles.formula}>{tx.formula}</div>
          <div className={styles.parts}>
            <div><strong>① {tx.partBaseTitle}</strong><span>{tx.partBaseDesc}</span></div>
            <div><strong>② {tx.partWeightTitle}</strong><span>{tx.partWeightDesc}</span></div>
            <div><strong>③ {tx.partDistTitle}</strong><span>{tx.partDistDesc}</span></div>
          </div>
          <p className={styles.muted}>{tx.formulaNote}</p>
        </section>

        {/* Two services: click a card to select it (the calculator below follows) */}
        <h2 className={styles.sectionTitle}>{tx.servicesTitle}</h2>
        <div className={styles.twoCol}>
          {cards.map(s => (
            <section
              key={s.key}
              role="button"
              tabIndex={0}
              aria-pressed={service === s.key}
              onClick={() => setService(s.key)}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setService(s.key); }
              }}
              className={`${styles.card} ${styles.cardSelectable} ${service === s.key ? styles.cardActive : ''}`}
            >
              <div className={styles.svcHead}>
                <span className={styles.svcIcon}>{s.icon}</span>
                <div>
                  <h3>{s.name}</h3>
                  <span className={styles.tag}>{s.tag}</span>
                </div>
                {service === s.key}
              </div>
              <p className={styles.muted}>{s.desc}</p>
              <ul className={styles.points}>{s.pts.map(p => <li key={p}>✓ {p}</li>)}</ul>
              <div className={styles.rates}>
                <div><span>{tx.rateBase}</span><b>{money(PRICING[s.key].baseFee)}</b></div>
                <div><span>{tx.ratePerKg}</span><b>{money(PRICING[s.key].perKg)}</b></div>
                <div><span>{tx.ratePerKm}</span><b>{money(PRICING[s.key].perKm)}</b></div>
                <div><span>{tx.rateMin}</span><b>{money(PRICING[s.key].minPrice)}</b></div>
              </div>
            </section>
          ))}
        </div>

        {/* Why direct costs more */}
        <section className={`${styles.card} ${styles.why}`}>
          <h2>💡 {tx.whyTitle}</h2>
          <p>{tx.whyText}</p>
        </section>

        {/* Calculator */}
        <section className={styles.card}>
          <h2>🧮 {tx.calcTitle}</h2>
          <p className={styles.muted}>{tx.calcDesc}</p>

          <div className={styles.calc}>
            <div className={styles.calcInputs}>
              <div className={styles.field}>
                <span>{tx.serviceLabel}</span>
                <div className={styles.seg}>
                  <button type="button" className={service === 'direct' ? styles.segOn : ''} onClick={() => setService('direct')}>{tx.directName.split(/ [(（]/)[0]}</button>
                  <button type="button" className={service === 'consolidated' ? styles.segOn : ''} onClick={() => setService('consolidated')}>{tx.consName.split(/ [(（]/)[0]}</button>
                </div>
              </div>

              <label className={styles.field}>
                <span>{tx.weightLabel}</span>
                <input type="number" min="0" step="0.1" value={weight} onChange={e => setWeight(e.target.value)} />
              </label>

              <label className={styles.field}>
                <span>{tx.distanceLabel}: <b>{distance} km</b></span>
                <input type="range" min="1" max="500" value={distance} onChange={e => setDistance(Number(e.target.value))} />
              </label>
            </div>

            <div className={styles.calcResult}>
              <div className={styles.resultTitle}>{tx.resultTitle}</div>
              <div className={styles.row}><span>{tx.rowBase}</span><b>{money(sel.base)}</b></div>
              <div className={styles.row}><span>{tx.rowWeight} ({w} kg × {money(rates.perKg)})</span><b>{money(sel.weightFee)}</b></div>
              <div className={styles.row}><span>{tx.rowDistance} ({distance} km × {money(rates.perKm)})</span><b>{money(sel.distanceFee)}</b></div>
              {sel.minApplied && <div className={styles.rowNote}>{tx.rowMin}: {money(rates.minPrice)}</div>}
              <div className={`${styles.row} ${styles.total}`}><span>{tx.rowTotal}</span><b>{money(sel.total)}</b></div>
              {service === 'direct' && saving > 0 && (
                <div className={styles.save}>💰 {tx.saveText.replace('{amount}', money(saving))}</div>
              )}
            </div>
          </div>
        </section>

        {/* Example table */}
        <section className={styles.card}>
          <h2>📊 {tx.tableTitle}</h2>
          <p className={styles.muted}>{tx.tableDesc}</p>
          {(['direct', 'consolidated'] as Service[]).map(svc => (
            <div key={svc} className={styles.tableBlock}>
              <h3>{svc === 'direct' ? tx.directName : tx.consName}</h3>
              <div className={styles.tableScroll}>
                <table>
                  <thead>
                    <tr>
                      <th>{tx.colWeight}</th>
                      {EXAMPLE_DISTANCES.map(d => <th key={d}>{d} km</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {EXAMPLE_WEIGHTS.map(kg => (
                      <tr key={kg}>
                        <th>{kg} kg</th>
                        {EXAMPLE_DISTANCES.map(d => <td key={d}>{money(priceBreakdown(kg, d, svc).total)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </section>

        {/* Notes */}
        <section className={styles.card}>
          <h2>ℹ️ {tx.notesTitle}</h2>
          <ul className={styles.notes}>{tx.notes.map(n => <li key={n}>{n}</li>)}</ul>
        </section>

        {/* CTA */}
        <section className={styles.cta}>
          <h2>{tx.ctaTitle}</h2>
          <div className={styles.ctaBtns}>
            <Link href="/auth" className={styles.btnPrimary}>🚀 {tx.ctaBook}</Link>
            <Link href="/#track" className={styles.btnGhost}>🔍 {tx.ctaTrack}</Link>
          </div>
        </section>
      </div>
    </main>
  );
}