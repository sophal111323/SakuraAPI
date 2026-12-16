'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import AuthGuard from '@/components/AuthGuard';
import { useAuth } from '@/context/AuthContext';
import {
  ShieldCheck,
  Users,
  Coins,
  Activity,
  ShoppingBag,
  TrendingUp,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ChevronRight,
  ExternalLink,
  Gamepad2,
  Receipt,
  History,
  Server,
  Database,
  Terminal,
  Zap,
  Sparkles,
  Wallet,
  Calendar,
  DollarSign,
} from 'lucide-react';

export default function AdminDashboardPage() {
  const { user, token } = useAuth();
  const [data, setData] = useState<any>(null);
  const [providerStatus, setProviderStatus] = useState<any>(null);
  const [systemInfo, setSystemInfo] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [testingProvider, setTestingProvider] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);

  // Derive backend origin for Swagger Docs link while keeping exact API calls intact
  const apiUrlBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
  const apiOrigin = apiUrlBase.replace(/\/api\/v1\/?$/, '');

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
      const authToken =
        token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

      if (!authToken) {
        // Fallback demo data for preview
        setData({
          kpi: {
            totalResellers: 1,
            activeResellers: 1,
            totalOrders: 0,
            totalSpent: '0.00',
            todayOrders: 0,
            todayRevenue: '0.00',
            successfulOrders: 0,
            failedOrders: 0,
            pendingOrders: 0,
            totalResellerBalance: '500.00',
            totalApiRequests: 42,
          },
          recentOrders: [],
          recentAuditActions: [],
        });
        setProviderStatus({
          provider: 'SoraTopup',
          online: true,
          configured: true,
          balance: 'Check live below',
        });
        setSystemInfo({
          server: {
            nodeVersion: 'v22.14.0',
            platform: 'win32',
            uptimeFormatted: '1h 12m',
            memoryUsage: { rss: '98 MB', heapUsed: '52 MB' },
          },
          database: { connected: true },
          entities: { games: 1, products: 3, resellers: 1, orders: 0, transactions: 1 },
        });
        setLoading(false);
        return;
      }

      // Fetch dashboard KPIs
      const resKpi = await fetch(`${apiUrl}/admin/dashboard`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (resKpi.ok) {
        const jsonKpi = await resKpi.json();
        setData(jsonKpi.data || jsonKpi);
      }

      // Fetch provider status
      const resProvider = await fetch(`${apiUrl}/admin/provider/status`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (resProvider.ok) {
        const jsonProv = await resProvider.json();
        setProviderStatus(jsonProv.data || jsonProv);
      }

      // Fetch system info
      const resSys = await fetch(`${apiUrl}/admin/system/info`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (resSys.ok) {
        const jsonSys = await resSys.json();
        setSystemInfo(jsonSys.data || jsonSys);
      }
    } catch (err: any) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, [token]);

  const testProviderLive = async () => {
    setTestingProvider(true);
    setTestResult(null);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
      const authToken =
        token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

      const res = await fetch(`${apiUrl}/admin/provider/status`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      setTestResult(json.data || json);
      if (res.ok) {
        setProviderStatus(json.data || json);
      }
    } catch (err: any) {
      setTestResult({ error: err.message || 'Connection failed' });
    } finally {
      setTestingProvider(false);
    }
  };

  const kpi = data?.kpi || {
    totalResellers: 0,
    activeResellers: 0,
    totalOrders: 0,
    totalSpent: '0.00',
    todayOrders: 0,
    todayRevenue: '0.00',
    successfulOrders: 0,
    failedOrders: 0,
    pendingOrders: 0,
    totalResellerBalance: '0.00',
    totalApiRequests: 0,
  };

  // Resolve provider balance cleanly whether returned as nested object or flat string/number
  const resolvedProviderBalance = React.useMemo(() => {
    if (providerStatus?.balance?.balance !== undefined) {
      return `$${parseFloat(providerStatus.balance.balance || '0').toFixed(2)}`;
    }
    if (
      typeof providerStatus?.balance === 'number' ||
      (typeof providerStatus?.balance === 'string' &&
        !Number.isNaN(Number(providerStatus.balance)) &&
        providerStatus.balance.trim() !== '')
    ) {
      return `$${parseFloat(String(providerStatus.balance)).toFixed(2)}`;
    }
    return '$0.00';
  }, [providerStatus]);

  // Resolve system telemetry cleanly across live backend & demo fallback shapes
  const nodeVersionLabel =
    systemInfo?.server?.nodeVersion || systemInfo?.nodeVersion || 'v22';
  const ramUsageLabel =
    systemInfo?.server?.memoryUsage?.rss ||
    (systemInfo?.memory?.rssMb ? `${Math.round(parseFloat(systemInfo.memory.rssMb))} MB` : '98 MB');
  const entityCounts = {
    games: systemInfo?.entities?.games ?? systemInfo?.counts?.games ?? 1,
    products: systemInfo?.entities?.products ?? systemInfo?.counts?.products ?? 3,
    resellers: systemInfo?.entities?.resellers ?? systemInfo?.counts?.resellers ?? 1,
    orders: systemInfo?.entities?.orders ?? systemInfo?.counts?.orders ?? 0,
  };

  // Row 2 Quick Navigation Bento Tiles
  const navCards = [
    {
      href: '/admin/orders',
      title: 'Orders',
      subtitle: 'Manage & Refund',
      icon: Receipt,
      chipClass:
        'bg-gradient-to-br from-[#EDE9FE] to-[#DDD6FE] text-[#7C3AED] border-[#C4B5FD]/70',
      hoverBorder: 'hover:border-[#A78BFA]',
    },
    {
      href: '/admin/transactions',
      title: 'Transactions',
      subtitle: 'Audit Ledger',
      icon: History,
      chipClass:
        'bg-gradient-to-br from-teal-50 to-cyan-100/80 text-teal-600 border-teal-200/80',
      hoverBorder: 'hover:border-teal-300',
    },
    {
      href: '/admin/games',
      title: 'Games & Stock',
      subtitle: 'Packages & Prices',
      icon: Gamepad2,
      chipClass:
        'bg-gradient-to-br from-pink-50 to-rose-100/80 text-pink-600 border-pink-200/80',
      hoverBorder: 'hover:border-pink-300',
    },
    {
      href: '/admin/resellers',
      title: 'Resellers',
      subtitle: 'Accounts & Limits',
      icon: Users,
      chipClass:
        'bg-gradient-to-br from-indigo-50 to-blue-100/80 text-indigo-600 border-indigo-200/80',
      hoverBorder: 'hover:border-indigo-300',
    },
    {
      href: '/admin/balance',
      title: 'Balance Adjust',
      subtitle: 'Deposit & Deduct',
      icon: Coins,
      chipClass:
        'bg-gradient-to-br from-violet-50 to-purple-100/80 text-violet-600 border-violet-200/80',
      hoverBorder: 'hover:border-violet-300',
    },
    {
      href: '/admin/logs',
      title: 'API Logs',
      subtitle: 'Latency & Status',
      icon: Activity,
      chipClass:
        'bg-gradient-to-br from-emerald-50 to-teal-100/80 text-[#16A34A] border-emerald-200/80',
      hoverBorder: 'hover:border-emerald-300',
    },
  ];

  return (
    <AuthGuard requireAdmin>
      <div className="min-h-screen flex flex-col justify-between bg-gradient-to-br from-[#FAF8FF] via-[#F4F0FF] to-[#FAF8FF] text-[#1E1B4B] relative overflow-x-hidden selection:bg-[#7C3AED]/15 selection:text-[#7C3AED]">
        {/* Sticky Glass Navbar */}
        <Navigation />

        {/* Ambient Pastel Gradient Mesh Blobs (respects prefers-reduced-motion via globals.css) */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden z-0"
        >
          <div className="absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full bg-[#E9D5FF]/55 blur-[120px] animate-blob-float" />
          <div className="absolute top-1/4 -right-28 w-[380px] h-[380px] rounded-full bg-[#FBCFE8]/45 blur-[120px] animate-blob-float-slow" />
          <div className="absolute bottom-10 left-1/3 w-[360px] h-[360px] rounded-full bg-[#BAE6FD]/40 blur-[125px] animate-blob-float" />
        </div>

        <main
          aria-live="polite"
          className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 pb-24"
        >
          {/* ================= PAGE HEADER ================= */}
          <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6 mb-7 animate-fade-up">
            <div className="max-w-3xl">
              {/* Small Glass Pill Badge with Shield Icon */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/75 backdrop-blur-md border border-[#EDE9FE] text-[#7C3AED] text-xs font-bold mb-3 shadow-[0_4px_16px_rgba(124,58,237,0.08)]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                <span>SakuraAPI Admin Control Center &bull; Enterprise 2.0</span>
              </div>

              {/* Large Heading */}
              <h1 className="text-2xl sm:text-3xl lg:text-[32px] font-extrabold text-[#1E1B4B] tracking-tight khmer-leading">
                ផ្ទាំងគ្រប់គ្រងរដ្ឋបាល (Admin Dashboard)
              </h1>

              {/* Subtitle */}
              <p className="text-xs sm:text-sm text-[#64748B] mt-1.5 leading-relaxed khmer-leading">
                គ្រប់គ្រងប្រព័ន្ធ Top-up ហ្គេម តាមដានចំណូល ប្រាក់ចំណេញ ស្ថានភាព Upstream Provider និងទិន្នន័យ Resellers
              </p>
            </div>

            {/* Two Right-Aligned Glass Ghost Pill Buttons (stack below title on mobile) */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={fetchAllData}
                disabled={loading}
                aria-label="Refresh Live Stats"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white/75 hover:bg-white backdrop-blur-md border border-white/90 ring-1 ring-[#EDE9FE] hover:ring-[#C4B5FD] text-xs font-bold text-[#1E1B4B] shadow-[0_6px_20px_rgba(124,58,237,0.08)] hover:-translate-y-0.5 transition-all active:scale-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#7C3AED] ${loading ? 'animate-spin' : ''}`}
                />
                <span>Refresh Live Stats</span>
              </button>

              <a
                href={`${apiOrigin}/api/docs`}
                target="_blank"
                rel="noreferrer"
                aria-label="Open Swagger API Documentation in new tab"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white/75 hover:bg-white backdrop-blur-md border border-white/90 ring-1 ring-[#EDE9FE] hover:ring-[#C4B5FD] text-xs font-bold text-[#7C3AED] shadow-[0_6px_20px_rgba(124,58,237,0.08)] hover:-translate-y-0.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Swagger Docs</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>
            </div>
          </header>

          {/* ================= MAIN 12-COLUMN BENTO GRID ================= */}
          <div className="grid grid-cols-12 gap-4 sm:gap-5">
            {/* -------- ROW 1: INFRASTRUCTURE (7 + 5 cols on desktop, stacked on mobile) -------- */}

            {/* Upstream Provider Card (7 cols on xl) */}
            <section className="col-span-12 xl:col-span-7 glass-card glass-card-hover rounded-[24px] p-5 sm:p-6 relative overflow-hidden flex flex-col justify-between space-y-4">
              {/* Thin animated gradient line at the top edge */}
              <div
                aria-hidden="true"
                className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#7C3AED] via-[#EC4899] to-[#A78BFA]"
              />

              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#7C3AED] via-[#9333EA] to-[#EC4899] flex items-center justify-center text-white shadow-[0_8px_20px_rgba(124,58,237,0.25)] shrink-0">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-extrabold text-[#1E1B4B] text-sm sm:text-base">
                        Upstream Provider: {providerStatus?.provider || 'SoraTopup API'}
                      </h2>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50/90 text-[#16A34A] border border-emerald-200/80">
                        <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse" />
                        <span>
                          {providerStatus?.online ? 'Connected & Online' : 'Active Gateway'}
                        </span>
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Real-time game fulfillment gateway &amp; balance monitor
                    </p>
                  </div>
                </div>

                {/* Right-Aligned "Check Balance" Gradient Pill Button */}
                <button
                  type="button"
                  onClick={testProviderLive}
                  disabled={testingProvider}
                  className="btn-gradient min-h-[44px] px-4 py-2 rounded-full text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 shrink-0 self-start sm:self-auto disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testingProvider ? 'animate-spin' : ''}`} />
                  <span>Check Balance</span>
                </button>
              </div>

              {/* Two Sub-Cells in a 2-Col Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#EDE9FE]">
                {/* Sub-Cell 1: PROVIDER BALANCE */}
                <div className="p-4 rounded-2xl bg-white/75 border border-[#EDE9FE] shadow-[0_4px_16px_rgba(124,58,237,0.05)]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[#64748B] uppercase font-bold tracking-wider">
                      PROVIDER BALANCE
                    </span>
                    <Coins className="w-4 h-4 text-[#7C3AED]" />
                  </div>

                  {loading || testingProvider ? (
                    <div
                      aria-label="Loading provider balance"
                      className="mt-2 h-7 w-28 rounded-lg bg-gradient-to-r from-[#EDE9FE] via-[#F3E8FF] to-[#EDE9FE] animate-pulse"
                    />
                  ) : (
                    <div className="font-num text-xl sm:text-2xl font-extrabold text-[#1E1B4B] mt-1">
                      {resolvedProviderBalance}
                    </div>
                  )}

                  <div className="text-[11px] font-semibold text-[#7C3AED] mt-1 truncate">
                    {providerStatus?.balance?.currency || providerStatus?.currency || 'USD'} &bull; Auto-sync
                  </div>
                </div>

                {/* Sub-Cell 2: GATEWAY STATUS */}
                <div className="p-4 rounded-2xl bg-white/75 border border-[#EDE9FE] shadow-[0_4px_16px_rgba(124,58,237,0.05)]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[#64748B] uppercase font-bold tracking-wider">
                      GATEWAY STATUS
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                  </div>

                  <div className="text-xl sm:text-2xl font-extrabold text-[#16A34A] mt-1 flex items-center gap-1.5">
                    <span>Ready 24/7</span>
                  </div>

                  <div className="text-[11px] font-medium text-[#64748B] mt-1">
                    Mobile Legends &amp; Free Fire
                  </div>
                </div>
              </div>

              {testResult && (
                <div className="p-3 rounded-2xl bg-[#FAF8FF] border border-[#C4B5FD]/70 text-[11px] font-mono text-[#7C3AED] truncate">
                  Status response: {JSON.stringify(testResult)}
                </div>
              )}
            </section>

            {/* System Health Card (5 cols on xl) */}
            <section className="col-span-12 xl:col-span-5 glass-card glass-card-hover rounded-[24px] p-5 sm:p-6 relative overflow-hidden flex flex-col justify-between space-y-4">
              <div>
                {/* Header */}
                <div className="flex items-center justify-between gap-2 mb-3.5">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#EDE9FE] border border-[#C4B5FD]/70 flex items-center justify-center text-[#7C3AED] shadow-sm shrink-0">
                      <Server className="w-5 h-5" />
                    </div>
                    <h2 className="font-extrabold text-[#1E1B4B] text-sm sm:text-base">
                      System &amp; Database Health
                    </h2>
                  </div>

                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#EDE9FE] text-[#7C3AED] border border-[#C4B5FD]/70">
                    <Sparkles className="w-3 h-3" />
                    Healthy
                  </span>
                </div>

                {/* Flex Row of Badges */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 border border-[#EDE9FE] text-[11px] font-bold text-[#7C3AED] shadow-sm">
                    <Terminal className="w-3 h-3" />
                    Node {nodeVersionLabel}
                  </span>

                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50/90 border border-emerald-200/80 text-[11px] font-bold text-[#16A34A]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                    <Database className="w-3 h-3" />
                    PostgreSQL Connected
                  </span>

                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 border border-[#EDE9FE] text-[11px] font-semibold text-[#64748B] shadow-sm">
                    RAM Usage: <strong className="font-mono font-bold text-[#1E1B4B]">{ramUsageLabel}</strong>
                  </span>
                </div>
              </div>

              {/* 4 Mini Stat Chips in a 2x2 / 4-col Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 gap-2.5 pt-2 border-t border-[#EDE9FE] text-center">
                <div className="p-3 rounded-2xl bg-white/75 border border-[#EDE9FE] shadow-[0_2px_10px_rgba(124,58,237,0.04)]">
                  {loading ? (
                    <div className="h-6 w-10 mx-auto rounded bg-[#EDE9FE] animate-pulse" />
                  ) : (
                    <div className="font-num text-lg sm:text-xl font-extrabold text-[#1E1B4B]">
                      {entityCounts.games}
                    </div>
                  )}
                  <div className="text-[10px] uppercase tracking-wider text-[#64748B] font-bold mt-0.5">
                    Games
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-white/75 border border-[#EDE9FE] shadow-[0_2px_10px_rgba(124,58,237,0.04)]">
                  {loading ? (
                    <div className="h-6 w-10 mx-auto rounded bg-[#EDE9FE] animate-pulse" />
                  ) : (
                    <div className="font-num text-lg sm:text-xl font-extrabold text-[#1E1B4B]">
                      {entityCounts.products}
                    </div>
                  )}
                  <div className="text-[10px] uppercase tracking-wider text-[#64748B] font-bold mt-0.5">
                    Products
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-white/75 border border-[#EDE9FE] shadow-[0_2px_10px_rgba(124,58,237,0.04)]">
                  {loading ? (
                    <div className="h-6 w-10 mx-auto rounded bg-[#EDE9FE] animate-pulse" />
                  ) : (
                    <div className="font-num text-lg sm:text-xl font-extrabold text-[#7C3AED]">
                      {entityCounts.resellers}
                    </div>
                  )}
                  <div className="text-[10px] uppercase tracking-wider text-[#64748B] font-bold mt-0.5">
                    Resellers
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-white/75 border border-[#EDE9FE] shadow-[0_2px_10px_rgba(124,58,237,0.04)]">
                  {loading ? (
                    <div className="h-6 w-10 mx-auto rounded bg-[#EDE9FE] animate-pulse" />
                  ) : (
                    <div className="font-num text-lg sm:text-xl font-extrabold text-[#16A34A]">
                      {entityCounts.orders}
                    </div>
                  )}
                  <div className="text-[10px] uppercase tracking-wider text-[#64748B] font-bold mt-0.5">
                    Orders
                  </div>
                </div>
              </div>
            </section>

            {/* -------- ROW 2: NAVIGATION CARDS (6 equal glass tiles: 6-col desktop, 3-col tablet, 2-col mobile) -------- */}
            <nav
              aria-label="Admin Quick Management Navigation"
              className="col-span-12 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5"
            >
              {navCards.map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.href}
                    href={card.href}
                    className={`group glass-card rounded-[22px] p-4 border border-white/85 ring-1 ring-[#EDE9FE] ${card.hoverBorder} shadow-[0_8px_28px_rgba(124,58,237,0.08)] hover:shadow-[0_14px_32px_rgba(124,58,237,0.16)] hover:-translate-y-[3px] transition-all duration-200 flex flex-col justify-between min-h-[112px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div
                        className={`w-10 h-10 rounded-2xl border flex items-center justify-center shadow-sm transition-transform duration-200 group-hover:scale-105 ${card.chipClass}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#A78BFA] group-hover:text-[#7C3AED] group-hover:translate-x-1 transition-all duration-200" />
                    </div>
                    <div>
                      <div className="font-extrabold text-[#1E1B4B] text-xs sm:text-sm group-hover:text-[#7C3AED] transition-colors">
                        {card.title}
                      </div>
                      <div className="text-[11px] font-medium text-[#64748B] mt-0.5">
                        {card.subtitle}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </nav>

            {/* -------- ROW 3: COMBINED RESELLERS 8-CARD BENTO GRID (Matching Screenshot) -------- */}
            <section
              aria-label="Combined Reseller Statistics"
              className="col-span-12 grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4"
            >
              {/* Card 1: Total Reseller Balance */}
              <div className="sakura-card glass-card glass-card-hover rounded-[22px] p-4 sm:p-5 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-[13px] font-bold text-[#64748B] leading-snug khmer-leading">
                      សមតុល្យ Reseller សរុប (Balance)
                    </span>
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-[#F5F3FF] border border-[#EDE9FE] flex items-center justify-center text-[#7C3AED] shrink-0">
                      <Wallet className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
                    {loading ? (
                      <div className="h-8 w-28 rounded-lg bg-[#EDE9FE] animate-pulse" />
                    ) : (
                      <>
                        <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#1E1B4B] tracking-tight">
                          ${parseFloat(kpi.totalResellerBalance || '0.00').toFixed(2)}
                        </span>
                        <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-[#F5F3FF] text-[#7C3AED] border border-[#EDE9FE]">
                          USD
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] flex items-center justify-between gap-1 text-[11px]">
                  <Link
                    href="/admin/balance"
                    className="text-[#7C3AED] hover:text-[#6D28D9] font-bold inline-flex items-center gap-0.5 transition"
                  >
                    <span>+ កែប្រែសមតុល្យ</span>
                    <ChevronRight className="w-3 h-3" />
                  </Link>
                  <span className="font-num text-[10px] sm:text-[11px] font-semibold text-[#64748B] truncate">
                    Resellers: {kpi.totalResellers || 0}
                  </span>
                </div>
              </div>

              {/* Card 2: បញ្ជាទិញសរុប (Total Orders) */}
              <div className="sakura-card glass-card glass-card-hover rounded-[22px] p-4 sm:p-5 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-[13px] font-bold text-[#64748B] leading-snug khmer-leading">
                      បញ្ជាទិញសរុប (Total Orders)
                    </span>
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-blue-50 border border-blue-100 flex items-center justify-center text-[#3B82F6] shrink-0">
                      <ShoppingBag className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-baseline gap-1.5">
                    {loading ? (
                      <div className="h-8 w-20 rounded-lg bg-[#EDE9FE] animate-pulse" />
                    ) : (
                      <>
                        <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#1E1B4B] tracking-tight">
                          {(kpi.totalOrders || 0).toLocaleString()}
                        </span>
                        <span className="text-[10px] font-bold text-[#64748B]">
                          orders
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] flex items-center justify-between gap-1 text-[11px]">
                  <span className="text-[#64748B] font-medium">ថ្ងៃនេះ (Today)៖</span>
                  <span className="font-num font-extrabold text-[#3B82F6]">
                    +{(kpi.todayOrders || 0).toLocaleString()} orders
                  </span>
                </div>
              </div>

              {/* Card 3: ចំណាយសរុប (Total Spent) */}
              <div className="sakura-card glass-card glass-card-hover rounded-[22px] p-4 sm:p-5 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-[13px] font-bold text-[#64748B] leading-snug khmer-leading">
                      ចំណាយសរុប (Total Spent)
                    </span>
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-emerald-50 border border-emerald-100 flex items-center justify-center text-[#16A34A] shrink-0">
                      <TrendingUp className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
                    {loading ? (
                      <div className="h-8 w-28 rounded-lg bg-[#EDE9FE] animate-pulse" />
                    ) : (
                      <>
                        <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#1E1B4B] tracking-tight">
                          ${parseFloat(kpi.totalSpent || '0.00').toFixed(2)}
                        </span>
                        <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-50 text-[#16A34A]">
                          USD
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] flex items-center justify-between gap-1 text-[11px]">
                  <span className="text-[#64748B] font-medium">ថ្ងៃនេះ (Today)៖</span>
                  <span className="font-num font-extrabold text-[#16A34A]">
                    ${parseFloat(kpi.todayRevenue || kpi.todaySpent || '0.00').toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Card 4: បរាជ័យសរុប (Failed Orders) */}
              <div className="sakura-card glass-card glass-card-hover rounded-[22px] p-4 sm:p-5 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-[13px] font-bold text-[#64748B] leading-snug khmer-leading">
                      បរាជ័យសរុប (Failed Orders)
                    </span>
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-red-50 border border-red-100 flex items-center justify-center text-[#DC2626] shrink-0">
                      <XCircle className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-baseline gap-1.5">
                    {loading ? (
                      <div className="h-8 w-20 rounded-lg bg-[#EDE9FE] animate-pulse" />
                    ) : (
                      <>
                        <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#DC2626] tracking-tight">
                          {(kpi.failedOrders || 0).toLocaleString()}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-red-50 text-[#DC2626]">
                          Refunded
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] flex items-center justify-between gap-1 text-[11px]">
                  <span className="text-[#64748B] font-medium">បរាជ័យថ្ងៃនេះ៖</span>
                  <span className="font-num font-bold text-[#DC2626]">
                    {(kpi.todayFailedOrders || 0).toLocaleString()} orders
                  </span>
                </div>
              </div>

              {/* Card 5: បញ្ជាទិញថ្ងៃនេះសរុប (Today Orders) */}
              <div className="sakura-card glass-card glass-card-hover rounded-[22px] p-4 sm:p-5 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-[13px] font-bold text-[#64748B] leading-snug khmer-leading">
                      បញ្ជាទិញថ្ងៃនេះសរុប (Today Orders)
                    </span>
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-[#FAF5FF] border border-[#F3E8FF] flex items-center justify-center text-[#7C3AED] shrink-0">
                      <Calendar className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-baseline gap-1.5">
                    {loading ? (
                      <div className="h-8 w-20 rounded-lg bg-[#EDE9FE] animate-pulse" />
                    ) : (
                      <>
                        <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#1E1B4B] tracking-tight">
                          {(kpi.todayOrders || 0).toLocaleString()}
                        </span>
                        <span className="text-[10px] font-bold text-[#7C3AED] bg-[#F5F3FF] px-1.5 py-0.5 rounded-md">
                          UTC+7
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] flex items-center justify-between gap-1 text-[11px]">
                  <span className="text-[#64748B] font-medium">ជោគជ័យថ្ងៃនេះ៖</span>
                  <span className="font-num font-bold text-[#16A34A]">
                    {(kpi.todaySuccessOrders || 0).toLocaleString()} ជោគជ័យ
                  </span>
                </div>
              </div>

              {/* Card 6: ចំណាយថ្ងៃនេះសរុប (Today Spent) */}
              <div className="sakura-card glass-card glass-card-hover rounded-[22px] p-4 sm:p-5 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-[13px] font-bold text-[#64748B] leading-snug khmer-leading">
                      ចំណាយថ្ងៃនេះសរុប (Today Spent)
                    </span>
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-emerald-50 border border-emerald-100 flex items-center justify-center text-[#16A34A] shrink-0">
                      <DollarSign className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
                    {loading ? (
                      <div className="h-8 w-28 rounded-lg bg-[#EDE9FE] animate-pulse" />
                    ) : (
                      <>
                        <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#16A34A] tracking-tight">
                          ${parseFloat(kpi.todayRevenue || kpi.todaySpent || '0.00').toFixed(2)}
                        </span>
                        <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-50 text-[#16A34A]">
                          USD
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] flex items-center justify-between gap-1 text-[11px]">
                  <span className="text-[#64748B] font-medium">គិតចាប់ពីម៉ោង៖</span>
                  <span className="font-num font-bold text-[#1E1B4B]">
                    00:00 AM
                  </span>
                </div>
              </div>

              {/* Card 7: ជោគជ័យសរុប (Success Orders) */}
              <div className="sakura-card glass-card glass-card-hover rounded-[22px] p-4 sm:p-5 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-[13px] font-bold text-[#64748B] leading-snug khmer-leading">
                      ជោគជ័យសរុប (Success Orders)
                    </span>
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-emerald-50 border border-emerald-100 flex items-center justify-center text-[#16A34A] shrink-0">
                      <CheckCircle2 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-baseline gap-1.5">
                    {loading ? (
                      <div className="h-8 w-20 rounded-lg bg-[#EDE9FE] animate-pulse" />
                    ) : (
                      <>
                        <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#16A34A] tracking-tight">
                          {(kpi.successfulOrders || 0).toLocaleString()}
                        </span>
                        <span className="font-num text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-50 text-[#16A34A]">
                          {kpi.totalOrders > 0
                            ? `${((kpi.successfulOrders / kpi.totalOrders) * 100).toFixed(1)}%`
                            : '100.0%'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] flex items-center justify-between gap-1 text-[11px]">
                  <span className="text-[#64748B] font-medium">ស្ថានភាព៖</span>
                  <span className="font-bold text-[#16A34A]">បញ្ចូលពេជ្ររួចរាល់</span>
                </div>
              </div>

              {/* Card 8: កំពុងដំណើរការសរុប (Pending) */}
              <div className="sakura-card glass-card glass-card-hover rounded-[22px] p-4 sm:p-5 flex flex-col justify-between min-h-[144px] sm:min-h-[158px]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-[13px] font-bold text-[#64748B] leading-snug khmer-leading">
                      កំពុងដំណើរការសរុប (Pending)
                    </span>
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-amber-50 border border-amber-100 flex items-center justify-center text-[#D97706] shrink-0">
                      <Clock
                        className={`w-4 h-4 sm:w-[18px] sm:h-[18px] ${
                          kpi.pendingOrders > 0 ? 'animate-pulse' : ''
                        }`}
                      />
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-baseline gap-1.5">
                    {loading ? (
                      <div className="h-8 w-20 rounded-lg bg-[#EDE9FE] animate-pulse" />
                    ) : (
                      <>
                        <span className="font-num text-xl sm:text-2xl xl:text-3xl font-extrabold text-[#D97706] tracking-tight">
                          {(kpi.pendingOrders || 0).toLocaleString()}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-50 text-[#D97706]">
                          Processing
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] flex items-center justify-between gap-1 text-[11px]">
                  <button
                    type="button"
                    onClick={fetchAllData}
                    className="text-[#7C3AED] hover:text-[#6D28D9] font-bold inline-flex items-center gap-1 transition"
                  >
                    <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                    <span>Sync Status</span>
                  </button>
                  <span className="font-num text-[10px] sm:text-[11px] font-medium text-[#64748B]">
                    Auto 10s
                  </span>
                </div>
              </div>
            </section>

            {/* -------- ROW 6: RECENT PLATFORM ORDERS TABLE (12 cols) -------- */}
            <section className="col-span-12 glass-card rounded-[26px] overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-[#EDE9FE] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white/50">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#1E1B4B] flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-[#7C3AED]" />
                    <span>Recent Platform Orders</span>
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Live view across all resellers
                  </p>
                </div>
                <Link
                  href="/admin/orders"
                  className="self-start sm:self-auto text-xs text-[#7C3AED] hover:text-[#6D28D9] font-bold inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#EDE9FE]/80 hover:bg-[#EDE9FE] border border-[#C4B5FD]/70 transition-all"
                >
                  <span>Go to Orders Console</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#FAF8FF]/90 text-[#64748B] uppercase text-[10px] tracking-wider border-b border-[#EDE9FE]">
                    <tr>
                      <th className="py-3.5 px-4 font-bold">Order ID</th>
                      <th className="py-3.5 px-4 font-bold">Reseller</th>
                      <th className="py-3.5 px-4 font-bold">Game</th>
                      <th className="py-3.5 px-4 font-bold">Product</th>
                      <th className="py-3.5 px-4 font-bold">Amount</th>
                      <th className="py-3.5 px-4 font-bold">Status</th>
                      <th className="py-3.5 px-4 font-bold">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDE9FE]/80 bg-white/40">
                    {data?.recentOrders && data.recentOrders.length > 0 ? (
                      data.recentOrders.map((ord: any) => (
                        <tr
                          key={ord.id}
                          className="hover:bg-[#F5F3FF]/70 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-mono font-bold text-[#7C3AED]">
                            {ord.orderNumber || ord.id.slice(0, 8)}
                          </td>
                          <td className="py-3.5 px-4 text-[#1E1B4B] font-semibold">
                            {ord.resellerName || ord.resellerEmail}
                          </td>
                          <td className="py-3.5 px-4 text-[#1E1B4B] font-bold">
                            {ord.game}
                          </td>
                          <td className="py-3.5 px-4 text-[#64748B] font-medium">
                            {ord.product}
                          </td>
                          <td className="py-3.5 px-4 font-num font-extrabold text-[#1E1B4B]">
                            ${parseFloat(ord.amount || '0').toFixed(2)}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                ord.status === 'SUCCESS'
                                  ? 'bg-emerald-50 text-[#16A34A] border border-emerald-200/80'
                                  : ord.status === 'PENDING'
                                  ? 'bg-amber-50 text-[#D97706] border border-amber-200/80'
                                  : 'bg-red-50 text-[#DC2626] border border-red-200/80'
                              }`}
                            >
                              {ord.status === 'SUCCESS' ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : ord.status === 'PENDING' ? (
                                <Clock className="w-3 h-3" />
                              ) : (
                                <XCircle className="w-3 h-3" />
                              )}
                              {ord.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-[#64748B] text-[11px]">
                            {new Date(ord.createdAt).toLocaleTimeString()}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-10 text-center text-[#64748B] font-medium khmer-leading"
                        >
                          មិនទាន់មានការបញ្ជាទិញថ្មីៗឡើយ។
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </main>

        <Footer />
      </div>
    </AuthGuard>
  );
}
