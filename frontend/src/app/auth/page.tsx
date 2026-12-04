'use client';
// src/app/auth/page.tsx
import { useEffect, useState } from 'react';
import { useRouter }   from 'next/navigation';
import Link            from 'next/link';
import { useAuth }     from '@/context/AuthContext';
import toast           from 'react-hot-toast';
import styles          from './auth.module.css';
import Image           from 'next/image';
import { ThemeToggle, LanguageToggle } from '@/components/ui/Toggles';
import { useLanguage } from '@/context/LanguageContext';
import { loadGoogleScript } from '@/lib/google';

type Tab = 'login' | 'register';

export default function AuthPage() {
  const { login, register, loginWithGoogle, user } = useAuth();
  const { t } = useLanguage();
  const router = useRouter();
  const [tab,           setTab]           = useState<Tab>('login');
  const [loading,       setLoading]       = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Preload Google's script so the popup opens instantly on click (browsers block late popups)
  useEffect(() => { loadGoogleScript().catch(() => {}); }, []);

  // Already logged in → redirect
  if (user) {
    const map: Record<string, string> = { admin:'/admin', driver:'/driver', customer:'/customer', employee:'/employee' };
    router.replace(map[user.role] ?? '/auth');
    return null;
  }

  /* ── LOGIN ── */
  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd    = new FormData(e.currentTarget);
    const email = fd.get('email') as string;
    const pw    = fd.get('password') as string;
    setLoading(true);
    try {
      await login(email, pw);
      toast.success('Welcome back!');
    } catch (err: any) {
      toast.error(err.message ?? 'Login failed');
    } finally { setLoading(false); }
  }

  /* ── REGISTER ── */
  async function handleRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd    = new FormData(e.currentTarget);
    const name  = fd.get('name')     as string;
    const email = fd.get('email')    as string;
    const phone = fd.get('phone')    as string;
    const pw    = fd.get('password') as string;
    if (!name)         { toast.error('Please enter your name.'); return; }
    if (pw.length < 6) { toast.error('Password needs 6+ characters.'); return; }
    setLoading(true);
    try {
      await register(name, email, phone, pw);
      toast.success('Account created!');
    } catch (err: any) {
      toast.error(err.message ?? 'Registration failed');
    } finally { setLoading(false); }
  }

  /* ── GOOGLE (sign in AND sign up) ── */
  async function handleGoogle() {
    setGoogleLoading(true);
    try {
      const isNew = await loginWithGoogle();
      toast.success(isNew ? t('auth.googleWelcomeNew') : t('auth.googleWelcomeBack'));
      // redirect happens automatically: `user` is set, so the check at the top runs
    } catch (err: any) {
      // The user closed the popup on purpose: not an error
      if (err.code === 'popup_closed' || err.code === 'access_denied') return;
      let msg = err.message ?? 'Google sign in failed';
      if (err.code === 'popup_failed_to_open') msg = 'Your browser blocked the Google window. Allow pop-ups and try again.';
      if (err.code === 'no-client-id')         msg = 'Google sign-in is not configured (missing client ID).';
      toast.error(msg);
    } finally { setGoogleLoading(false); }
  }

  return (
    <div className={styles.page}>
      <div className={styles.glow1} />
      <div className={styles.glow2} />

      <div className={styles.card}>

        <div className={styles.topBar}>
          {/* Back to the landing page */}
          <Link href="/" className={styles.backBtn}>← {t('auth.backHome')}</Link>
          <div className={styles.topBarRight}>
            <ThemeToggle />
            <LanguageToggle />
          </div>
        </div>

        {/* Logo */}
        <div className={styles.logo}>
          <div className={styles.logoIcon}>
            <Image src="/assets/images/logo.png" alt="Logo" width={35} height={30} />
          </div>
          <div>
            <div className={styles.logoName}>ITEA3 EXPRESS</div>
            <div className={styles.logoSub}>{t('auth.platform')}</div>
          </div>
        </div>

        {/* Tabs */}
        <div className={styles.tabs}>
          <button className={`${styles.tab} ${tab==='login'    ? styles.tabActive : ''}`} onClick={() => setTab('login')}>{t('auth.login')}</button>
          <button className={`${styles.tab} ${tab==='register' ? styles.tabActive : ''}`} onClick={() => setTab('register')}>{t('auth.register')}</button>
        </div>

        {/* GOOGLE: the label changes with the tab, the action is the same */}
        <button type="button" className={styles.googleBtn} onClick={handleGoogle} disabled={googleLoading || loading}>
          <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          {googleLoading ? t('auth.googleLoading') : (tab === 'login' ? t('auth.googleSignIn') : t('auth.googleSignUp'))}
        </button>

        <div className={styles.divider}><span>{t('auth.or')}</span></div>

        {/* LOGIN */}
        {tab === 'login' && (
          <form onSubmit={handleLogin} className={styles.form}>
            <div className={styles.field}>
              <label>{t('auth.email')}</label>
              <input name="email" type="email" placeholder="you@example.com" required />
            </div>
            <div className={styles.field}>
              <label>{t('auth.password')}</label>
              <input name="password" type="password" placeholder="••••••••" required />
            </div>
            <button type="submit" className={styles.submitBtn} disabled={loading}>
              {loading ? t('auth.loginBtnLoading') : t('auth.loginBtn')}
            </button>

            {/* Demo accounts (match DemoSeeder) */}
            <div className={styles.demoBox}>
              <div className={styles.demoTitle}>Demo Accounts</div>
              {[
                { role:'Admin',    email:'admin@itea3express.com',         pw:'admin123' },
                { role:'Driver',   email:'driver@itea3express.com',        pw:'driver123' },
                { role:'Customer', email:'nii@gmail.com',                  pw:'cust123' },
                { role:'Employee', email:'pich.employee@itea3express.com', pw:'Pich@123' },
              ].map(d => (
                <div key={d.role} className={styles.demoRow}>
                  <span className={`${styles.demoRole} ${styles['demoRole'+d.role]}`}>{d.role}</span>
                  <span className={styles.demoCreds}>{d.email}</span>
                  <button
                    type="button"
                    className={styles.demoFill}
                    onClick={() => {
                      const f = document.querySelector<HTMLInputElement>('input[name=email]');
                      const p = document.querySelector<HTMLInputElement>('input[name=password]');
                      if (f) f.value = d.email;
                      if (p) p.value = d.pw;
                    }}
                  >Fill</button>
                </div>
              ))}
            </div>
          </form>
        )}

        {/* REGISTER */}
        {tab === 'register' && (
          <form onSubmit={handleRegister} className={styles.form}>
            <div className={styles.field}>
              <label>{t('auth.name')}</label>
              <input name="name" type="text" placeholder={t('auth.fullNamePlaceholder')} required />
            </div>
            <div className={styles.field}>
              <label>{t('auth.email')}</label>
              <input name="email" type="email" placeholder={t('auth.emailPlaceholder')} required />
            </div>
            <div className={styles.field}>
              <label>{t('auth.phone')}</label>
              <input name="phone" type="text" placeholder={t('auth.phonePlaceholder')} />
            </div>
            <div className={styles.field}>
              <label>{t('auth.password')}</label>
              <input name="password" type="password" placeholder={t('auth.passwordPlaceholder')} required />
            </div>
            <button type="submit" className={styles.submitBtn} disabled={loading}>
              {loading ? t('auth.registerBtnLoading') : t('auth.registerBtn')}
            </button>
            <p className={styles.hint}>{t('auth.welcome')}</p>
          </form>
        )}
      </div>
    </div>
  );
}