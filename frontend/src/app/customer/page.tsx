'use client';
import { useState, useMemo, useEffect } from 'react';
import { useRouter }     from 'next/navigation';
import { useAuth }       from '@/context/AuthContext';
import { useLanguage }   from '@/context/LanguageContext';
import { useRequireRole } from '@/lib/useRequireRole';
import { PageLoader } from '@/components/PageLoader';
import DashboardLayout   from '@/components/layout/DashboardLayout';
import { StatCard, Card, Btn, Modal, EmptyState, StatusBadge, SearchBar, TableWrap, Field } from '@/components/ui';
import { useOrders, useBranches, useNotifications } from '@/hooks';
import * as fs           from '@/lib/firestore';
import { LiveTrackMap }  from '@/components/LiveTrackMap';
import { fmtDate, fmtDateTime, calculatePrice } from '@/lib/utils';
import toast             from 'react-hot-toast';
import type { Order, PaymentMethod, ServiceType } from '@/types';
import styles            from './customer.module.css';
import { PaymentBadge, PaymentStatusBadge, ServiceTypeBadge, OrderDetailBody } from '@/components/shared/OrderParts';
import { CreateSection } from '@/components/shared/CreateOrderSection';

type T = ReturnType<typeof useLanguage>['t'];

function getNav(t: T) {
  return [
    { id:'dashboard',    icon:'📊', label:t('nav.dashboard')          },
    { id:'create-order', icon:'📦', label:t('customer.nav.createOrder') },
    { id:'my-orders',    icon:'📋', label:t('customer.nav.myOrders')    },
    { id:'track',        icon:'🔍', label:t('customer.nav.track')       },
    { id:'notifications',icon:'🔔', label:t('nav.notifications'), notif:true },
    { id:'profile',      icon:'👤', label:t('nav.profile')              },
  ];
}

export default function CustomerDashboard() {
  const user = useRequireRole('customer');
  const router             = useRouter();
  const { t }              = useLanguage();
  const [section, setSection] = useState('dashboard');
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);

  if (!user) return <PageLoader />;

  const NAV = getNav(t);

  const sectionTitles: Record<string, [string, string]> = {
    'dashboard':     [t('nav.dashboard'),               `${t('customer.pgSub.welcome')}, ${user.username}`],
    'create-order':  [t('customer.nav.createOrder'),     t('customer.pgSub.createOrder')],
    'my-orders':     [t('customer.nav.myOrders'),        t('customer.pgSub.myOrders')],
    'track':         [t('customer.nav.track'),           t('customer.pgSub.track')],
    'notifications': [t('nav.notifications'),            t('customer.pgSub.notifications')],
    'profile':       [t('nav.profile'),                  t('customer.pgSub.profile')],
  };
  const [title, sub] = sectionTitles[section] ?? [section, ''];

  return (
    <DashboardLayout
      navItems={NAV}
      active={section}
      onNavigate={setSection}
      pageTitle={title}
      pageSub={sub}
      topbarRight={
        <Btn size="sm" onClick={() => setSection('create-order')}>+ {t('customer.btn.newOrder')}</Btn>
      }
    >
      {/* Detail Modal */}
      <Modal open={!!detailOrder} onClose={() => setDetailOrder(null)} title={`${t('admin.modal.order')} ${detailOrder?.orderId}`}
        footer={<Btn variant="secondary" onClick={() => setDetailOrder(null)}>{t('common.close')}</Btn>}>
        {detailOrder && <OrderDetailBody order={detailOrder} />}
      </Modal>

      {section === 'dashboard'    && <DashSection    uid={user.uid} onView={setDetailOrder} onNew={() => setSection('create-order')} />}
      {section === 'create-order' && <CreateSection  uid={user.uid} username={user.username} onDone={() => setSection('my-orders')} />}
      {section === 'my-orders'    && <MyOrdersSection uid={user.uid} onView={setDetailOrder} />}
      {section === 'track'        && <TrackSection />}
      {section === 'notifications'&& <NotifsSection  uid={user.uid} />}
      {section === 'profile'      && <ProfileSection user={user} />}
    </DashboardLayout>
  );
}

