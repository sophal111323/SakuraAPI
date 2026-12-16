'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Navigation from '@/components/Navigation';
import AuthGuard from '@/components/AuthGuard';
import { useAuth } from '@/context/AuthContext';
import {
  Wallet,
  ShoppingBag,
  TrendingUp,
  Receipt,
  ChevronRight,
  RotateCw,
  QrCode,
  Activity,
  Store,
  Send,
  Sparkles,
  CheckCircle2,
  Clock,
  XCircle,
  Key,
  Gamepad2,
  Calendar,
  BarChart3,
  DollarSign,
  AlertTriangle,
} from 'lucide-react';

interface DailyAnalyticsPoint {
  date: string;
  label: string;
  shortLabel: string;
  orders: number;
  successOrders: number;
  failedOrders: number;
  pendingOrders: number;
  spent: number;
}

export default function DashboardPage() {
  const { user, reseller, token, refreshProfile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncingOrders, setSyncingOrders] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  // Analytics Chart State (Default: Last 14 days)
  const [chartDays, setChartDays] = useState<7 | 14 | 30>(14);
  const [activePointIndex, setActivePointIndex] = useState<number | null>(null);
  const [activeMobileTab, setActiveMobileTab] = useState<'overview' | 'topup' | 'orders' | 'funding' | 'analytics'>('overview');

  const analyticsSectionRef = useRef<HTMLElement>(null);

  const fetchDashboard = async (daysParam: number = chartDays, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
      const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

      if (!authToken) {
        setData({
          balance: reseller?.balance || '0.00',
          currency: reseller?.currency || 'USD',
          metrics: {
            totalOrders: 0,
            totalSpent: '0.00',
            todayOrders: 0,
            todaySpent: '0.00',
            successfulOrders: 0,
            failedOrders: 0,
            pendingOrders: 0,
            todaySuccessOrders: 0,
            todayFailedOrders: 0,
            totalApiRequests: 0,
          },
          analytics: {
            days: daysParam,
            periodTotalOrders: 0,
            periodTotalSpent: '0.00',
            dailySeries: [],
          },
          recentOrders: [],
        });
        setLoading(false);
        return;
      }

      const res = await fetch(`${apiUrl}/reseller/dashboard?days=${daysParam}`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (!res.ok) {
        throw new Error(`Failed to load dashboard: ${res.statusText}`);
      }

      const json = await res.json();
      setData(json.data || json);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSyncOrders = async () => {
    setSyncingOrders(true);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
      const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);
      await fetch(`${apiUrl}/orders/sync`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      await fetchDashboard(chartDays, true);
      await refreshProfile();
    } catch {
      // Ignore sync error
    } finally {
      setSyncingOrders(false);
    }
  };

  useEffect(() => {
    fetchDashboard(chartDays);
    const interval = setInterval(() => {
      fetchDashboard(chartDays, true);
    }, 20000);
    return () => clearInterval(interval);
  }, [token, chartDays]);

  // Handle hash jump to #analytics on initial load
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#analytics') {
      setActiveMobileTab('analytics');
      setTimeout(() => {
        analyticsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 200);
    }
  }, []);

  const handleMobileTabSelect = (tab: 'overview' | 'topup' | 'orders' | 'funding' | 'analytics') => {
    setActiveMobileTab(tab);
    if (tab === 'analytics') {
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '/dashboard#analytics');
      }
      analyticsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (tab === 'overview') {
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '/dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const metrics = data?.metrics || {
    totalOrders: 0,
    totalSpent: '0.00',
    todayOrders: 0,
    todaySpent: '0.00',
    successfulOrders: 0,
    failedOrders: 0,
    pendingOrders: 0,
    todaySuccessOrders: 0,
    todayFailedOrders: 0,
    totalApiRequests: 0,
  };

  const dailySeries: DailyAnalyticsPoint[] = React.useMemo(() => {
    if (data?.analytics?.dailySeries && Array.isArray(data.analytics.dailySeries) && data.analytics.dailySeries.length > 0) {
      return data.analytics.dailySeries;
    }
    // Fallback empty buckets if backend hasn't returned series yet
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const result: DailyAnalyticsPoint[] = [];
    const now = new Date();
    for (let i = chartDays - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86_400_000);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      result.push({
        date: `${yyyy}-${mm}-${dd}`,
        label: `${monthNames[d.getMonth()]} ${dd}`,
        shortLabel: `${dd}/${mm}`,
        orders: 0,
        successOrders: 0,
        failedOrders: 0,
        pendingOrders: 0,
        spent: 0,
      });
    }
    return result;
  }, [data?.analytics?.dailySeries, chartDays]);

  const periodTotalOrders =
    data?.analytics?.periodTotalOrders ??
    dailySeries.reduce((acc, item) => acc + item.orders, 0);

  const periodTotalSpent = parseFloat(
    data?.analytics?.periodTotalSpent ??
      dailySeries.reduce((acc, item) => acc + item.spent, 0).toFixed(2),
  ).toFixed(2);

  // Chart scaling calculations
  const maxOrders = Math.max(4, ...dailySeries.map((d) => d.orders));
  const maxSpent = Math.max(1, ...dailySeries.map((d) => d.spent));

  const successRate =
    metrics.totalOrders > 0
      ? ((metrics.successfulOrders / metrics.totalOrders) * 100).toFixed(1)
      : '100.0';

  const formattedTelegram = user?.telegram
    ? user.telegram.startsWith('@')
      ? user.telegram
      : `@${user.telegram}`
    : user?.email
    ? `@${user.email.split('@')[0]}`
    : '@reseller';

  const cleanTelegram = (user?.telegram || reseller?.telegram || '').replace(/^@/, '');
  const apiUrlBase = process.env.NEXT_PUBLIC_API_URL || 'https://sakuraapi.lol/api/v1';
  const avatarSrc = user?.avatarUrl
    ? user.avatarUrl.startsWith('http')
      ? user.avatarUrl
      : `${apiUrlBase}${user.avatarUrl}`
    : cleanTelegram
    ? `${apiUrlBase}/avatar/${cleanTelegram}`
    : null;

  const currentBalance = parseFloat(data?.balance || reseller?.balance || '0.00').toFixed(2);
  const currencyCode = data?.currency || reseller?.currency || 'USD';
  const storeName = reseller?.companyName || (user?.name ? `${user.name}'s Store` : 'Reseller Store');

  const renderStatusBadge = (status: string) => {
    if (status === 'SUCCESS') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-[#10B981] border border-emerald-200/80 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 text-[#10B981] shrink-0" />
          <span>ជោគជ័យ</span>
        </span>
      );
    }
    if (status === 'PENDING' || status === 'PROCESSING') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-[#F59E0B] border border-amber-200/80 whitespace-nowrap">
          <Clock className="w-3 h-3 text-[#F59E0B] animate-pulse shrink-0" />
          <span>ដំណើរការ</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-50 text-[#EF4444] border border-red-200/80 whitespace-nowrap">
        <XCircle className="w-3 h-3 text-[#EF4444] shrink-0" />
        <span>បរាជ័យ</span>
      </span>
    );
  };

  // SVG Chart Geometry
  const svgWidth = 860;
  const svgHeight = 250;
  const padLeft = 42;
  const padRight = 48;
  const padTop = 22;
  const padBottom = 38;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;
  const count = Math.max(1, dailySeries.length);
  const stepX = plotWidth / count;
  const barWidth = Math.min(28, Math.max(10, stepX * 0.46));

  const chartPoints = dailySeries.map((d, idx) => {
    const cx = padLeft + stepX * idx + stepX / 2;
    const barH = (d.orders / maxOrders) * plotHeight;
    const barY = padTop + plotHeight - barH;
    const lineY = padTop + plotHeight - (d.spent / maxSpent) * plotHeight;
    return {
      ...d,
      idx,
      cx,
      barH,
      barY,
      lineY,
    };
  });

  const linePath =
    chartPoints.length > 0
      ? chartPoints
          .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.cx.toFixed(1)} ${pt.lineY.toFixed(1)}`)
          .join(' ')
      : '';

  const areaPath =
    chartPoints.length > 0
      ? `${linePath} L ${chartPoints[chartPoints.length - 1].cx.toFixed(1)} ${(
          padTop + plotHeight
        ).toFixed(1)} L ${chartPoints[0].cx.toFixed(1)} ${(padTop + plotHeight).toFixed(1)} Z`
      : '';

  const activePoint =
    activePointIndex !== null && chartPoints[activePointIndex]
      ? chartPoints[activePointIndex]
      : null;

  return (
    <AuthGuard redirectTo="/login">
      <div className="sakura-page-bg min-h-screen bg-[#F8F7FF] text-[#1E1B4B] selection:bg-[#7C3AED] selection:text-white pb-28 relative overflow-x-hidden">
        <Navigation
          pageTitle="ផ្ទាំងគ្រប់គ្រង (Dashboard)"
          pendingCount={metrics.pendingOrders}
          notifications={data?.recentOrders || []}
          activeMobileTab={activeMobileTab}
          onMobileTabChange={handleMobileTabSelect}
        />

        {/* Soft Pastel Ambient Aura */}
        <div
          className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-6xl h-80 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse at 50% 0%, rgba(167, 139, 250, 0.16) 0%, rgba(192, 132, 252, 0.06) 45%, transparent 75%)',
          }}
        />

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-5 sm:space-y-6 relative z-10">
          {/* 1. User Profile Card (Soft Glassmorphism + Pastel Accent) */}
          <section className="sakura-card bg-white/95 backdrop-blur-xl border border-[#EDE9FE] rounded-[24px] p-4 sm:p-6 shadow-[0_10px_35px_-10px_rgba(124,58,237,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] relative overflow-hidden">
            <div className="absolute -top-16 -right-16 w-52 h-52 rounded-full bg-gradient-to-br from-[#EDE9FE]/80 via-[#F5F3FF]/40 to-transparent blur-2xl pointer-events-none" />

            <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6">
              {/* Left: Avatar & Profile Details */}
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="relative shrink-0">
                  <div className="w-15 h-15 sm:w-[68px] sm:h-[68px] rounded-[20px] bg-gradient-to-tr from-[#7C3AED] via-[#A78BFA] to-[#C084FC] p-[2.5px] shadow-[0_8px_20px_-4px_rgba(124,58,237,0.28)]">
                    <div className="w-full h-full bg-[#F8F7FF] rounded-[17.5px] flex items-center justify-center font-extrabold text-xl text-[#7C3AED] overflow-hidden">
                      {avatarSrc && !avatarError ? (
                        <img
                          src={avatarSrc}
                          alt={user?.name || 'Reseller Profile'}
                          className="w-full h-full object-cover rounded-[17.5px]"
                          onError={() => setAvatarError(true)}
                        />
                      ) : (
                        <span>{user?.name ? user.name.slice(0, 1).toUpperCase() : 'S'}</span>
                      )}
                    </div>
                  </div>
                  <span
                    className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#10B981] ring-[3px] ring-white"
                    title="Active Reseller"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-lg sm:text-xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight truncate">
                      {user?.name || 'Reseller'}
                    </h1>
                    <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F5F3FF] text-[#7C3AED] border border-[#DDD6FE]">
                      <Sparkles className="w-2.5 h-2.5 text-[#7C3AED]" />
                      <span>{user?.role === 'ADMIN' ? 'ADMIN ACTIVE (ទិន្នន័យ Resellers សរុប)' : 'RESELLER ACTIVE'}</span>
                    </span>
                  </div>

                  {/* Metadata Pills: Telegram, Store Name & API Gateway Requests */}
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#85839A]">
                    <span className="sakura-subcard inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F8F7FF] border border-[#EDE9FE] text-[#1E1B4B] sakura-text-main font-medium">
                      <Send className="w-3 h-3 text-[#7C3AED]" />
                      <span className="font-num">{formattedTelegram}</span>
                    </span>

                    <span className="sakura-subcard inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F8F7FF] border border-[#EDE9FE] text-[#85839A] font-medium">
                      <Store className="w-3 h-3 text-[#A78BFA]" />
                      <span className="truncate max-w-[140px] sm:max-w-[200px] text-[#1E1B4B] sakura-text-main">
                        {storeName}
                      </span>
                    </span>

                    <span className="sakura-subcard hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F8F7FF] border border-[#EDE9FE] text-[#3B82F6] font-semibold">
                      <Activity className="w-3 h-3 text-[#3B82F6]" />
                      <span className="font-num">{metrics.totalApiRequests.toLocaleString()} API Calls</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: KHQR Top-Up Button & Quick Actions */}
              <div className="flex items-center gap-2 sm:self-center shrink-0">
                <Link
                  href="/categories"
                  className="sakura-subcard flex-1 sm:flex-initial px-4 py-3 rounded-[18px] bg-[#F8F7FF] hover:bg-[#EDE9FE]/80 border border-[#EDE9FE] text-[#7C3AED] font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-1.5"
                >
                  <Gamepad2 className="w-4 h-4 shrink-0" />
                  <span>បញ្ចូលហ្គេម</span>
                </Link>
                <Link
                  href="/funding"
                  className="flex-1 sm:flex-initial px-5 py-3 rounded-[18px] bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#A78BFA] hover:from-[#6D28D9] hover:via-[#7C3AED] hover:to-[#9333EA] text-white font-semibold text-xs sm:text-sm shadow-[0_8px_22px_-4px_rgba(124,58,237,0.38)] hover:shadow-[0_12px_28px_-4px_rgba(124,58,237,0.48)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all duration-200 flex items-center justify-center gap-2"
                >
                  <QrCode className="w-4 h-4 text-white shrink-0" />
                  <span>បញ្ចូលប្រាក់ KHQR</span>
                </Link>
              </div>
            </div>
          </section>

          {/* 2. 8 FrozenYuki-Inspired Bento Grid Statistics Cards (2-Col Mobile, 4-Col Desktop) */}
          <section
            aria-label="Dashboard Statistics"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
          >
            {/* Card 1: Balance */}
            <div className="sakura-card bg-white border border-[#EDE9FE] rounded-[22px] p-4 sm:p-5 shadow-[0_6px_24px_-6px_rgba(30,27,75,0.05),inset_0_1px_0_rgba(255,255,255,0.9)] hover:shadow-[0_12px_30px_-8px_rgba(124,58,237,0.12)] hover:border-[#DDD6FE] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-[13px] font-bold text-[#85839A] sakura-text-muted leading-snug">
                    {user?.role === 'ADMIN'
                      ? 'សមតុល្យសរុប (Total Balance)'
                      : 'សមតុល្យ (Balance)'}
                  </span>
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-[#F5F3FF] border border-[#EDE9FE] flex items-center justify-center text-[#7C3AED] shrink-0">
                    <Wallet className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                  </div>
                </div>

                <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
                  <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                    ${currentBalance}
                  </span>
                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-[#F5F3FF] text-[#7C3AED] border border-[#EDE9FE]">
                    {currencyCode}
                  </span>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] sakura-divider flex items-center justify-between gap-1 text-[11px]">
                <Link
                  href={user?.role === 'ADMIN' ? '/admin/resellers' : '/funding'}
                  className="text-[#7C3AED] hover:text-[#6D28D9] font-bold inline-flex items-center gap-0.5 transition"
                >
                  <span>{user?.role === 'ADMIN' ? 'គ្រប់គ្រង Resellers' : '+ បញ្ចូលប្រាក់'}</span>
                  <ChevronRight className="w-3 h-3" />
                </Link>
                <span className="font-num text-[10px] sm:text-[11px] font-semibold text-[#85839A] sakura-text-muted truncate">
                  {user?.role === 'ADMIN' ? 'Resellers ទាំងអស់' : `គណនី (${currencyCode})`}
                </span>
              </div>
            </div>

            {/* Card 2: Total Orders */}
            <div className="sakura-card bg-white border border-[#EDE9FE] rounded-[22px] p-4 sm:p-5 shadow-[0_6px_24px_-6px_rgba(30,27,75,0.05),inset_0_1px_0_rgba(255,255,255,0.9)] hover:shadow-[0_12px_30px_-8px_rgba(59,130,246,0.12)] hover:border-[#DDD6FE] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-[13px] font-bold text-[#85839A] sakura-text-muted leading-snug">
                    បញ្ជាទិញសរុប (Total Orders)
                  </span>
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-blue-50 border border-blue-100 flex items-center justify-center text-[#3B82F6] shrink-0">
                    <ShoppingBag className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                  </div>
                </div>

                <div className="mt-2.5 flex items-baseline gap-1.5">
                  <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                    {metrics.totalOrders.toLocaleString()}
                  </span>
                  <span className="text-[10px] font-bold text-[#85839A] sakura-text-muted">
                    orders
                  </span>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] sakura-divider flex items-center justify-between gap-1 text-[11px]">
                <span className="text-[#85839A] sakura-text-muted font-medium">ថ្ងៃនេះ (Today)៖</span>
                <span className="font-num font-extrabold text-[#3B82F6]">
                  +{metrics.todayOrders.toLocaleString()} orders
                </span>
              </div>
            </div>

            {/* Card 3: Total Spent */}
            <div className="sakura-card bg-white border border-[#EDE9FE] rounded-[22px] p-4 sm:p-5 shadow-[0_6px_24px_-6px_rgba(30,27,75,0.05),inset_0_1px_0_rgba(255,255,255,0.9)] hover:shadow-[0_12px_30px_-8px_rgba(16,185,129,0.12)] hover:border-[#DDD6FE] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-[13px] font-bold text-[#85839A] sakura-text-muted leading-snug">
                    ចំណាយសរុប (Total Spent)
                  </span>
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-emerald-50 border border-emerald-100 flex items-center justify-center text-[#10B981] shrink-0">
                    <TrendingUp className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                  </div>
                </div>

                <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
                  <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                    ${parseFloat(metrics.totalSpent || '0.00').toFixed(2)}
                  </span>
                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-50 text-[#10B981]">
                    {currencyCode}
                  </span>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] sakura-divider flex items-center justify-between gap-1 text-[11px]">
                <span className="text-[#85839A] sakura-text-muted font-medium">ថ្ងៃនេះ (Today)៖</span>
                <span className="font-num font-extrabold text-[#10B981]">
                  ${parseFloat(metrics.todaySpent || '0.00').toFixed(2)}
                </span>
              </div>
            </div>

            {/* Card 4: Failed Orders */}
            <div className="sakura-card bg-white border border-[#EDE9FE] rounded-[22px] p-4 sm:p-5 shadow-[0_6px_24px_-6px_rgba(30,27,75,0.05),inset_0_1px_0_rgba(255,255,255,0.9)] hover:shadow-[0_12px_30px_-8px_rgba(239,68,68,0.12)] hover:border-red-200 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-[13px] font-bold text-[#85839A] sakura-text-muted leading-snug">
                    បរាជ័យសរុប (Failed Orders)
                  </span>
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-red-50 border border-red-100 flex items-center justify-center text-[#EF4444] shrink-0">
                    <XCircle className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                  </div>
                </div>

                <div className="mt-2.5 flex items-baseline gap-1.5">
                  <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#EF4444] tracking-tight">
                    {metrics.failedOrders.toLocaleString()}
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-red-50 text-[#EF4444]">
                    Refunded
                  </span>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] sakura-divider flex items-center justify-between gap-1 text-[11px]">
                <span className="text-[#85839A] sakura-text-muted font-medium">បរាជ័យថ្ងៃនេះ៖</span>
                <span className="font-num font-bold text-[#EF4444]">
                  {(metrics.todayFailedOrders || 0).toLocaleString()} orders
                </span>
              </div>
            </div>

            {/* Card 5: Today Orders */}
            <div className="sakura-card bg-white border border-[#EDE9FE] rounded-[22px] p-4 sm:p-5 shadow-[0_6px_24px_-6px_rgba(30,27,75,0.05),inset_0_1px_0_rgba(255,255,255,0.9)] hover:shadow-[0_12px_30px_-8px_rgba(124,58,237,0.12)] hover:border-[#DDD6FE] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-[13px] font-bold text-[#85839A] sakura-text-muted leading-snug">
                    {user?.role === 'ADMIN'
                      ? 'បញ្ជាទិញថ្ងៃនេះសរុប (Today Orders)'
                      : 'បញ្ជាទិញថ្ងៃនេះ (Today Orders)'}
                  </span>
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-[#FAF5FF] border border-[#F3E8FF] flex items-center justify-center text-[#C084FC] shrink-0">
                    <Calendar className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                  </div>
                </div>

                <div className="mt-2.5 flex items-baseline gap-1.5">
                  <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                    {metrics.todayOrders.toLocaleString()}
                  </span>
                  <span className="text-[10px] font-bold text-[#7C3AED] bg-[#F5F3FF] px-1.5 py-0.5 rounded-md">
                    UTC+7
                  </span>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] sakura-divider flex items-center justify-between gap-1 text-[11px]">
                <span className="text-[#85839A] sakura-text-muted font-medium">ជោគជ័យថ្ងៃនេះ៖</span>
                <span className="font-num font-bold text-[#10B981]">
                  {(metrics.todaySuccessOrders || 0).toLocaleString()} ជោគជ័យ
                </span>
              </div>
            </div>

            {/* Card 6: Today Spent */}
            <div className="sakura-card bg-white border border-[#EDE9FE] rounded-[22px] p-4 sm:p-5 shadow-[0_6px_24px_-6px_rgba(30,27,75,0.05),inset_0_1px_0_rgba(255,255,255,0.9)] hover:shadow-[0_12px_30px_-8px_rgba(16,185,129,0.12)] hover:border-[#DDD6FE] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-[13px] font-bold text-[#85839A] sakura-text-muted leading-snug">
                    {user?.role === 'ADMIN'
                      ? 'ចំណាយថ្ងៃនេះសរុប (Today Spent)'
                      : 'ចំណាយថ្ងៃនេះ (Today Spent)'}
                  </span>
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-emerald-50 border border-emerald-100 flex items-center justify-center text-[#10B981] shrink-0">
                    <DollarSign className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                  </div>
                </div>

                <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
                  <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#10B981] tracking-tight">
                    ${parseFloat(metrics.todaySpent || '0.00').toFixed(2)}
                  </span>
                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-50 text-[#10B981]">
                    {currencyCode}
                  </span>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] sakura-divider flex items-center justify-between gap-1 text-[11px]">
                <span className="text-[#85839A] sakura-text-muted font-medium">គិតចាប់ពីម៉ោង៖</span>
                <span className="font-num font-bold text-[#1E1B4B] sakura-text-main">
                  00:00 AM
                </span>
              </div>
            </div>

            {/* Card 7: Success Orders */}
            <div className="sakura-card bg-white border border-[#EDE9FE] rounded-[22px] p-4 sm:p-5 shadow-[0_6px_24px_-6px_rgba(30,27,75,0.05),inset_0_1px_0_rgba(255,255,255,0.9)] hover:shadow-[0_12px_30px_-8px_rgba(16,185,129,0.12)] hover:border-emerald-200 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-[13px] font-bold text-[#85839A] sakura-text-muted leading-snug">
                    ជោគជ័យសរុប (Success Orders)
                  </span>
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-emerald-50 border border-emerald-100 flex items-center justify-center text-[#10B981] shrink-0">
                    <CheckCircle2 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                  </div>
                </div>

                <div className="mt-2.5 flex items-baseline gap-1.5">
                  <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#10B981] tracking-tight">
                    {metrics.successfulOrders.toLocaleString()}
                  </span>
                  <span className="font-num text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-50 text-[#10B981]">
                    {successRate}%
                  </span>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] sakura-divider flex items-center justify-between gap-1 text-[11px]">
                <span className="text-[#85839A] sakura-text-muted font-medium">ស្ថានភាព៖</span>
                <span className="font-bold text-[#10B981]">បញ្ចូលពេជ្ររួចរាល់</span>
              </div>
            </div>

            {/* Card 8: Pending Orders */}
            <div className="sakura-card bg-white border border-[#EDE9FE] rounded-[22px] p-4 sm:p-5 shadow-[0_6px_24px_-6px_rgba(30,27,75,0.05),inset_0_1px_0_rgba(255,255,255,0.9)] hover:shadow-[0_12px_30px_-8px_rgba(245,158,11,0.12)] hover:border-amber-200 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-[13px] font-bold text-[#85839A] sakura-text-muted leading-snug">
                    {user?.role === 'ADMIN'
                      ? 'កំពុងដំណើរការសរុប (Pending)'
                      : 'កំពុងដំណើរការ (Pending)'}
                  </span>
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-amber-50 border border-amber-100 flex items-center justify-center text-[#F59E0B] shrink-0">
                    <Clock className={`w-4 h-4 sm:w-[18px] sm:h-[18px] ${metrics.pendingOrders > 0 ? 'animate-pulse' : ''}`} />
                  </div>
                </div>

                <div className="mt-2.5 flex items-baseline gap-1.5">
                  <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#F59E0B] tracking-tight">
                    {metrics.pendingOrders.toLocaleString()}
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-50 text-[#F59E0B]">
                    Processing
                  </span>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] sakura-divider flex items-center justify-between gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={handleSyncOrders}
                  disabled={syncingOrders}
                  className="text-[#7C3AED] hover:text-[#6D28D9] font-bold inline-flex items-center gap-1 transition disabled:opacity-60"
                >
                  <RotateCw className={`w-3 h-3 ${syncingOrders ? 'animate-spin' : ''}`} />
                  <span>Sync Status</span>
                </button>
                <span className="font-num text-[10px] font-medium text-[#85839A] sakura-text-muted">
                  Auto 10s
                </span>
              </div>
            </div>
          </section>

          {/* 3. Interactive Orders & Spend Analytics Chart (FrozenYuki Inspired) */}
          <section
            id="analytics"
            ref={analyticsSectionRef}
            className="sakura-card scroll-mt-20 bg-white border border-[#EDE9FE] rounded-[24px] p-4 sm:p-6 shadow-[0_10px_35px_-10px_rgba(30,27,75,0.06)] relative overflow-hidden"
          >
            {/* Header & Period Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 pb-4 border-b border-[#EDE9FE] sakura-divider">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[14px] bg-[#F5F3FF] border border-[#EDE9FE] flex items-center justify-center text-[#7C3AED] shrink-0">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm sm:text-base font-extrabold text-[#1E1B4B] sakura-text-main">
                      ស្ថិតិការបញ្ជាទិញ និងការចំណាយ (Orders & Spend Analytics)
                    </h2>
                    <span className="font-num text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F5F3FF] text-[#7C3AED] border border-[#DDD6FE]">
                      {chartDays} ថ្ងៃចុងក្រោយ
                    </span>
                  </div>
                  <p className="text-[11px] text-[#85839A] sakura-text-muted mt-0.5">
                    របាយការណ៍ប្រចាំថ្ងៃតាមម៉ោងកម្ពុជា (Asia/Phnom_Penh • UTC+7)
                  </p>
                </div>
              </div>

              {/* Date-Range Selector (7D / 14D / 30D) */}
              <div className="flex items-center justify-between sm:justify-end gap-2">
                <div className="sakura-subcard inline-flex items-center bg-[#F8F7FF] p-1 rounded-2xl border border-[#EDE9FE]">
                  {([7, 14, 30] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setActivePointIndex(null);
                        setChartDays(d);
                      }}
                      className={`font-num px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        chartDays === d
                          ? 'bg-[#7C3AED] text-white shadow-[0_2px_10px_rgba(124,58,237,0.28)]'
                          : 'text-[#85839A] hover:text-[#1E1B4B]'
                      }`}
                    >
                      {d} ថ្ងៃ
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Legend & Period Summary Strip */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div className="inline-flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-[5px] bg-[#3B82F6] inline-block shadow-sm shadow-blue-500/30" />
                  <span className="font-semibold text-[#1E1B4B] sakura-text-main">
                    ចំនួនបញ្ជាទិញប្រចាំថ្ងៃ (Daily Orders)
                  </span>
                </div>
                <div className="inline-flex items-center gap-2">
                  <span className="w-3.5 h-1.5 rounded-full bg-[#10B981] inline-block ring-2 ring-emerald-500/20" />
                  <span className="font-semibold text-[#1E1B4B] sakura-text-main">
                    ចំណាយប្រចាំថ្ងៃ (Daily Spend USD)
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <div className="sakura-subcard px-3 py-1.5 rounded-xl bg-[#F8F7FF] border border-[#EDE9FE] flex items-center gap-1.5">
                  <span className="text-[#85839A] sakura-text-muted">សរុប {chartDays} ថ្ងៃ៖</span>
                  <span className="font-num font-extrabold text-[#3B82F6]">
                    {periodTotalOrders} orders
                  </span>
                </div>
                <div className="sakura-subcard px-3 py-1.5 rounded-xl bg-[#F8F7FF] border border-[#EDE9FE] flex items-center gap-1.5">
                  <span className="text-[#85839A] sakura-text-muted">ចំណាយ៖</span>
                  <span className="font-num font-extrabold text-[#10B981]">
                    ${periodTotalSpent}
                  </span>
                </div>
              </div>
            </div>

            {/* Active Day Tooltip Banner (Mobile & Desktop Interactive Readout) */}
            <div className="mt-3 min-h-[42px] flex items-center">
              {activePoint ? (
                <div className="w-full px-3.5 py-2 rounded-2xl bg-gradient-to-r from-[#F5F3FF] via-white to-emerald-50/60 border border-[#DDD6FE] flex flex-wrap items-center justify-between gap-2 text-xs animate-in fade-in duration-150">
                  <div className="flex items-center gap-2">
                    <span className="font-num font-extrabold text-[#7C3AED] bg-white px-2.5 py-0.5 rounded-lg border border-[#EDE9FE]">
                      {activePoint.label} ({activePoint.date})
                    </span>
                    <span className="font-num font-bold text-[#3B82F6]">
                      • {activePoint.orders} បញ្ជាទិញ
                    </span>
                    <span className="font-num font-extrabold text-[#10B981]">
                      • ចំណាយ ${activePoint.spent.toFixed(2)} USD
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="font-num text-[#10B981] font-bold">
                      ✓ {activePoint.successOrders} ជោគជ័យ
                    </span>
                    {activePoint.failedOrders > 0 && (
                      <span className="font-num text-[#EF4444] font-bold">
                        ✕ {activePoint.failedOrders} បរាជ័យ
                      </span>
                    )}
                    {activePoint.pendingOrders > 0 && (
                      <span className="font-num text-[#F59E0B] font-bold">
                        ⏳ {activePoint.pendingOrders} រង់ចាំ
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-[#85839A] sakura-text-muted">
                  💡 ដាក់ Mouse ពីលើ ឬចុចលើរបារថ្ងៃណាមួយដើម្បីមើលព័ត៌មានលម្អិតប្រចាំថ្ងៃ (Hover or tap any bar for daily details)
                </p>
              )}
            </div>

            {/* Responsive Dual-Axis SVG Chart (Blue Bars = Daily Orders, Green Line = Daily Spend) */}
            <div className="mt-2 relative w-full overflow-x-auto">
              <div className="min-w-[540px] sm:min-w-0 w-full">
                <svg
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  className="w-full h-56 sm:h-64 select-none overflow-visible"
                  onMouseLeave={() => setActivePointIndex(null)}
                >
                  <defs>
                    <linearGradient id="orderBarGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.92" />
                      <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.68" />
                    </linearGradient>
                    <linearGradient id="orderBarActiveGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563EB" stopOpacity="1" />
                      <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.88" />
                    </linearGradient>
                    <linearGradient id="spendAreaGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Grid Lines + Left Y-Axis Labels (Orders) + Right Y-Axis Labels (Spend $) */}
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                    const y = padTop + plotHeight - ratio * plotHeight;
                    const orderTick = Math.round(ratio * maxOrders);
                    const spendTick = (ratio * maxSpent).toFixed(ratio * maxSpent >= 10 ? 0 : 2);
                    return (
                      <g key={idx}>
                        <line
                          x1={padLeft}
                          y1={y}
                          x2={svgWidth - padRight}
                          y2={y}
                          stroke="#EDE9FE"
                          strokeDasharray={ratio === 0 ? undefined : '4 4'}
                          strokeWidth={ratio === 0 ? 1.5 : 1}
                        />
                        {/* Left Y-Axis: Orders Count */}
                        <text
                          x={padLeft - 8}
                          y={y + 4}
                          textAnchor="end"
                          className="fill-[#3B82F6] text-[10px] font-bold"
                        >
                          {orderTick}
                        </text>
                        {/* Right Y-Axis: Spend USD */}
                        <text
                          x={svgWidth - padRight + 8}
                          y={y + 4}
                          textAnchor="start"
                          className="fill-[#10B981] text-[10px] font-bold"
                        >
                          ${spendTick}
                        </text>
                      </g>
                    );
                  })}

                  {/* Blue Bars: Daily Orders */}
                  {chartPoints.map((pt) => {
                    const isHovered = activePointIndex === pt.idx;
                    const visibleBarH = pt.orders > 0 ? Math.max(6, pt.barH) : 2;
                    const visibleBarY = padTop + plotHeight - visibleBarH;

                    return (
                      <g key={`bar-${pt.date}`}>
                        {/* Hover column highlight */}
                        {isHovered && (
                          <rect
                            x={pt.cx - stepX / 2 + 2}
                            y={padTop}
                            width={stepX - 4}
                            height={plotHeight}
                            rx={8}
                            fill="#F5F3FF"
                            opacity={0.75}
                          />
                        )}

                        <rect
                          x={pt.cx - barWidth / 2}
                          y={visibleBarY}
                          width={barWidth}
                          height={visibleBarH}
                          rx={6}
                          fill={
                            pt.orders === 0
                              ? '#E2E8F0'
                              : isHovered
                              ? 'url(#orderBarActiveGradient)'
                              : 'url(#orderBarGradient)'
                          }
                          className="transition-all duration-200"
                        />
                      </g>
                    );
                  })}

                  {/* Green Area & Smooth Line: Daily Spend (USD) */}
                  {areaPath && <path d={areaPath} fill="url(#spendAreaGradient)" />}
                  {linePath && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#10B981"
                      strokeWidth={2.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Green Data Points & Interactive Hit Columns */}
                  {chartPoints.map((pt) => {
                    const isHovered = activePointIndex === pt.idx;
                    const showXLabel =
                      chartDays <= 14 || pt.idx % 2 === 0 || pt.idx === chartPoints.length - 1;

                    return (
                      <g key={`pt-${pt.date}`}>
                        <circle
                          cx={pt.cx}
                          cy={pt.lineY}
                          r={isHovered ? 5.5 : 3.5}
                          fill="#FFFFFF"
                          stroke="#10B981"
                          strokeWidth={isHovered ? 3 : 2.2}
                          className="transition-all duration-150"
                        />

                        {/* X-Axis Date Label */}
                        {showXLabel && (
                          <text
                            x={pt.cx}
                            y={svgHeight - 12}
                            textAnchor="middle"
                            className={`text-[10px] font-semibold ${
                              isHovered ? 'fill-[#7C3AED] font-extrabold' : 'fill-[#85839A]'
                            }`}
                          >
                            {pt.shortLabel}
                          </text>
                        )}

                        {/* Floating SVG Tooltip Card on Hover/Tap */}
                        {isHovered && (
                          <g
                            transform={`translate(${Math.min(
                              svgWidth - 165,
                              Math.max(padLeft, pt.cx - 72),
                            )}, ${Math.max(4, Math.min(pt.barY, pt.lineY) - 56)})`}
                          >
                            <rect
                              x={0}
                              y={0}
                              width={145}
                              height={46}
                              rx={10}
                              fill="#1E1B4B"
                              opacity={0.94}
                            />
                            <text x={10} y={16} className="fill-white text-[10px] font-bold">
                              {pt.label} ({pt.date.slice(5)})
                            </text>
                            <text x={10} y={34} className="fill-[#60A5FA] text-[10px] font-bold">
                              {pt.orders} Orders
                            </text>
                            <text
                              x={135}
                              y={34}
                              textAnchor="end"
                              className="fill-[#34D399] text-[10px] font-extrabold"
                            >
                              ${pt.spent.toFixed(2)}
                            </text>
                          </g>
                        )}

                        {/* Invisible Full-Height Hit Target for Smooth Hover & Mobile Tap */}
                        <rect
                          x={pt.cx - stepX / 2}
                          y={padTop}
                          width={stepX}
                          height={plotHeight + padBottom}
                          fill="transparent"
                          className="cursor-pointer"
                          onMouseEnter={() => setActivePointIndex(pt.idx)}
                          onClick={() =>
                            setActivePointIndex((prev) => (prev === pt.idx ? null : pt.idx))
                          }
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </section>
        </main>
      </div>
    </AuthGuard>
  );
}
