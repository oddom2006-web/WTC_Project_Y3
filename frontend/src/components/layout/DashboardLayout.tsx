'use client';
import React, { useEffect, useState } from 'react';
import { useRouter }       from 'next/navigation';
import { useAuth }         from '@/context/AuthContext';
import { useNotifications } from '@/hooks';
import toast               from 'react-hot-toast';
import styles              from './dashboard.module.css';
import { ThemeToggle, LanguageToggle } from '@/components/ui/Toggles';
import { useLanguage } from '@/context/LanguageContext';
import Image from 'next/image';
import { NavIcon } from './NavIcon';

export interface NavItem {
  id:     string;
  icon:   string;
  label:  string;
  notif?: boolean;
}

interface Props {
  navItems:    NavItem[];
  active:      string;
  onNavigate:  (id: string) => void;
  pageTitle:   string;
  pageSub?:    string;
  children:    React.ReactNode;
  topbarRight?: React.ReactNode;
}

// The menu entry that starts a new order is shown as a prominent button instead of a plain list row.
const PRIMARY_IDS = ['create-order', 'create'];
const COLLAPSE_KEY = 'dom_sidebar_collapsed';

export default function DashboardLayout({
  navItems, active, onNavigate, pageTitle, pageSub, children, topbarRight
}: Props) {
  const { user, logout }  = useAuth();
  const { t }              = useLanguage();
  const [drawerOpen, setDrawerOpen] = useState(false);   // phones
  const [collapsed,  setCollapsed]  = useState(false);   // desktop: hide the labelled panel
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null);
  const { unread }        = useNotifications(user?.uid ?? '');
  const router            = useRouter();

  const primary = navItems.find(n => PRIMARY_IDS.includes(n.id)) ?? null;
  const listed  = navItems.filter(n => n !== primary);
  const role    = user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : '';

  // remember the choice
  useEffect(() => {
    try { setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1'); } catch { /* storage blocked */ }
  }, []);
  const toggleCollapsed = () => {
    setCollapsed(v => {
      const next = !v;
      try { localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
    setTip(null);
  };

  // Esc closes the phone drawer
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrawerOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const go = (id: string) => { onNavigate(id); setDrawerOpen(false); setTip(null); };

  const handleLogout = async () => {
    await logout();
    toast.success('Signed out');
    router.replace('/auth');
  };

  // Tooltip for the icon rail (only useful while the labelled panel is collapsed)
  const showTip = (e: React.SyntheticEvent<HTMLElement>, label: string) => {
    if (!collapsed) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ label, top: r.top + r.height / 2 });
  };
  const hideTip = () => setTip(null);

  const dateStr = new Date().toLocaleDateString('en-US', {
    weekday:'short', month:'short', day:'numeric', year:'numeric'
  });

  const unreadDot = (item: NavItem) => item.notif && unread > 0;

  return (
    <div className={`${styles.app} ${collapsed ? styles.collapsed : ''}`}>
      {/* Drawer overlay (phones) */}
      {drawerOpen && <div className={styles.overlay} onClick={() => setDrawerOpen(false)} />}

      {/* ── ICON RAIL (desktop) ── */}
      <aside className={styles.rail} aria-label="Quick navigation">
        <div className={styles.railLogo}>
          <Image src="/assets/images/logo.png" alt="ITEA3 EXPRESS Logo" width={30} height={26} />
        </div>

        {primary && (
          <button
            type="button"
            className={`${styles.railAction} ${active === primary.id ? styles.railActionActive : ''}`}
            aria-label={primary.label}
            onClick={() => go(primary.id)}
            onMouseEnter={e => showTip(e, primary.label)} onMouseLeave={hideTip}
            onFocus={e => showTip(e, primary.label)} onBlur={hideTip}
          >
            <NavIcon id={primary.id} fallback={primary.icon} size={22} />
          </button>
        )}

        <nav className={styles.railNav}>
          {listed.map(item => (
            <button
              key={item.id} type="button"
              className={`${styles.railItem} ${active === item.id ? styles.railItemActive : ''}`}
              aria-label={item.label} aria-current={active === item.id ? 'page' : undefined}
              onClick={() => go(item.id)}
              onMouseEnter={e => showTip(e, item.label)} onMouseLeave={hideTip}
              onFocus={e => showTip(e, item.label)} onBlur={hideTip}
            >
              <NavIcon id={item.id} fallback={item.icon} />
              {unreadDot(item) && <span className={styles.railDot} />}
            </button>
          ))}
        </nav>

        <div className={styles.railFoot}>
          <button
            type="button" className={styles.railItem} aria-label={collapsed ? 'Show menu' : 'Hide menu'}
            onClick={toggleCollapsed}
            onMouseEnter={e => showTip(e, collapsed ? 'Show menu' : 'Hide menu')} onMouseLeave={hideTip}
          >
            <NavIcon id="sidebar" />
          </button>
          <button
            type="button" className={styles.railItem} aria-label={t('common.signOut')}
            onClick={handleLogout}
            onMouseEnter={e => showTip(e, t('common.signOut'))} onMouseLeave={hideTip}
          >
            <NavIcon id="logout" />
          </button>
        </div>
      </aside>

      {tip && <div className={styles.tip} style={{ top: tip.top }}>{tip.label}</div>}

      {/* ── LABELLED PANEL (desktop) / DRAWER (phones) ── */}
      <aside className={`${styles.panel} ${drawerOpen ? styles.open : ''}`} aria-label="Main navigation">
        <div className={styles.panelHead}>
          <div className={styles.brand}>
            <div className={styles.brandName}>ITEA3 EXPRESS</div>
            <div className={styles.brandSub}>Logistics</div>
          </div>
          <span className={styles.roleChip}>{role}</span>
          <button type="button" className={styles.collapseBtn} onClick={toggleCollapsed} aria-label="Hide menu">
            <NavIcon id="sidebar" size={18} />
          </button>
        </div>

        {primary && (
          <button
            type="button"
            className={`${styles.action} ${active === primary.id ? styles.actionActive : ''}`}
            onClick={() => go(primary.id)}
          >
            <span className={styles.actionIcon}><NavIcon id={primary.id} fallback={primary.icon} size={20} /></span>
            <span>{primary.label}</span>
          </button>
        )}

        <nav className={styles.nav}>
          {listed.map(item => (
            <button
              key={item.id} type="button"
              className={`${styles.navItem} ${active === item.id ? styles.navActive : ''}`}
              aria-current={active === item.id ? 'page' : undefined}
              onClick={() => go(item.id)}
            >
              <span className={styles.navIcon}><NavIcon id={item.id} fallback={item.icon} /></span>
              <span className={styles.navLabel}>{item.label}</span>
              {item.notif && unread > 0 && <span className={styles.notifBadge}>{unread}</span>}
            </button>
          ))}
        </nav>

        <div className={styles.panelFoot}>
          <div className={styles.avatar}>{(user?.username ?? '?')[0].toUpperCase()}</div>
          <div className={styles.userInfo}>
            <div className={styles.userName}>{user?.username}</div>
            <div className={styles.userEmail}>{user?.email}</div>
          </div>
          <button type="button" className={styles.logoutBtn} onClick={handleLogout} aria-label={t('common.signOut')} title={t('common.signOut')}>
            <NavIcon id="logout" size={18} />
          </button>
        </div>
      </aside>

      {/* ── MAIN ── */}
      <main className={styles.main}>
        <header className={styles.topbar}>
          <button type="button" className={styles.menuBtn} onClick={() => setDrawerOpen(v => !v)} aria-label="Menu">
            <NavIcon id="menu" size={20} />
          </button>
          <div>
            <div className={styles.pageTitle}>{pageTitle}</div>
            {pageSub && <div className={styles.pageSub}>{pageSub}</div>}
          </div>
          <div className={styles.topbarRight}>
            <span className={styles.topbarDate}>{dateStr}</span>
            <ThemeToggle />
            <LanguageToggle />
            {topbarRight}
          </div>
        </header>

        <div className={styles.content}>{children}</div>
      </main>
    </div>
  );
}