/* ── DASHBOARD ── */
function DashSection({ uid, onView, onNew }: { uid:string; onView:(o:Order)=>void; onNew:()=>void }) {
  const { t } = useLanguage();
  const { orders, loading } = useOrders(o => o.customerId === uid);
  const total     = orders.length;
  const pending   = orders.filter(o => ['pending','approved'].includes(o.status)).length;
  const transit   = orders.filter(o => ['assigned','pickedup','transit','outfordelivery'].includes(o.status)).length;
  const delivered = orders.filter(o => o.status === 'delivered').length;

  return (
    <div>
      <div className={styles.statsGrid}>
        <StatCard label={t('admin.stat.totalOrders')} value={total}     icon="📦" color="accent" />
        <StatCard label={t('admin.stat.pending')}      value={pending}   icon="⏳" color="amber"  />
        <StatCard label={t('customer.stat.inTransit')} value={transit}   icon="🚚" color="blue"   />
        <StatCard label={t('admin.stat.delivered')}    value={delivered} icon="✅" color="green"  />
      </div>
      <Card title={`📦 ${t('admin.card.recentOrders')}`} action={<Btn size="sm" onClick={onNew}>+ {t('customer.btn.newOrder')}</Btn>} noPad>
        <TableWrap>
          <table className={styles.table}>
            <thead><tr><th>{t('admin.th.orderId')}</th><th>{t('admin.th.tracking')}</th><th>{t('admin.th.receiver')}</th><th>{t('admin.th.branch')}</th><th>{t('common.status')}</th><th>{t('admin.th.date')}</th><th></th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={7}><EmptyState icon="⏳" text={t('common.loading')} /></td></tr>
                : orders.length ? orders.slice(0,5).map(o => (
                  <tr key={o.orderId}>
                    <td><span className={styles.orderId}>{o.orderId}</span></td>
                    <td><span className={styles.mono}>{o.trackingId}</span></td>
                    <td>{o.receiverName}</td>
                    <td>{o.branch}</td>
                    <td><StatusBadge status={o.status} /></td>
                    <td className={styles.muted}>{fmtDate(o.createdAt)}</td>
                    <td><Btn size="sm" variant="secondary" onClick={() => onView(o)}>{t('admin.btn.view')}</Btn></td>
                  </tr>
                )) : <tr><td colSpan={7}><EmptyState icon="📭" text={t('customer.empty.noOrdersYet')} /></td></tr>}
            </tbody>
          </table>
        </TableWrap>
      </Card>
    </div>
  );
}

/* ── MY ORDERS ── */
function MyOrdersSection({ uid, onView }: { uid:string; onView:(o:Order)=>void }) {
  const { t } = useLanguage();
  const { orders, loading } = useOrders(o => o.customerId === uid);
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    if (!q) return orders;
    const lq = q.toLowerCase();
    return orders.filter(o =>
      o.orderId.toLowerCase().includes(lq) ||
      o.trackingId.toLowerCase().includes(lq) ||
      o.receiverName.toLowerCase().includes(lq)
    );
  }, [orders, q]);

  return (
    <Card title={`📋 ${t('customer.nav.myOrders')}`} action={<SearchBar placeholder={t('admin.search.orders')} onSearch={setQ} />} noPad>
      <TableWrap>
        <table className={styles.table}>
          <thead><tr><th>{t('admin.th.orderId')}</th><th>{t('admin.th.tracking')}</th><th>{t('admin.th.receiver')}</th><th>{t('admin.th.address')}</th><th>{t('common.status')}</th><th>{t('customer.service.title')}</th><th>{t('customer.price.total')}</th><th>{t('admin.th.driver')}</th><th>{t('admin.th.date')}</th><th></th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={10}><EmptyState icon="⏳" text={t('common.loading')} /></td></tr>
              : filtered.length ? filtered.map(o => (
                <tr key={o.orderId}>
                  <td><span className={styles.orderId}>{o.orderId}</span></td>
                  <td><span className={styles.mono}>{o.trackingId}</span></td>
                  <td>{o.receiverName}</td>
                  <td className={styles.muted}>{o.address}</td>
                  <td><StatusBadge status={o.status} /></td>
                  <td><ServiceTypeBadge type={o.serviceType} /></td>
                  <td style={{ color:'var(--accent)', fontWeight:600 }}>{o.price != null ? `$${o.price.toFixed(2)}` : '—'}</td>
                  <td className={styles.muted}>{o.driverName ?? '—'}</td>
                  <td className={styles.muted}>{fmtDate(o.createdAt)}</td>
                  <td><Btn size="sm" variant="secondary" onClick={() => onView(o)}>{t('admin.btn.view')}</Btn></td>
                </tr>
              )) : <tr><td colSpan={10}><EmptyState icon="📭" text={t('customer.empty.noOrdersFound')} /></td></tr>}
          </tbody>
        </table>
      </TableWrap>
    </Card>
  );
}

