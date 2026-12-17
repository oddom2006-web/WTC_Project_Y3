'use client';
import { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    google?: any;
  }
}

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '';
const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

export function googleEnabled(): boolean {
  return CLIENT_ID.length > 0;
}

export function GoogleSignInButton({
  onCredential,
  text = 'continue_with',
}: {
  onCredential: (credential: string) => void | Promise<void>;
  text?: 'signin_with' | 'signup_with' | 'continue_with';
}) {
  const holder = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  const [loadFailed, setLoadFailed] = useState(false);

  onCredentialRef.current = onCredential;

  useEffect(() => {
    if (!CLIENT_ID) return;

    let cancelled = false;
    let initialized = false;

    // Render Google button according to current theme
    const render = () => {
      if (cancelled || !holder.current || !window.google?.accounts?.id) {
        return;
      }

      // Initialize Google authentication only once
      if (!initialized) {
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (resp: { credential?: string }) => {
            if (resp.credential) {
              onCredentialRef.current(resp.credential);
            }
          },
        });

        initialized = true;
      }

      // Detect current application theme
      const dark =
        document.documentElement.getAttribute('data-theme') !== 'light';

      // Clear previous Google button
      holder.current.innerHTML = '';

      // Render button using the appropriate theme
      window.google.accounts.id.renderButton(holder.current, {
        theme: dark ? 'filled_black' : 'outline',
        size: 'large',
        shape: 'pill',
        text,
        logo_alignment: 'left',
        width: Math.min(holder.current.offsetWidth || 360, 400),
      });
    };

    // Watch for dark/light theme changes
    const observer = new MutationObserver(() => {
      render();
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    // Load Google Identity Services
    if (window.google?.accounts?.id) {
      render();
    } else {
      let script = document.querySelector<HTMLScriptElement>(
        `script[src="${SCRIPT_SRC}"]`
      );

      if (!script) {
        script = document.createElement('script');
        script.src = SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }

      const onLoad = () => {
        render();
      };

      const onError = () => {
        setLoadFailed(true);
      };

      script.addEventListener('load', onLoad);
      script.addEventListener('error', onError);

      // Handle a script that has already loaded
      if (window.google?.accounts?.id) {
        render();
      }

      return () => {
        cancelled = true;
        observer.disconnect();

        script?.removeEventListener('load', onLoad);
        script?.removeEventListener('error', onError);
      };
    }

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [text]);

  if (!CLIENT_ID) return null;

  return (
    <div>
      <div
        ref={holder}
        style={{
          display: 'flex',
          justifyContent: 'center',
          minHeight: 44,
        }}
      />

      {loadFailed && (
        <div
          style={{
            fontSize: 12,
            color: 'var(--text3)',
            textAlign: 'center',
            marginTop: 6,
          }}
        >
          Google sign-in could not load. Check your internet connection,
          or sign in with your email.
        </div>
      )}
    </div>
  );
}