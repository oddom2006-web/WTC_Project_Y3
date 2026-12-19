'use client';
import { Spinner } from '@/components/ui';

export function PageLoader() {
  return (
    <div role="status" aria-live="polite" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Spinner size={36} />
    </div>
  );
}
