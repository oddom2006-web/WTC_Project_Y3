'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { ThemeToggle, LanguageToggle } from '@/components/ui/Toggles';
import styles from '../auth/auth.module.css';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy,  setBusy]  = useState(false);
  const [sent,  setSent]  = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api('/forgot-password', { method: 'POST', body: { email: email.trim() } });
      setSent(true);
    } catch (err: any) {
      setError(err.message ?? 'Something went wrong. Please try again.');
    } finally { setBusy(false); }
  }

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
          <div className={styles.logoIcon}>🔑</div>
          <div>
            <div className={styles.logoName}>Forgot your password?</div>
            <div className={styles.logoSub}>We will email you a link to choose a new one.</div>
          </div>
        </div>

        {sent ? (
          <div className={styles.form}>
            <div style={{ padding: '16px 18px', borderRadius: 14, background: 'var(--green-dim)', border: '1px solid rgba(52,211,153,.3)', color: 'var(--text)', fontSize: 14, lineHeight: 1.6 }}>
              ✅ If <strong>{email}</strong> has an account, a reset link is on its way. It works for 60 minutes. Check your spam folder too.
            </div>
            <p className={styles.hint}>
              Signed up with Google? You can keep using the Google button, or use the link to also set a password.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className={styles.form}>
            <div className={styles.field}>
              <label>Email address</label>
              <input type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} required autoFocus />
            </div>
            {error && <div style={{ color: 'var(--red)', fontSize: 13 }}>{error}</div>}
            <button className={styles.submitBtn} disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
          </form>
        )}
      </div>
    </div>
  );
}
