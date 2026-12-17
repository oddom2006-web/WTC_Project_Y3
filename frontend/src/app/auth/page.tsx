'use client';
import { useState }    from 'react';
import { useRouter }   from 'next/navigation';
import { useAuth }     from '@/context/AuthContext';
import toast           from 'react-hot-toast';
import styles          from './auth.module.css';
import Image           from 'next/image';
import { ThemeToggle, LanguageToggle } from '@/components/ui/Toggles';
import { useLanguage } from '@/context/LanguageContext'; 
import Link from 'next/link';
import { GoogleSignInButton, googleEnabled } from '@/components/GoogleSignInButton';

type Tab = 'login' | 'register';

export default function AuthPage() {
  const { login, register, loginWithGoogle, user } = useAuth();
  const { t } = useLanguage();
  const router = useRouter();
  const [tab,     setTab]     = useState<Tab>('login');
  const [loading, setLoading] = useState(false);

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
      // redirect handled by useAuth onAuthStateChanged + root page
    } catch (err: any) {
      // The API already returns a friendly message ("Invalid credentials.")
      toast.error(err.message ?? 'Login failed');
    } finally { setLoading(false); }
  }

  /* ── REGISTER ── */
  async function handleRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd  = new FormData(e.currentTarget);
    const name  = fd.get('name')     as string;
    const email = fd.get('email')    as string;
    const phone = fd.get('phone')    as string;
    const pw    = fd.get('password') as string;
    if (!name)         { toast.error('Please enter your name.'); return; }
    if (pw.length < 8) { toast.error('Password needs 8+ characters.'); return; }
    setLoading(true);
    try {
      await register(name, email, phone, pw);
      toast.success('Account created!');
    } catch (err: any) {
      // Laravel validation already returns friendly text, e.g. "The email has
      // already been taken."
      toast.error(err.message ?? 'Registration failed');
    } finally { setLoading(false); }
  }

    async function handleGoogle(credential: string) {
    setLoading(true);
    try { await loginWithGoogle(credential); toast.success('Welcome!'); }
    catch (err: any) { toast.error(err.message ?? 'Google sign-in failed'); }
    finally { setLoading(false); }
  }

  return (
    <div className={styles.page}>
      {/* background glows */}
      <div className={styles.glow1} />
      <div className={styles.glow2} />

      <div className={styles.card}>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '16px 24px' }}>
          <Link
            href="/"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '8px 14px', borderRadius: 8, fontSize: 13, fontWeight: 600,
              color: 'var(--text2)', border: '1px solid var(--border2)',
              background: 'var(--bg3)', textDecoration: 'none',
            }}
          >
            ← {t('homepage.nav.home')}
          </Link>
          <div style={{ display: 'flex', gap: 12 }}>
            <ThemeToggle />
            <LanguageToggle />
          </div>
        </div>

        {/* Logo */}
        <div className={styles.logo}>
          <div className={styles.logoIcon}>
            <Image
              src="/assets/images/logo.png"
              alt="DomExpress Logo"
              width={35}
              height={30}
            />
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
                    {/* Sign in with Google (appears only when NEXT_PUBLIC_GOOGLE_CLIENT_ID is set) */}
        {googleEnabled() && (
          <div style={{ marginBottom: 18 }}>
            <GoogleSignInButton onCredential={handleGoogle} text={tab === 'login' ? 'signin_with' : 'signup_with'} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16, color: 'var(--text3)', fontSize: 12 }}>
              <span style={{ flex: 1, height: 1, background: 'var(--border2)' }} />
              or use your email
              <span style={{ flex: 1, height: 1, background: 'var(--border2)' }} />
            </div>
          </div>
        )}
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
            <div style={{ textAlign: 'right', marginTop: -6 }}>
              <Link href="/forgot-password" style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}>Forgot password?</Link>
            </div>
            <button type="submit" className={styles.submitBtn} disabled={loading}>
              {loading ? t('auth.loginBtnLoading') : t('auth.loginBtn')}
            </button>

            {/* Demo accounts */}
            <div className={styles.demoBox}>
              <div className={styles.demoTitle}>Demo Accounts</div>
              {[
                { role:'Admin',    email:'admin@domexpress.com',  pw:'admin123'  },
                { role:'Driver1',   email:'driver@domexpress.com', pw:'driver123' },
                { role:'Driver2',   email:'driver1@domexpress.com', pw:'nang123' },
                { role:'Customer1', email:'customer@domexpress.com',     pw:'cust123'   },
                { role:'Customer2', email:'customer1@domexpress.com',     pw:'cust1234'   },
                { role:'employee', email:'employee@domexpress.com',     pw:'employee@123'   },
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