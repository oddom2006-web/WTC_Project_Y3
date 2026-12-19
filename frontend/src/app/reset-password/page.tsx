'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { api } from '@/lib/api';
import { ThemeToggle, LanguageToggle } from '@/components/ui/Toggles';
import styles from '../auth/auth.module.css';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [ready, setReady] = useState(false);
  const [pw,    setPw]    = useState('');
  const [pw2,   setPw2]   = useState('');
  const [busy,  setBusy]  = useState(false);
  const [error, setError] = useState('');

  // Read the link's ?token=…&email=… (done in an effect so the page can still be built statically)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setToken(q.get('token') ?? '');
    setEmail(q.get('email') ?? '');
    setReady(true);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (pw.length < 8)  { setError('Use at least 8 characters.'); return; }
    if (pw !== pw2)     { setError('The two passwords do not match.'); return; }
    setBusy(true);
    try {
      await api('/reset-password', { method: 'POST', body: { token, email, password: pw, password_confirmation: pw2 } });
      toast.success('Password changed — please sign in.');
      router.replace('/auth');
    } catch (err: any) {
      setError(err.message ?? 'Something went wrong. Please request a new link.');
    } finally { setBusy(false); }
  }

  const badLink = ready && (!token || !email);

  return (
    <div className={styles.page}>
      <div className={styles.glow1} />
      <div className={styles.glow2} />
      <div className={styles.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 22 }}>
          <Link href="/auth" style={{ fontSize: 13, fontWeight: 600, color: 'var(--text2)' }}>← Back to sign in</Link>
          <div style={{ display: 'flex', gap: 10 }}><ThemeToggle /><LanguageToggle /></div>
        </div>

        <div className={styles.logo}>
          <div className={styles.logoIcon}>🔒</div>
          <div>
            <div className={styles.logoName}>Choose a new password</div>
            <div className={styles.logoSub}>{email || 'Reset your password'}</div>
          </div>
        </div>

        {badLink ? (
          <div className={styles.form}>
            <div style={{ padding: '14px 16px', borderRadius: 14, background: 'var(--red-dim)', border: '1px solid rgba(248,113,113,.3)', color: 'var(--red)', fontSize: 14 }}>
              This reset link is incomplete. Please open the link from your email again, or request a new one.
            </div>
            <Link href="/forgot-password" className={styles.hint}><strong>Request a new link</strong></Link>
          </div>
        ) : (
          <form onSubmit={submit} className={styles.form}>
            <div className={styles.field}>
              <label>New password</label>
              <input type="password" autoComplete="new-password" placeholder="At least 8 characters" value={pw} onChange={e => setPw(e.target.value)} required autoFocus />
            </div>
            <div className={styles.field}>
              <label>Repeat the new password</label>
              <input type="password" autoComplete="new-password" placeholder="Type it again" value={pw2} onChange={e => setPw2(e.target.value)} required />
            </div>
            {error && <div style={{ color: 'var(--red)', fontSize: 13 }}>{error} {error.includes('expired') && <Link href="/forgot-password" style={{ color: 'var(--accent)', fontWeight: 600 }}>Request a new link</Link>}</div>}
            <button className={styles.submitBtn} disabled={busy || !ready}>{busy ? 'Saving…' : 'Change password'}</button>
            <p className={styles.hint}>You will be signed out on every other device.</p>
          </form>
        )}
      </div>
    </div>
  );
}