/* ── TRACK ── */
function TrackSection() {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<Order | null | 'notfound'>('notfound');
  const [loading, setLoading] = useState(false);

  async function doTrack() {
    const raw = query.trim().toUpperCase();
    if (!raw) return;
    setLoading(true);
    try {
      // getOrder() now matches by either orderId or trackingId server-side —
      // no more separate direct-Firestore fallback query needed here.
      const found = await fs.getOrder(raw);
      setOrder(found ?? 'notfound');
    } catch (err: any) {
      toast.error(err.message);
    } finally { setLoading(false); }
  }

  return (
    <div className={styles.trackBox}>
      <div className={styles.trackTitle}>🔍 {t('customer.track.title')}</div>
      <div className={styles.trackRow}>
        <input
          className={styles.trackInput}
          placeholder={t('customer.track.placeholder')}
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && doTrack()}
        />
        <Btn onClick={doTrack} loading={loading}>{t('customer.btn.track')}</Btn>
      </div>

      {order === 'notfound' && query && !loading && (
        <div className={styles.trackNotFound}>❌ {t('customer.track.notFoundPrefix')} <strong>{query}</strong></div>
      )}

      {order && order !== 'notfound' && (
        <div className={styles.trackResult}>
          <Card title={`${order.orderId} — ${order.trackingId}`} action={<StatusBadge status={order.status} />}>
            <div className={styles.profileGrid}>
              <div><div className={styles.profileLabel}>{t('customer.service.title')}</div><div><ServiceTypeBadge type={order.serviceType} /></div></div>
              <div><div className={styles.profileLabel}>{t('admin.th.receiver')}</div><div>{order.receiverName}</div></div>
              <div><div className={styles.profileLabel}>{t('customer.field.senderBranch')}</div><div>{order.branch}</div></div>
              <div><div className={styles.profileLabel}>{t('customer.field.receiverBranch')}</div><div>{order.receiverBranch ?? '—'}</div></div>
              <div><div className={styles.profileLabel}>{t('admin.th.driver')}</div><div>{order.driverName ?? t('customer.track.notAssigned')}</div></div>
              <div><div className={styles.profileLabel}>{t('customer.track.package')}</div><div>{order.packageType} · {order.weight} kg{order.distanceKm != null ? ` · ${order.distanceKm} km` : ''}</div></div>
              <div><div className={styles.profileLabel}>{t('customer.price.total')}</div><div style={{ color:'var(--accent)', fontWeight:700 }}>{order.price != null ? `$${order.price.toFixed(2)}` : '—'}</div></div>
              <div><div className={styles.profileLabel}>{t('customer.payment.title')}</div><div><PaymentBadge method={order.paymentMethod} /></div></div>
              <div><div className={styles.profileLabel}>{t('admin.th.payment')}</div><div><PaymentStatusBadge status={order.paymentStatus} /></div></div>
            </div>

            {order.driverUid && ['assigned','pickedup','transit','outfordelivery'].includes(order.status) && (
              <>
                <div className={styles.divider} />
                <div className={styles.sectionLabel}>📍 Live location</div>
                <LiveTrackMap order={order} />
              </>
            )}

            <div className={styles.divider} />
            <div className={styles.sectionLabel}>{t('customer.track.historyLabel')}</div>
            <div>
              {(order.history ?? []).map((h, i, arr) => (
                <div key={i} className="tl-item">
                  {i < arr.length - 1 && <div className="tl-line" />}
                  <div className="tl-dot done">✓</div>
                  <div className="tl-content">
                    <div className="tl-status"><StatusBadge status={h.status} /></div>
                    <div className="tl-time">{fmtDateTime(h.time)} — {h.note}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

/* ── NOTIFICATIONS ── */
function NotifsSection({ uid }: { uid:string }) {
  const { t } = useLanguage();
  const { notifs, loading, markAllRead } = useNotifications(uid);
  useEffect(() => { markAllRead(); }, []);
  const icons: Record<string, string>  = { success:'✅', info:'📢', pending:'⏳', warning:'⚠️' };
  const bg:    Record<string, string>  = { success:'var(--green-dim)', info:'var(--blue-dim)', pending:'var(--accent-dim)', warning:'var(--orange-dim)' };

  return (
    <Card title={`🔔 ${t('nav.notifications')}`} noPad>
      {loading ? <EmptyState icon="⏳" text={t('common.loading')} />
        : notifs.length ? notifs.map(n => (
          <div key={n.id} className={`${styles.notifItem} ${!n.read ? styles.notifUnread : ''}`}>
            <div className={styles.notifIcon} style={{ background: bg[n.type] ?? 'var(--bg3)' }}>{icons[n.type] ?? '📣'}</div>
            <div>
              <div className={styles.notifTitle}>{n.title}</div>
              <div className={styles.notifBody}>{n.body}</div>
              <div className={styles.notifTime}>{fmtDateTime(n.time)}</div>
            </div>
          </div>
        )) : <EmptyState icon="🔔" text={t('customer.empty.noNotifsYet')} />}
    </Card>
  );
}

/* ── PROFILE ── */
function ProfileSection({ user }: { user: any }) {
  const { t } = useLanguage();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ username: user.username, phone: user.phone ?? '', address: user.address ?? '' });
  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));

  async function save() {
    try {
      await fs.updateUser(user.uid, form);
      toast.success('Profile updated!');
      setEditing(false);
    } catch (err: any) { toast.error(err.message); }
  }

  const profileFields = [
    [t('admin.field.fullName'), user.username],
    [t('admin.th.email'),       user.email],
    [t('admin.th.phone'),       user.phone||'—'],
    [t('admin.th.address'),     user.address||'—'],
  ];

  return (
    <div className={styles.formCard}>
      <Card title={`👤 ${t('customer.card.myProfile')}`} action={<Btn size="sm" variant="secondary" onClick={() => setEditing(true)}>✏️ {t('common.edit')}</Btn>}>
        <div className={styles.profileHeader}>
          <div className={styles.bigAvatar}>{user.username[0].toUpperCase()}</div>
          <div>
            <div className={styles.profileName}>{user.username}</div>
            <div className={styles.profileEmail}>{user.email}</div>
            <span className="badge badge-active" style={{ marginTop:8 }}>{t('customer.profile.badge')}</span>
          </div>
        </div>
        <div className={styles.divider} />
        <div className={styles.profileGrid}>
          {profileFields.map(([l,v], i) => (
            <div key={i}><div className={styles.profileLabel}>{l}</div><div>{v}</div></div>
          ))}
        </div>
      </Card>

      <Modal open={editing} onClose={() => setEditing(false)} title={t('admin.modal.editProfile')}
        footer={<><Btn variant="secondary" onClick={() => setEditing(false)}>{t('common.cancel')}</Btn><Btn onClick={save}>{t('common.save')}</Btn></>}>
        <div className={styles.formGrid}>
          <Field label={t('admin.field.fullName')}><input className={styles.input} value={form.username} onChange={e=>set('username',e.target.value)} /></Field>
          <Field label={t('admin.th.phone')}><input className={styles.input} value={form.phone} onChange={e=>set('phone',e.target.value)} /></Field>
          <div className={styles.colSpan2}><Field label={t('admin.th.address')}><input className={styles.input} value={form.address} onChange={e=>set('address',e.target.value)} /></Field></div>
        </div>
      </Modal>
    </div>
  );
}