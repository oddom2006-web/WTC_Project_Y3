'use client';
import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { Card, Btn, Field } from '@/components/ui';
import { useBranches } from '@/hooks';
import * as fs from '@/lib/firestore';
import { calculatePrice } from '@/lib/utils';
import { LocationPicker } from '@/components/LocationPicker';
import { BranchPickerMap } from '@/components/BranchPickerMap';
import { OnlinePayDialog } from '@/components/PaymentPanel';
import type { LatLng } from '@/lib/mapHelpers';
import toast from 'react-hot-toast';
import type { Order, PaymentMethod, ServiceType } from '@/types';
import styles from '@/app/customer/customer.module.css';

export function CreateSection({ uid, username, onDone }: { uid: string; username: string; onDone: () => void }) {
  const { t } = useLanguage();
  const { branches } = useBranches();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    senderName: '', receiverName: '', phone: '', address: '',
    packageType: 'Document', weight: '0.5', branch: '', receiverBranch: '',
  });
  const [payment, setPayment]         = useState<PaymentMethod>('cod');
  const [serviceType, setServiceType] = useState<ServiceType>('direct');
  const [pickupPin, setPickupPin]     = useState<LatLng | null>(null);
  const [destPin,   setDestPin]       = useState<LatLng | null>(null);
  const [pickMode,  setPickMode]      = useState<'sender' | 'receiver'>('sender');
  const [quote,     setQuote]         = useState<fs.Quote | null>(null);
  const [quoting,   setQuoting]       = useState(false);
  const [payCfg,    setPayCfg]        = useState<fs.PaymentConfig | null>(null);   // which online methods the server offers
  const [payNow,    setPayNow]        = useState<{ order: Order; provider: 'bakong' | 'aba' } | null>(null);
  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));

  useEffect(() => { set('senderName', username); }, [username]);
  useEffect(() => { fs.getPaymentConfig().then(setPayCfg).catch(() => setPayCfg({ bakong: false, aba: false, currency: 'USD' })); }, []);

  const weightNum  = parseFloat(form.weight) || 0;
  const fromBranch = branches.find(b => b.name === form.branch);
  const toBranch   = branches.find(b => b.name === form.receiverBranch);
  const direct     = serviceType === 'direct';
  const ready      = direct ? !!(pickupPin && destPin) : !!(form.branch && form.receiverBranch);

  // Straight-line estimate — shown only until the server's road-distance quote arrives (or if it can't)
  const local = useMemo(
    () => direct
      ? calculatePrice(weightNum, pickupPin ?? undefined, destPin ?? undefined, 'direct')
      : calculatePrice(weightNum, fromBranch, toBranch, 'consolidated'),
    [direct, weightNum, pickupPin, destPin, fromBranch, toBranch]
  );

  // A quote for one method must never show under the other
  useEffect(() => { setQuote(null); }, [serviceType]);

  // Live server quote (debounced)
  useEffect(() => {
    if (!ready || weightNum <= 0) { setQuote(null); setQuoting(false); return; }
    let cancelled = false;
    setQuoting(true);
    const id = setTimeout(async () => {
      try {
        const q = await fs.getQuote(
          direct
            ? { serviceType: 'direct', weight: weightNum,
                fromLat: pickupPin!.lat, fromLng: pickupPin!.lng, toLat: destPin!.lat, toLng: destPin!.lng }
            : { serviceType: 'consolidated', weight: weightNum, branch: form.branch, receiverBranch: form.receiverBranch }
        );
        if (!cancelled) setQuote(q);
      } catch { if (!cancelled) setQuote(null); }
      finally  { if (!cancelled) setQuoting(false); }
    }, 500);
    return () => { cancelled = true; clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, direct, weightNum, pickupPin?.lat, pickupPin?.lng, destPin?.lat, destPin?.lng, form.branch, form.receiverBranch]);

  const price      = quote?.price ?? local.price;
  const distance   = quote?.distanceKm ?? local.distanceKm;
  const basisLabel = quote ? (quote.basis === 'road' ? 'by road' : quote.basis === 'estimated' ? 'estimated' : '') : 'straight-line estimate';
  const saving     = !direct && quote?.directPrice != null && quote.directPrice > price ? quote.directPrice - price : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (direct) {
      if (!pickupPin) { toast.error('Please drop the pick-up pin on the map');   return; }
      if (!destPin)   { toast.error('Please drop the delivery pin on the map'); return; }
    } else {
      if (!form.branch)         { toast.error('Please choose the drop-off branch');  return; }
      if (!form.receiverBranch) { toast.error('Please choose the receiver branch');  return; }
      if (form.branch === form.receiverBranch) { toast.error('Drop-off and receiver branch must be different'); return; }
    }

    setLoading(true);
    try {
      // The server generates the order id and decides the price — neither is sent from here.
      const order: Partial<Order> = {
        customerId: uid, customerName: username,
        senderName: form.senderName, receiverName: form.receiverName, phone: form.phone,
        address: form.address.trim() || undefined,
        packageType: form.packageType, weight: weightNum,
        serviceType, paymentMethod: payment,
        ...(direct
          ? { pickupLat: pickupPin!.lat, pickupLng: pickupPin!.lng, destLat: destPin!.lat, destLng: destPin!.lng }
          : { branch: form.branch, receiverBranch: form.receiverBranch }),
      };
      const created = await fs.createOrder(order);
      await fs.addNotification(uid, 'Order Created', `Your order ${created.orderId} is awaiting approval.`, 'pending');
      toast.success(`Order ${created.orderId} created! Tracking: ${created.trackingId}`);

      // Paying now by KHQR / ABA: show the QR straight away; the form closes when the pop-up does.
      if (payment === 'khqr' || payment === 'aba') {
        setPayNow({ order: created, provider: payment === 'khqr' ? 'bakong' : 'aba' });
      } else {
        onDone();
      }
    } catch (err: any) {
      toast.error('Failed: ' + err.message);
    } finally { setLoading(false); }
  }

  const SERVICE_OPTIONS: { id: ServiceType; icon: string; label: string; desc: string }[] = [
    { id: 'direct',       icon: '🚀', label: t('customer.service.direct'),       desc: 'A driver collects from your pin and delivers to the receiver\'s pin.' },
    { id: 'consolidated', icon: '🏢', label: t('customer.service.consolidated'), desc: 'Drop the parcel at a branch you choose — cheaper.' },
  ];

  // Cash is always there. KHQR / ABA appear only once the server has them switched on.
  const PAYMENT_OPTIONS: { id: PaymentMethod; icon: string; label: string; desc: string }[] = [
    { id: 'cod', icon: '💵', label: 'Cash',
      desc: direct ? 'Pay the driver when the parcel is delivered' : 'Pay at the branch counter when you drop it off' },
    ...(payCfg?.bakong ? [{ id: 'khqr' as PaymentMethod, icon: '📱', label: 'KHQR', desc: 'Scan with ABA, ACLEDA, Wing or any Bakong app' }] : []),
    ...(payCfg?.aba    ? [{ id: 'aba'  as PaymentMethod, icon: '🏦', label: 'ABA Pay', desc: 'Pay with ABA Mobile' }] : []),
  ];

  const modeBtn = (active: boolean): React.CSSProperties => ({
    padding: '8px 14px', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600,
    border: active ? '2px solid var(--accent)' : '1px solid var(--border2)',
    background: active ? 'var(--accent-dim)' : 'var(--bg3)', color: 'var(--text)',
  });

  return (
    <div className={styles.formCard}>
      <Card title={`📦 ${t('customer.card.newDeliveryOrder')}`}>
        <form onSubmit={handleSubmit} className={styles.formGrid}>

          {/* 1 · Delivery method — decide this first, it changes the form and the price */}
          <div className={styles.colSpan2}>
            <label className={styles.fieldLabel} style={{ display: 'block', marginBottom: 8 }}>{t('customer.service.title')}</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
              {SERVICE_OPTIONS.map(opt => (
                <button
                  type="button" key={opt.id} onClick={() => setServiceType(opt.id)}
                  style={{
                    textAlign: 'left', cursor: 'pointer', borderRadius: 10, padding: '14px 16px',
                    border: serviceType === opt.id ? '2px solid var(--accent)' : '1px solid var(--border2)',
                    background: serviceType === opt.id ? 'var(--accent-dim)' : 'var(--bg3)',
                    transition: 'all .15s',
                  }}
                >
                  <div style={{ fontSize: 22, marginBottom: 4 }}>{opt.icon}</div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>{opt.label}</div>
                  <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 3 }}>{opt.desc}</div>
                </button>
              ))}
            </div>
            {!direct && (
              <p className={styles.hint} style={{ marginTop: 8 }}>
                📌 {t('customer.service.consolidatedNote')} The receiver collects the parcel at the receiver branch you choose.
              </p>
            )}
          </div>

          {/* 2 · People */}
          <Field label={t('customer.field.senderName')}><input className={styles.input} value={form.senderName} onChange={e => set('senderName', e.target.value)} required /></Field>
          <Field label={t('admin.field.receiverName')}><input className={styles.input} placeholder="Recipient's name" value={form.receiverName} onChange={e => set('receiverName', e.target.value)} required /></Field>
          <Field label={t('customer.field.receiverPhone')}><input className={styles.input} placeholder="+855 xx xxx xxxx" value={form.phone} onChange={e => set('phone', e.target.value)} required /></Field>

          {/* 3 · Where — map pins for direct, branches for drop-off */}
          {direct ? (
            <>
              <div className={styles.colSpan2}>
                <label className={styles.fieldLabel} style={{ display: 'block', marginBottom: 8 }}>📦 Pick-up location — where should the driver collect the parcel?</label>
                <LocationPicker value={pickupPin} onChange={setPickupPin} height={260} />
              </div>
              <div className={styles.colSpan2}>
                <label className={styles.fieldLabel} style={{ display: 'block', marginBottom: 8 }}>📍 Delivery location — where should it be delivered?</label>
                <LocationPicker value={destPin} onChange={setDestPin} height={260} />
              </div>
              <div className={styles.colSpan2}>
                <Field label={t('customer.field.deliveryAddress')}>
                  <input className={styles.input} placeholder="Street, house number, landmark" value={form.address} onChange={e => set('address', e.target.value)} required />
                </Field>
              </div>
            </>
          ) : (
            <>
              <div className={styles.colSpan2}>
                <label className={styles.fieldLabel} style={{ display: 'block', marginBottom: 8 }}>🏢 Choose your branches — click a pin on the map, or use the lists below</label>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                  <button type="button" style={modeBtn(pickMode === 'sender')}   onClick={() => setPickMode('sender')}>📤 Pick the drop-off branch{form.branch ? ` — ${form.branch}` : ''}</button>
                  <button type="button" style={modeBtn(pickMode === 'receiver')} onClick={() => setPickMode('receiver')}>📥 Pick the receiver branch{form.receiverBranch ? ` — ${form.receiverBranch}` : ''}</button>
                </div>
                <BranchPickerMap
                  branches={branches} sender={form.branch} receiver={form.receiverBranch}
                  onPick={name => {
                    if (pickMode === 'sender') { set('branch', name); setPickMode('receiver'); }
                    else set('receiverBranch', name);
                  }}
                />
              </div>
              <Field label={t('customer.field.senderBranch')}>
                <select className={styles.input} value={form.branch} onChange={e => set('branch', e.target.value)}>
                  <option value="">{t('customer.field.selectBranch')}</option>
                  {branches.map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
                </select>
              </Field>
              <Field label={t('customer.field.receiverBranch')}>
                <select className={styles.input} value={form.receiverBranch} onChange={e => set('receiverBranch', e.target.value)}>
                  <option value="">{t('customer.field.selectBranch')}</option>
                  {branches.map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
                </select>
              </Field>
              <div className={styles.colSpan2}>
                <Field label="Receiver's address or note (optional)">
                  <input className={styles.input} placeholder="Optional — e.g. which area the receiver lives in" value={form.address} onChange={e => set('address', e.target.value)} />
                </Field>
              </div>
            </>
          )}

          {/* 4 · Parcel */}
          <Field label={t('admin.field.packageType')}>
            <select className={styles.input} value={form.packageType} onChange={e => set('packageType', e.target.value)}>
              {['Document', 'Electronics', 'Clothing', 'Food', 'Medicine', 'Other'].map(ty => <option key={ty}>{ty}</option>)}
            </select>
          </Field>
          <Field label={t('customer.field.weight')}><input className={styles.input} type="number" step="0.1" min="0.1" value={form.weight} onChange={e => set('weight', e.target.value)} required /></Field>

          {/* 5 · Live price */}
          <div className={styles.colSpan2}>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
              padding: '14px 18px', borderRadius: 10, background: 'var(--accent-dim)', border: '1px solid rgba(240,165,0,.3)',
            }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text2)' }}>
                  {t('customer.price.estimated')} — {direct ? t('customer.service.direct') : t('customer.service.consolidated')}
                  {quoting ? ' · updating…' : ''}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 2 }}>
                  {weightNum} kg
                  {distance != null ? ` · ${distance} km ${basisLabel}` : ''}
                  {!ready ? ` · ${direct ? 'drop both pins' : 'choose both branches'} to see the distance` : ''}
                </div>
                {saving != null && (
                  <div style={{ fontSize: 12, color: '#16a34a', marginTop: 4, fontWeight: 600 }}>
                    💚 Cheaper than direct delivery — you save about ${saving.toFixed(2)}
                  </div>
                )}
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--accent)' }}>${price.toFixed(2)}</div>
            </div>
          </div>

          {/* 6 · Payment */}
          <div className={styles.colSpan2}>
            <label className={styles.fieldLabel} style={{ display: 'block', marginBottom: 8 }}>{t('customer.payment.title')}</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {PAYMENT_OPTIONS.map(opt => (
                <button
                  type="button" key={opt.id} onClick={() => setPayment(opt.id)}
                  style={{
                    textAlign: 'left', cursor: 'pointer', borderRadius: 10, padding: '12px 14px',
                    border: payment === opt.id ? '2px solid var(--accent)' : '1px solid var(--border2)',
                    background: payment === opt.id ? 'var(--accent-dim)' : 'var(--bg3)',
                    transition: 'all .15s',
                  }}
                >
                  <div style={{ fontSize: 20, marginBottom: 4 }}>{opt.icon}</div>
                  <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text)' }}>{opt.label}</div>
                  <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>{opt.desc}</div>
                </button>
              ))}
            </div>

            <div style={{ marginTop: 12, padding: '12px 16px', borderRadius: 10, background: 'var(--bg3)', border: '1px solid var(--border2)', fontSize: 12, color: 'var(--text2)' }}>
              {payment === 'cod'
                ? <>You will pay <strong style={{ color: 'var(--accent)' }}>${price.toFixed(2)}</strong> in cash — {direct ? 'the driver confirms it in the app when you pay.' : 'the branch staff confirm it in the app when you pay.'}</>
                : <>A QR code for <strong style={{ color: 'var(--accent)' }}>${price.toFixed(2)}</strong> appears as soon as you place the order. Your order is marked paid automatically when the bank confirms.</>}
            </div>
          </div>

          <div className={styles.colSpan2}>
            <Btn loading={loading} style={{ width: '100%' }}>🚀 {t('customer.btn.submitOrder')} — ${price.toFixed(2)}</Btn>
          </div>
        </form>
      </Card>

      {payNow && (
        <OnlinePayDialog order={payNow.order} provider={payNow.provider} onClose={() => { setPayNow(null); onDone(); }} />
      )}
    </div>
  );
}
