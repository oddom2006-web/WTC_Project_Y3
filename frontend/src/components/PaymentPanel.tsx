'use client';
import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '@/context/AuthContext';
import { Modal, Btn } from '@/components/ui';
import * as fs from '@/lib/firestore';
import type { PaymentConfig, PaymentInfo } from '@/lib/firestore';
import toast from 'react-hot-toast';
import type { Order } from '@/types';

const ACTIVE = ['assigned', 'pickedup', 'transit', 'arrived', 'outfordelivery'];

// The API sends two extra fields that the shared types don't list yet
type PayInfo   = PaymentInfo & { qrImage?: string | null };            // ABA's own styled QR card
type PayConfig = PaymentConfig & { merchantName?: string | null };      // shown on the KHQR card

const money = (n: number, cur = 'USD') => (cur.toUpperCase() === 'KHR' ? `${Math.round(n).toLocaleString()} ៛` : `$${n.toFixed(2)}`);

const METHOD_LABEL: Record<PaymentInfo['method'], string> = {
  cash: 'cash', qr_manual: 'bank transfer', khqr: 'KHQR', aba: 'ABA Pay', override: 'admin correction',
};

// One settings request shared by every panel on the page
let cfgPromise: Promise<PayConfig> | null = null;
function loadConfig(): Promise<PayConfig> {
  if (!cfgPromise) {
    cfgPromise = fs.getPaymentConfig().catch(() => {
      cfgPromise = null;
      return { bakong: false, aba: false, currency: 'USD' };
    });
  }
  return cfgPromise;
}

/* ── A KHQR-style card (used for Bakong QR codes) ─────────────────────────────────
   Same layout as the cards banks show: red header, merchant + amount, dashed line,
   QR with the currency symbol in the middle. For a public launch, swap the "KHQR"
   text for the official KHQR logo that NBC / Bakong provide. */
