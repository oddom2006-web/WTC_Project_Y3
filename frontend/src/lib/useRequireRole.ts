'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import type { User } from '@/types';

const HOME: Record<string, string> = { admin: '/admin', driver: '/driver', employee: '/employee', customer: '/customer' };

export function useRequireRole(role: User['role']): User | null {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;                                   // still checking the saved login
    if (!user) router.replace('/auth');
    else if (user.role !== role) router.replace(HOME[user.role] ?? '/auth');
  }, [user, loading, role, router]);

  return user && user.role === role ? user : null;
}
