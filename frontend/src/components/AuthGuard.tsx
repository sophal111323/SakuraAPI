'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Loader2 } from 'lucide-react';

interface AuthGuardProps {
  children: React.ReactNode;
  redirectTo?: string;
  adminOnly?: boolean;
  requireAdmin?: boolean;
}

export default function AuthGuard({
  children,
  redirectTo,
  adminOnly = false,
  requireAdmin = false,
}: AuthGuardProps) {
  const { user, token, loading } = useAuth();
  const router = useRouter();

  const isAdminRequired = adminOnly || requireAdmin;
  const destination = isAdminRequired
    ? '/admin/sakuraapi030511'
    : (redirectTo || '/login');

  useEffect(() => {
    if (!loading) {
      if (!user && !token) {
        router.replace(destination);
      } else if (isAdminRequired && user && user.role !== 'ADMIN') {
        router.replace('/dashboard');
      }
    }
  }, [user, token, loading, router, destination, isAdminRequired]);

  // While checking auth state or if user has no account, display smooth loading screen
  if (loading || (!user && !token)) {
    return (
      <div className="min-h-screen bg-[#F8F7FF] text-[#1E1B4B] flex flex-col items-center justify-center space-y-4 px-4 selection:bg-[#7C3AED] selection:text-white">
        <div className="relative p-4 rounded-3xl bg-white border border-[#EDE9FE] shadow-[0_8px_30px_rgba(124,58,237,0.08)]">
          <img
            src="/logo.png"
            alt="SakuraAPI"
            className="h-10 sm:h-12 w-auto object-contain animate-pulse"
          />
        </div>
        <div className="flex items-center gap-2 text-xs text-[#85839A] font-semibold">
          <Loader2 className="w-4 h-4 animate-spin text-[#7C3AED]" />
          <span>កំពុងផ្ទៀងផ្ទាត់គណនី...</span>
        </div>
      </div>
    );
  }

  // If page is admin-only but user is not admin
  if (isAdminRequired && user?.role !== 'ADMIN') {
    return null;
  }

  return <>{children}</>;
}