function KhqrCard({ qr, amount, currency, merchant }: { qr: string; amount: number; currency: string; merchant: string }) {
  const khr    = currency.toUpperCase() === 'KHR';
  const symbol = khr ? '៛' : '$';
  const badge  = `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="30" fill="#111"/><text x="32" y="44" font-size="34" font-family="Arial,sans-serif" font-weight="700" text-anchor="middle" fill="#fff">${symbol}</text></svg>`
  )}`;
  return (
    <div style={{ width: 280, maxWidth: '100%', margin: '0 auto', background: '#fff', borderRadius: 16, overflow: 'hidden', boxShadow: '0 6px 24px rgba(0,0,0,.3)', color: '#111' }}>
      <div style={{ background: '#E1232E', color: '#fff', padding: '12px 0', fontWeight: 900, fontSize: 22, letterSpacing: 3 }}>KHQR</div>
      <div style={{ padding: '12px 20px 0', textAlign: 'left' }}>
        <div style={{ fontSize: 13, color: '#555' }}>{merchant}</div>
        <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.2 }}>
          {khr ? Math.round(amount).toLocaleString() : amount.toFixed(2)} <span style={{ fontSize: 13, fontWeight: 600, color: '#555' }}>{currency.toUpperCase()}</span>
        </div>
      </div>
      <div style={{ borderTop: '2px dashed #ccc', margin: '10px 18px 12px' }} />
      <div style={{ paddingBottom: 18 }}>
        <QRCodeSVG value={qr} size={216} level="H" imageSettings={{ src: badge, height: 46, width: 46, excavate: true }} />
      </div>
    </div>
  );
}

/** ABA payments show ABA's own styled card image; everything else gets the KHQR-style card above. */
function QrDisplay({ payment, merchant }: { payment: PayInfo; merchant: string }) {
  const img = payment.qrImage && /^data:image\/(png|jpeg|webp);base64,/.test(payment.qrImage) ? payment.qrImage : null;
  if (img) {
    return <img src={img} alt="ABA KHQR" style={{ width: 290, maxWidth: '100%', display: 'block', margin: '0 auto', borderRadius: 14, background: '#fff' }} />;
  }
  return <KhqrCard qr={payment.qrString as string} amount={payment.amount} currency={payment.currency} merchant={merchant} />;
}

/* ── The QR pop-up: shows the code, then waits for the bank to confirm ─────────── */
export function OnlinePayDialog({ order, provider, onClose }: {
  order: Order; provider: 'bakong' | 'aba'; onClose: (paid: boolean) => void;
}) {
  const [payment, setPayment] = useState<PayInfo | null>(null);
  const [merchant, setMerchant] = useState('DOM Express');
  const [error,   setError]   = useState('');
  const [left,    setLeft]    = useState<number | null>(null);   // seconds until the QR expires
  const [attempt, setAttempt] = useState(0);                     // bump to request a fresh QR

  // Create (or re-show) the QR
  useEffect(() => {
    let cancelled = false;
    setPayment(null); setError('');
    fs.startOnlinePayment(order.orderId, provider)
      .then(p => { if (!cancelled) setPayment(p as PayInfo); })
      .catch(e => { if (!cancelled) setError(e.message ?? 'Could not create the QR'); });
    return () => { cancelled = true; };
  }, [order.orderId, provider, attempt]);

  useEffect(() => { loadConfig().then(c => { if (c.merchantName) setMerchant(c.merchantName); }); }, []);

  // Ask the server every 4 s whether the bank has the money yet
  useEffect(() => {
    if (!payment || payment.status !== 'pending') return;
    const id = setInterval(async () => {
      try {
        const p = await fs.getPayment(payment.id);
        setPayment(prev => (prev && prev.id === p.id ? { ...p, qrString: p.qrString ?? prev.qrString, deeplink: p.deeplink ?? prev.deeplink, qrImage: prev.qrImage } : prev));
      } catch { /* a missed check is fine, the next one will do */ }
    }, 4000);
    return () => clearInterval(id);
  }, [payment?.id, payment?.status]);

  // Countdown
  useEffect(() => {
    if (!payment?.expiresAt || payment.status !== 'pending') { setLeft(null); return; }
    const tick = () => setLeft(Math.max(0, Math.round((new Date(payment.expiresAt as string).getTime() - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [payment?.expiresAt, payment?.status]);

  const paid    = payment?.status === 'paid';
  const expired = payment?.status === 'expired' || payment?.status === 'failed' || (payment?.status === 'pending' && left === 0);
  const mm = left != null ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '';

  return (
    <Modal
      open onClose={() => onClose(!!paid)} width={420}
      title={provider === 'bakong' ? '📱 Pay with KHQR' : '🏦 Pay with ABA'}
      footer={<Btn variant="secondary" onClick={() => onClose(!!paid)}>{paid ? 'Done' : 'Close'}</Btn>}
    >
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 13, color: 'var(--text3)' }}>Order {order.orderId}</div>
        <div style={{ fontSize: 30, fontWeight: 800, color: 'var(--accent)', margin: '4px 0 14px' }}>
          {payment ? money(payment.amount, payment.currency) : order.price != null ? money(order.price) : ''}
        </div>

        {error && <div style={{ color: 'var(--red)', fontSize: 14, padding: '16px 8px' }}>{error}</div>}
        {!error && !payment && <div style={{ color: 'var(--text2)', padding: '40px 0' }}>Creating the QR…</div>}

        {payment && paid && (
          <div style={{ padding: '24px 8px' }}>
            <div style={{ fontSize: 52 }}>✅</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--green)', marginTop: 6 }}>Payment received</div>
            <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 4 }}>Confirmed automatically by the bank.</div>
          </div>
        )}

        {payment && !paid && expired && (
          <div style={{ padding: '24px 8px' }}>
            <div style={{ fontSize: 15, color: 'var(--text2)', marginBottom: 12 }}>This QR has expired.</div>
            <Btn onClick={() => setAttempt(a => a + 1)}>Create a new QR</Btn>
          </div>
        )}

        {payment && !paid && !expired && payment.qrString && (
          <>
            <QrDisplay payment={payment} merchant={merchant} />
            <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 12 }}>
              Scan with <strong>ABA, ACLEDA, Wing</strong> or any Bakong banking app.
            </div>
            {payment.deeplink && (
              <a href={payment.deeplink} style={{ display: 'inline-block', marginTop: 10, padding: '8px 14px', borderRadius: 8, background: 'var(--accent)', color: '#111', fontWeight: 700, fontSize: 13, textDecoration: 'none' }}>
                Open ABA Mobile
              </a>
            )}
            <div style={{ fontSize: 13, color: 'var(--text3)', marginTop: 12 }}>
              ⏳ Waiting for payment… expires in {mm}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>
              This page updates by itself the moment the bank confirms.
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ── The panel itself ─────────────────────────────────────────────────────────── */
export function PaymentPanel({ order, onChanged }: { order: Order; onChanged?: () => void }) {
  const { user } = useAuth();
  const [cfg,      setCfg]      = useState<PayConfig | null>(null);
  const [payments, setPayments] = useState<PaymentInfo[]>([]);
  const [paidFlag, setPaidFlag] = useState(order.paymentStatus === 'paid');
  const [busy,     setBusy]     = useState(false);
  const [dialog,   setDialog]   = useState<'bakong' | 'aba' | null>(null);

  useEffect(() => { setPaidFlag(order.paymentStatus === 'paid'); }, [order.orderId, order.paymentStatus]);
  useEffect(() => { loadConfig().then(setCfg); }, []);

  const reload = useCallback(async () => {
    try { setPayments(await fs.getOrderPayments(order.orderId)); } catch { /* not allowed / offline — just show less */ }
  }, [order.orderId]);
  useEffect(() => { reload(); }, [reload, paidFlag]);

  if (!user) return null;

  const isAdmin  = user.role === 'admin';
  const isOwner  = order.customerId === user.uid;
  const isDriver = user.role === 'driver' && order.driverUid === user.uid && ACTIVE.includes(order.status);
  const isStaff  = user.role === 'employee' && !!user.branch && [order.branch, order.receiverBranch].includes(user.branch);
  const rejected = order.status === 'rejected';

  const canCollect = !rejected && (isAdmin || isDriver || isStaff);
  const canOnline  = !rejected && (isOwner || canCollect);

  const lastPaid = payments.find(p => p.status === 'paid');
  const isPaid   = paidFlag || !!lastPaid;
  const price    = order.price ?? 0;

  if (!isPaid && !canCollect && !canOnline && !isAdmin) return null;

  async function collect(method: 'cash' | 'qr_manual') {
    let reference: string | undefined;
    if (method === 'cash') {
      if (!window.confirm(`Confirm you received ${money(price)} in cash for order ${order.orderId}?`)) return;
    } else {
      const r = window.prompt('Bank transaction reference (as shown in the bank app):');
      if (!r || r.trim().length < 4) { if (r !== null) toast.error('Enter the bank reference (at least 4 characters).'); return; }
      reference = r.trim();
    }
    setBusy(true);
    try {
      await fs.collectPayment(order.orderId, { method, reference });
      toast.success('Payment recorded');
      setPaidFlag(true); await reload(); onChanged?.();
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  }

  async function override(paid: boolean) {
    const reason = window.prompt(paid ? 'Why are you marking this order PAID? (required)' : 'Why are you marking this order UNPAID? (required)');
    if (!reason || reason.trim().length < 5) { if (reason !== null) toast.error('Please write a reason (at least 5 characters).'); return; }
    setBusy(true);
    try {
      await fs.overridePayment(order.orderId, paid, reason.trim());
      toast.success('Payment updated');
      setPaidFlag(paid); await reload(); onChanged?.();
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  }

  const box: React.CSSProperties = { marginTop: 14, padding: '14px 16px', borderRadius: 10, border: '1px solid var(--border2)', background: 'var(--bg3)' };
  const small: React.CSSProperties = { fontSize: 12, color: 'var(--text3)', marginTop: 4 };

  return (
    <div style={box}>
      {isPaid ? (
        <>
          <div style={{ fontWeight: 700, color: 'var(--green)' }}>✅ Paid{lastPaid ? ` — ${money(lastPaid.amount, lastPaid.currency)}` : ''}</div>
          {lastPaid && (
            <div style={small}>
              by {METHOD_LABEL[lastPaid.method]}
              {lastPaid.collectedByName && (lastPaid.method === 'cash' || lastPaid.method === 'qr_manual' || lastPaid.method === 'override') ? ` · recorded by ${lastPaid.collectedByName}` : ''}
              {lastPaid.paidAt ? ` · ${new Date(lastPaid.paidAt).toLocaleString()}` : ''}
              {lastPaid.reference && lastPaid.method === 'qr_manual' ? ` · ref ${lastPaid.reference}` : ''}
              {lastPaid.note && lastPaid.method === 'override' ? ` · ${lastPaid.note}` : ''}
            </div>
          )}
          {isAdmin && <div style={{ marginTop: 10 }}><Btn variant="secondary" size="sm" loading={busy} onClick={() => override(false)}>Mark unpaid (admin)…</Btn></div>}
        </>
      ) : (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
            <div style={{ fontWeight: 700, color: 'var(--text)' }}>💰 Amount due</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--accent)' }}>{price > 0 ? money(price) : '—'}</div>
          </div>

          {price > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              {canCollect && <Btn size="sm" loading={busy} onClick={() => collect('cash')}>💵 Cash received</Btn>}
              {canOnline && cfg?.bakong && <Btn size="sm" variant="secondary" onClick={() => setDialog('bakong')}>{canCollect ? '📱 Show KHQR' : '📱 Pay with KHQR'}</Btn>}
              {canOnline && cfg?.aba    && <Btn size="sm" variant="secondary" onClick={() => setDialog('aba')}>{canCollect ? '🏦 Show ABA Pay' : '🏦 Pay with ABA'}</Btn>}
              {(isStaff || isAdmin) && <Btn size="sm" variant="secondary" loading={busy} onClick={() => collect('qr_manual')}>✅ Bank transfer received…</Btn>}
              {isAdmin && <Btn size="sm" variant="secondary" loading={busy} onClick={() => override(true)}>Mark paid (admin)…</Btn>}
            </div>
          )}

          {!canCollect && isOwner && !(cfg?.bakong || cfg?.aba) && (
            <div style={small}>Online payment is not switched on yet — pay cash to the driver or at the branch.</div>
          )}
          {!canCollect && isOwner && (cfg?.bakong || cfg?.aba) && (
            <div style={small}>Or pay cash to the driver / at the branch — they will confirm it here.</div>
          )}
        </>
      )}

      {dialog && (
        <OnlinePayDialog
          order={order} provider={dialog}
          onClose={async (paid) => { setDialog(null); if (paid) setPaidFlag(true); await reload(); onChanged?.(); }}
        />
      )}
    </div>
  );
}
