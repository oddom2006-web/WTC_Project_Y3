// src/lib/google.ts
// Google Identity Services (popup) — returns an access token that Laravel verifies.

const SRC = 'https://accounts.google.com/gsi/client';

export function loadGoogleScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if ((window as any).google?.accounts?.oauth2) { resolve(); return; }
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SRC}"]`);
    if (existing) { existing.addEventListener('load', () => resolve()); return; }
    const s = document.createElement('script');
    s.src = SRC; s.async = true;
    s.onload  = () => resolve();
    s.onerror = () => reject(new Error('Could not load Google.'));
    document.head.appendChild(s);
  });
}

export async function getGoogleAccessToken(): Promise<string> {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  if (!clientId) throw Object.assign(new Error('Google client ID is not set.'), { code: 'no-client-id' });

  await loadGoogleScript();

  return new Promise((resolve, reject) => {
    const client = (window as any).google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      callback: (resp: any) =>
        resp.error
          ? reject(Object.assign(new Error(resp.error), { code: resp.error }))
          : resolve(resp.access_token),
      // popup closed / blocked
      error_callback: (err: any) =>
        reject(Object.assign(new Error(err?.type ?? 'google-error'), { code: err?.type ?? 'google-error' })),
    });
    client.requestAccessToken();
  });
}