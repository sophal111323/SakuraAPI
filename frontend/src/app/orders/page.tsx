'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Navigation from '@/components/Navigation';
import AuthGuard from '@/components/AuthGuard';
import { useAuth } from '@/context/AuthContext';
import {
  Receipt,
  Search,
  CheckCircle2,
  Clock,
  XCircle,
  Eye,
  X,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  Gamepad2,
  Copy,
  Check,
  ShoppingBag,
  TrendingUp,
  Sparkles,
  AlertCircle,
  Package,
  Calendar,
  ChevronDown,
  SlidersHorizontal,
  Filter,
} from 'lucide-react';

interface OrderItem {
  id: string;
  orderNumber: string;
  resellerOrderId?: string;
  game: string;
  gameCode: string;
  gameIcon?: string;
  product: string;
  productCode: string;
  playerId: string;
  serverId?: string;
  amount: string;
  status: 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
}

const GAME_LOGOS: Record<string, string> = {
  'mobile-legends': '/games/mlbb.svg',
  'free-fire': '/games/freefire.svg',
  'pubg-mobile': '/games/pubg.svg',
  'genshin-impact': '/games/genshin.svg',
  'honor-of-kings': '/games/hok.svg',
  'roblox': '/games/roblox.svg',
};

export default function OrdersPage() {
  const { token } = useAuth();
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [orderDetailLoading, setOrderDetailLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Package Filter State
  const [selectedPackage, setSelectedPackage] = useState<string>('ALL');
  const [availablePackages, setAvailablePackages] = useState<
    Array<{ name: string; code: string; game: string; gameCode?: string }>
  >([]);
  const [isPackageDropdownOpen, setIsPackageDropdownOpen] = useState(false);
  const [packageSearchQuery, setPackageSearchQuery] = useState('');
  const packageDropdownRef = useRef<HTMLDivElement>(null);

  // Date Filter State
  const [dateRange, setDateRange] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [showCustomDate, setShowCustomDate] = useState(false);

  // Filtered Summary for package / date range
  const [filteredMetrics, setFilteredMetrics] = useState<{
    totalOrders?: number;
    successfulOrders?: number;
    totalSpent?: string;
  } | null>(null);

  // KPI Summary State from real reseller metrics
  const [summary, setSummary] = useState({
    totalOrders: 0,
    totalSpent: '0.00',
    successfulOrders: 0,
    pendingOrders: 0,
    failedOrders: 0,
  });

  // Close package dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (packageDropdownRef.current && !packageDropdownRef.current.contains(event.target as Node)) {
        setIsPackageDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getGameIconUrl = (ord: OrderItem) => {
    if (ord.gameIcon && ord.gameIcon.trim()) {
      const url = ord.gameIcon.trim();
      if (url.includes('/api/v1/avatar/games/')) {
        return url.slice(url.indexOf('/api/v1/avatar/games/'));
      }
      if (url.includes('/uploads/games/')) {
        return url.slice(url.indexOf('/uploads/games/'));
      }
      return url;
    }
    return GAME_LOGOS[ord.gameCode] || '/games/freefire.svg';
  };

  const fetchOrdersAndSummary = async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
      const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

      if (!authToken) {
        setOrders([]);
        setTotalOrders(0);
        setTotalPages(1);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const params = new URLSearchParams();
      params.set('page', page.toString());
      params.set('limit', '12');
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      if (selectedPackage !== 'ALL') params.set('product', selectedPackage);
      if (dateRange !== 'all') params.set('dateRange', dateRange);
      if (dateRange === 'custom') {
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
      }

      const [ordersRes, dashRes] = await Promise.all([
        fetch(`${apiUrl}/orders?${params.toString()}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${apiUrl}/reseller/dashboard?days=7`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ]);

      if (ordersRes.ok) {
        const json = await ordersRes.json();
        const data = json.data || json;
        const items = data.items || [];
        setOrders(items);
        setTotalOrders(data.pagination?.total || 0);
        setTotalPages(data.pagination?.totalPages || 1);

        if (data.packages && Array.isArray(data.packages)) {
          setAvailablePackages(data.packages);
        } else if (items.length > 0) {
          // Derive packages from returned items
          setAvailablePackages((prev) => {
            const map = new Map(prev.map((p) => [p.name, p]));
            items.forEach((item: any) => {
              if (item.product && !map.has(item.product)) {
                map.set(item.product, {
                  name: item.product,
                  code: item.productCode || item.product,
                  game: item.game || 'Game',
                  gameCode: item.gameCode,
                });
              }
            });
            return Array.from(map.values());
          });
        }

        if (data.filteredMetrics) {
          setFilteredMetrics(data.filteredMetrics);
        }
      }

      if (dashRes.ok) {
        const dashJson = await dashRes.json();
        const dashData = dashJson.data || dashJson;
        if (dashData?.metrics) {
          setSummary({
            totalOrders: dashData.metrics.totalOrders || 0,
            totalSpent: parseFloat(dashData.metrics.totalSpent || '0').toFixed(2),
            successfulOrders: dashData.metrics.successfulOrders || 0,
            pendingOrders: dashData.metrics.pendingOrders || 0,
            failedOrders: dashData.metrics.failedOrders || 0,
          });
        }
      }
    } catch {
      // Keep existing state on transient error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
      const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);
      if (authToken) {
        await fetch(`${apiUrl}/orders/sync`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      }
    } catch {
      // Ignore sync error
    }
    await fetchOrdersAndSummary(true);
  };

  const openOrderDetail = async (id: string) => {
    setOrderDetailLoading(true);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
      const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

      const res = await fetch(`${apiUrl}/orders/${id}`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (res.ok) {
        const json = await res.json();
        setSelectedOrder(json.data || json);
      }
    } catch {
      // Ignore error
    } finally {
      setOrderDetailLoading(false);
    }
  };

  useEffect(() => {
    fetchOrdersAndSummary();
    const interval = setInterval(() => {
      fetchOrdersAndSummary(true);
    }, 20000);
    return () => clearInterval(interval);
  }, [page, statusFilter, selectedPackage, dateRange, token]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchOrdersAndSummary();
  };

  const handleCopyText = (text: string, key: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const formatTimestamp = (iso: string) => {
    try {
      const d = new Date(iso);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const timePart = d.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      return `${yyyy}-${mm}-${dd} ${timePart}`;
    } catch {
      return iso;
    }
  };

  const avgOrderSpend =
    summary.successfulOrders > 0
      ? (parseFloat(summary.totalSpent) / summary.successfulOrders).toFixed(2)
      : '0.00';

  const successRatePct =
    summary.totalOrders > 0
      ? ((summary.successfulOrders / summary.totalOrders) * 100).toFixed(1)
      : '100.0';

  const filterTabs = [
    { label: 'ទាំងអស់ (All)', value: 'ALL' },
    { label: 'ជោគជ័យ (Success)', value: 'SUCCESS' },
    { label: 'កំពុងដំណើរការ (Pending)', value: 'PENDING' },
    { label: 'បរាជ័យ (Failed)', value: 'FAILED' },
  ];

  const renderStatusPill = (status: OrderItem['status']) => {
    if (status === 'SUCCESS') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#DCFCE7] text-[#10B981] border border-emerald-200/80 shadow-xs">
          <CheckCircle2 className="w-3 h-3 text-[#10B981] shrink-0" />
          <span>ជោគជ័យ</span>
        </span>
      );
    }
    if (status === 'PENDING' || status === 'PROCESSING') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#D97706] border border-amber-200/80 shadow-xs">
          <Clock className="w-3 h-3 text-[#F59E0B] animate-pulse shrink-0" />
          <span>កំពុងដំណើរការ</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#FFE4E6] text-[#F43F5E] border border-rose-200/80 shadow-xs">
        <XCircle className="w-3 h-3 text-[#F43F5E] shrink-0" />
        <span>បរាជ័យ</span>
      </span>
    );
  };

  return (
    <AuthGuard redirectTo="/login">
      <div className="sakura-page-bg min-h-screen bg-[#FAF8FF] text-[#1E1B4B] selection:bg-[#7C3AED] selection:text-white pb-28 relative overflow-x-hidden">
        <Navigation
          pageTitle="ប្រវត្តិបញ្ជាទិញ (Orders)"
          pendingCount={summary.pendingOrders}
        />

        {/* Ambient Pastel Mesh Gradient Background (#F3E8FF, #FCE7F3, #EDE9FE) */}
        <div
          className="fixed inset-0 pointer-events-none z-0"
          style={{
            background: `
              radial-gradient(circle at 12% 8%, rgba(243, 232, 255, 0.85) 0%, transparent 42%),
              radial-gradient(circle at 88% 14%, rgba(252, 231, 243, 0.7) 0%, transparent 40%),
              radial-gradient(circle at 50% 55%, rgba(237, 233, 254, 0.55) 0%, transparent 55%)
            `,
          }}
        />

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 space-y-5 relative z-10">
          {/* 1. Clean Page Header (No Dark Box) */}
          <header className="flex items-center justify-between gap-3 pt-1">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#1E1B4B] sakura-text-main">
                  ការគ្រប់គ្រងការបញ្ជាទិញ (Orders)
                </h1>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#10B981] bg-[#DCFCE7]/90 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-ping" />
                  <span>Live</span>
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-[#64748B] sakura-text-muted mt-0.5 font-medium">
                Track and search your API &amp; Dashboard orders
              </p>
            </div>

            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={loading || refreshing}
              className="sakura-card shrink-0 px-3.5 py-2.5 rounded-2xl bg-white/75 hover:bg-white backdrop-blur-md border border-purple-200/70 text-[#7C3AED] font-bold text-xs shadow-[0_8px_30px_rgba(139,92,246,0.07)] hover:shadow-[0_10px_28px_rgba(124,58,237,0.14)] flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#7C3AED] ${loading || refreshing ? 'animate-spin' : ''}`}
              />
              <span>ទាញយកថ្មី</span>
            </button>
          </header>

          {/* 2. 2x2 Bento KPI Summary Grid (2x2 on Mobile, 4-col on Desktop) */}
          <section
            aria-label="Orders KPI Summary"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3.5"
          >
            {/* KPI 1: Total Orders */}
            <div className="sakura-card rounded-2xl p-4 bg-white/75 backdrop-blur-md border border-purple-200/60 shadow-[0_8px_30px_rgba(139,92,246,0.07),inset_0_1px_0_rgba(255,255,255,0.85)] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#64748B] sakura-text-muted">
                  Total Orders
                </span>
                <div className="w-9 h-9 rounded-[12px] bg-[#EDE9FE] text-[#7C3AED] flex items-center justify-center shrink-0 shadow-xs">
                  <ShoppingBag className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2.5">
                <div className="font-num text-2xl sm:text-[26px] font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight leading-none">
                  {summary.totalOrders.toLocaleString()}
                </div>
                <p className="text-[11px] font-semibold text-[#64748B] sakura-text-muted mt-1.5">
                  All time
                </p>
              </div>
            </div>

            {/* KPI 2: Total Spent */}
            <div className="sakura-card rounded-2xl p-4 bg-white/75 backdrop-blur-md border border-purple-200/60 shadow-[0_8px_30px_rgba(139,92,246,0.07),inset_0_1px_0_rgba(255,255,255,0.85)] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#64748B] sakura-text-muted">
                  Total Spent
                </span>
                <div className="w-9 h-9 rounded-[12px] bg-[#DCFCE7] text-[#10B981] flex items-center justify-center shrink-0 shadow-xs">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2.5">
                <div className="font-num text-2xl sm:text-[26px] font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight leading-none">
                  ${summary.totalSpent}
                </div>
                <p className="font-num text-[11px] font-semibold text-[#10B981] mt-1.5">
                  Avg ${avgOrderSpend}/order
                </p>
              </div>
            </div>

            {/* KPI 3: Success Rate */}
            <div className="sakura-card rounded-2xl p-4 bg-white/75 backdrop-blur-md border border-purple-200/60 shadow-[0_8px_30px_rgba(139,92,246,0.07),inset_0_1px_0_rgba(255,255,255,0.85)] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#64748B] sakura-text-muted">
                  Success Rate
                </span>
                <div className="w-9 h-9 rounded-[12px] bg-[#FCE7F3] text-[#DB2777] flex items-center justify-center shrink-0 shadow-xs">
                  <Sparkles className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2.5">
                <div className="font-num text-2xl sm:text-[26px] font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight leading-none">
                  {successRatePct}%
                </div>
                <p className="font-num text-[11px] font-semibold text-[#64748B] sakura-text-muted mt-1.5">
                  {summary.successfulOrders.toLocaleString()} done
                </p>
              </div>
            </div>

            {/* KPI 4: Pending / Failed */}
            <div className="sakura-card rounded-2xl p-4 bg-white/75 backdrop-blur-md border border-purple-200/60 shadow-[0_8px_30px_rgba(139,92,246,0.07),inset_0_1px_0_rgba(255,255,255,0.85)] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#64748B] sakura-text-muted">
                  Pending / Failed
                </span>
                <div className="w-9 h-9 rounded-[12px] bg-[#FFE4E6] text-[#F43F5E] flex items-center justify-center shrink-0 shadow-xs">
                  <AlertCircle className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2.5">
                <div className="font-num text-2xl sm:text-[26px] font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight leading-none">
                  <span className="text-[#F59E0B]">{summary.pendingOrders}</span>
                  <span className="text-[#CBD5E1] mx-1">/</span>
                  <span className="text-[#F43F5E]">{summary.failedOrders}</span>
                </div>
                <p className="text-[11px] font-semibold text-[#64748B] sakura-text-muted mt-1.5">
                  {summary.pendingOrders > 0 ? 'Processing now' : 'Needs attention'}
                </p>
              </div>
            </div>
          </section>

          {/* 3. Search & Filter Controls */}
          <section className="space-y-3">
            {/* Full-Width Frosted Glass Search Bar */}
            <form onSubmit={handleSearchSubmit} className="relative w-full">
              <Search className="w-4 h-4 text-[#7C3AED] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="ស្វែងរក Order ID, Player ID, ឈ្មោះ..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="sakura-card w-full pl-11 pr-24 py-3.5 rounded-2xl bg-white/75 backdrop-blur-md border border-purple-200/70 text-xs sm:text-sm font-medium text-[#1E1B4B] sakura-text-main placeholder-[#64748B] focus:outline-none focus:border-[#7C3AED] focus:bg-white shadow-[0_8px_30px_rgba(139,92,246,0.06)] transition-all"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                  }}
                  className="absolute right-20 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#1E1B4B]"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                className="absolute right-2 top-1/2 -translate-y-1/2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] hover:from-[#7C3AED] hover:to-[#6D28D9] text-white text-xs font-bold shadow-[0_4px_12px_rgba(124,58,237,0.25)] transition active:scale-95"
              >
                ស្វែងរក
              </button>
            </form>

            {/* Horizontal Scrollable Status Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {filterTabs.map((tab) => {
                const active = statusFilter === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => {
                      setStatusFilter(tab.value);
                      setPage(1);
                    }}
                    className={`px-4 py-2 rounded-2xl text-xs font-bold transition-all whitespace-nowrap active:scale-95 ${
                      active
                        ? 'bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] text-white shadow-[0_6px_20px_rgba(124,58,237,0.28)]'
                        : 'sakura-card bg-white/65 hover:bg-white text-[#64748B] sakura-text-muted hover:text-[#1E1B4B] border border-purple-200/60'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Package & Date Filter Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
              {/* Package Selector Dropdown */}
              <div className="relative shrink-0" ref={packageDropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsPackageDropdownOpen(!isPackageDropdownOpen)}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-bold transition flex items-center justify-between gap-2 shadow-xs border ${
                    selectedPackage !== 'ALL'
                      ? 'bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] text-white border-purple-500 shadow-md shadow-purple-500/20'
                      : 'sakura-card bg-white/80 hover:bg-white text-[#1E1B4B] border-purple-200/70'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate max-w-[220px]">
                    <Package className="w-4 h-4 shrink-0 text-current" />
                    <span className="truncate">
                      {selectedPackage === 'ALL'
                        ? 'កញ្ចប់ទាំងអស់ (All Packages)'
                        : selectedPackage}
                    </span>
                  </div>
                  <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${isPackageDropdownOpen ? 'rotate-180' : ''}`} />
                </button>

                {/* Package Dropdown Menu */}
                {isPackageDropdownOpen && (
                  <div className="absolute top-full left-0 mt-2 z-40 w-72 sm:w-80 bg-white/95 backdrop-blur-2xl border border-purple-200/80 rounded-2xl shadow-2xl overflow-hidden animate-fade-in">
                    <div className="p-2.5 border-b border-purple-100/70 bg-[#FAF8FF]">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          placeholder="ស្វែងរកកញ្ចប់ / Package..."
                          value={packageSearchQuery}
                          onChange={(e) => setPackageSearchQuery(e.target.value)}
                          className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white border border-purple-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-purple-400"
                        />
                      </div>
                    </div>

                    <div className="max-h-64 overflow-y-auto no-scrollbar p-1 divide-y divide-purple-100/40">
                      {/* Option ALL */}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPackage('ALL');
                          setIsPackageDropdownOpen(false);
                          setPage(1);
                        }}
                        className={`w-full text-left p-2.5 rounded-xl text-xs font-bold flex items-center justify-between transition ${
                          selectedPackage === 'ALL'
                            ? 'bg-purple-100/70 text-[#7C3AED]'
                            : 'hover:bg-purple-50 text-[#1E1B4B]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-purple-100 flex items-center justify-center text-purple-600">
                            <ShoppingBag className="w-3.5 h-3.5" />
                          </div>
                          <span>កញ្ចប់ទាំងអស់ (All Packages)</span>
                        </div>
                        {selectedPackage === 'ALL' && <Check className="w-4 h-4 text-purple-600" />}
                      </button>

                      {/* Package Items */}
                      {availablePackages
                        .filter(
                          (p) =>
                            !packageSearchQuery.trim() ||
                            p.name.toLowerCase().includes(packageSearchQuery.toLowerCase()) ||
                            p.game.toLowerCase().includes(packageSearchQuery.toLowerCase())
                        )
                        .map((pkg, idx) => {
                          const isSelected = selectedPackage === pkg.name;
                          return (
                            <button
                              key={`${pkg.name}-${idx}`}
                              type="button"
                              onClick={() => {
                                setSelectedPackage(pkg.name);
                                setIsPackageDropdownOpen(false);
                                setPage(1);
                              }}
                              className={`w-full text-left p-2.5 rounded-xl text-xs flex items-center justify-between transition ${
                                isSelected
                                  ? 'bg-purple-100/70 text-[#7C3AED] font-bold'
                                  : 'hover:bg-purple-50 text-slate-700'
                              }`}
                            >
                              <div className="min-w-0 pr-2">
                                <div className="font-extrabold text-[#1E1B4B] truncate">{pkg.name}</div>
                                <div className="text-[10px] text-purple-600 font-medium truncate">{pkg.game}</div>
                              </div>
                              {isSelected && <Check className="w-4 h-4 text-purple-600 shrink-0" />}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              {/* Date Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                {[
                  { label: 'ទាំងអស់ (All Time)', value: 'all' },
                  { label: 'ថ្ងៃនេះ (Today)', value: 'today' },
                  { label: 'ម្សិលមិញ (Yesterday)', value: 'yesterday' },
                  { label: '៧ថ្ងៃ (7 Days)', value: '7days' },
                  { label: '៣០ថ្ងៃ (30 Days)', value: '30days' },
                  { label: '📅 ជ្រើសរើសថ្ងៃ (Custom)', value: 'custom' },
                ].map((dp) => {
                  const isActive = dateRange === dp.value;
                  return (
                    <button
                      key={dp.value}
                      type="button"
                      onClick={() => {
                        setDateRange(dp.value);
                        if (dp.value === 'custom') {
                          setShowCustomDate(true);
                        } else {
                          setShowCustomDate(false);
                        }
                        setPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap active:scale-95 ${
                        isActive
                          ? 'bg-[#7C3AED] text-white shadow-sm'
                          : 'sakura-card bg-white/70 hover:bg-white text-[#64748B] hover:text-[#1E1B4B] border border-purple-200/50'
                      }`}
                    >
                      {dp.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Date Pickers */}
            {dateRange === 'custom' && showCustomDate && (
              <div className="p-3 rounded-2xl bg-white/80 border border-purple-200/70 shadow-sm flex flex-wrap items-center gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-semibold">ពីថ្ងៃ៖</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl bg-white border border-purple-200 text-xs font-semibold text-slate-800"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-semibold">ដល់ថ្ងៃ៖</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl bg-white border border-purple-200 text-xs font-semibold text-slate-800"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPage(1);
                    fetchOrdersAndSummary();
                  }}
                  className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] text-white text-xs font-bold shadow-xs active:scale-95"
                >
                  អនុវត្ត (Apply)
                </button>
              </div>
            )}

            {/* Filtered Active Metrics Banner */}
            {(selectedPackage !== 'ALL' || dateRange !== 'all') && (
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-purple-500/10 via-pink-500/5 to-purple-500/10 border border-purple-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs animate-fade-in">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-100 text-[#7C3AED] font-extrabold text-[11px]">
                    <Package className="w-3.5 h-3.5" />
                    <span>កញ្ចប់៖ {selectedPackage === 'ALL' ? 'ទាំងអស់' : selectedPackage}</span>
                  </div>
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[11px]">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      {dateRange === 'today'
                        ? 'ថ្ងៃនេះ (Today)'
                        : dateRange === 'yesterday'
                        ? 'ម្សិលមិញ (Yesterday)'
                        : dateRange === '7days'
                        ? '៧ថ្ងៃចុងក្រោយ (7 Days)'
                        : dateRange === '30days'
                        ? '៣០ថ្ងៃចុងក្រោយ (30 Days)'
                        : dateRange === 'custom'
                        ? `${startDate || 'Start'} ~ ${endDate || 'End'}`
                        : 'ទាំងអស់'}
                    </span>
                  </div>
                  <div className="text-[#64748B] font-semibold text-xs ml-1">
                    ➔ សរុប: <span className="font-bold text-[#1E1B4B]">{totalOrders}</span> បញ្ជាទិញ | ចំណាយ: <span className="font-bold text-emerald-700 font-mono">${filteredMetrics?.totalSpent || '0.00'} USD</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedPackage('ALL');
                    setDateRange('all');
                    setStartDate('');
                    setEndDate('');
                    setShowCustomDate(false);
                    setPage(1);
                  }}
                  className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200/80 font-bold text-xs flex items-center gap-1 transition active:scale-95 shadow-2xs"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>សម្អាត Filter</span>
                </button>
              </div>
            )}
          </section>

          {/* 4. Order Item Bento Cards */}
          <section aria-label="Orders List">
            {loading ? (
              <div className="sakura-card rounded-2xl p-12 bg-white/75 backdrop-blur-md border border-purple-200/60 shadow-[0_8px_30px_rgba(139,92,246,0.07)] text-center flex flex-col items-center gap-2.5">
                <RefreshCw className="w-6 h-6 animate-spin text-[#7C3AED]" />
                <span className="text-xs font-bold text-[#64748B] sakura-text-muted">
                  កំពុងទាញយកទិន្នន័យបញ្ជាទិញ...
                </span>
              </div>
            ) : orders.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {orders.map((ord) => {
                  const isOrderCopied = copiedKey === `ord-${ord.id}`;
                  const isUidCopied = copiedKey === `uid-${ord.id}`;

                  return (
                    <div
                      key={ord.id}
                      className="sakura-card rounded-2xl p-4 bg-white/80 backdrop-blur-md border border-purple-200/60 shadow-[0_8px_30px_rgba(139,92,246,0.07),inset_0_1px_0_rgba(255,255,255,0.9)] hover:shadow-[0_14px_34px_rgba(124,58,237,0.13)] hover:border-[#A78BFA] hover:-translate-y-0.5 transition-all duration-200"
                    >
                      {/* Top Row: Monospace Order ID + Copy Button (Left) | Timestamp (Right) */}
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-purple-100/80 sakura-divider">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-num font-mono text-xs font-extrabold text-[#7C3AED] bg-[#F3E8FF]/80 px-2.5 py-1 rounded-xl border border-purple-200/70 truncate">
                            #{ord.orderNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(ord.orderNumber, `ord-${ord.id}`)}
                            title="Copy Order ID"
                            className="p-1.5 rounded-lg bg-[#FAF8FF] hover:bg-[#EDE9FE] border border-purple-200/60 text-[#7C3AED] transition active:scale-90 shrink-0"
                          >
                            {isOrderCopied ? (
                              <Check className="w-3.5 h-3.5 text-[#10B981]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>

                        <span className="font-num text-[11px] font-semibold text-[#64748B] sakura-text-muted shrink-0">
                          {formatTimestamp(ord.createdAt)}
                        </span>
                      </div>

                      {/* Middle Row: Game Icon + Bold Game Title + Package Subtitle (Left) | Bold Price + Status Pill (Right) */}
                      <div className="py-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-2xl p-[2px] bg-gradient-to-tr from-[#8B5CF6]/30 via-[#A78BFA]/30 to-[#F472B6]/30 shrink-0 shadow-xs">
                            <div className="w-full h-full rounded-[14px] bg-[#FAF8FF] flex items-center justify-center overflow-hidden p-0.5">
                              <img
                                src={getGameIconUrl(ord)}
                                alt={ord.game}
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src = '/games/freefire.svg';
                                }}
                                className="w-full h-full object-cover rounded-[12px]"
                              />
                            </div>
                          </div>

                          <div className="min-w-0">
                            <h3 className="text-sm sm:text-[15px] font-extrabold text-[#1E1B4B] sakura-text-main truncate">
                              {ord.game}
                            </h3>
                            <p className="text-xs font-semibold text-[#64748B] sakura-text-muted truncate mt-0.5">
                              {ord.product}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <span className="font-num text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                            ${parseFloat(ord.amount).toFixed(2)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {renderStatusPill(ord.status)}
                          </div>
                          {(ord.status === 'FAILED' || ord.status === 'REFUNDED') && (
                            <span className="text-[10px] font-bold text-[#10B981] bg-[#DCFCE7]/80 px-2 py-0.5 rounded-md border border-emerald-200">
                              ✓ សងប្រាក់វិញរួច
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Bottom Divider Row: Player UID + Copy Button (Left) | Details Button (Right) */}
                      <div className="pt-3 border-t border-purple-100/80 sakura-divider flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[11px] font-bold text-[#64748B] sakura-text-muted shrink-0">
                            Player UID:
                          </span>
                          <span className="font-num font-mono text-xs font-extrabold text-[#1E1B4B] sakura-text-main truncate">
                            {ord.playerId}
                            {ord.serverId ? ` (${ord.serverId})` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(ord.playerId, `uid-${ord.id}`)}
                            title="Copy Player UID"
                            className="p-1 rounded-lg hover:bg-[#EDE9FE] text-[#64748B] hover:text-[#7C3AED] transition active:scale-90 shrink-0"
                          >
                            {isUidCopied ? (
                              <Check className="w-3.5 h-3.5 text-[#10B981]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => openOrderDetail(ord.id)}
                          className="shrink-0 px-3.5 py-1.5 rounded-xl bg-[#F3E8FF]/90 hover:bg-[#7C3AED] text-[#7C3AED] hover:text-white border border-purple-200/80 text-xs font-extrabold transition-all inline-flex items-center gap-1.5 active:scale-95 shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>មើលលម្អិត</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="sakura-card rounded-2xl p-12 bg-white/75 backdrop-blur-md border border-purple-200/60 shadow-[0_8px_30px_rgba(139,92,246,0.07)] text-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-[#EDE9FE] text-[#7C3AED] flex items-center justify-center mx-auto">
                  <Receipt className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-extrabold text-[#1E1B4B] sakura-text-main">
                  មិនមានទិន្នន័យបញ្ជាទិញឡើយ
                </h3>
                <p className="text-xs text-[#64748B] sakura-text-muted">
                  មិនមានប្រតិបត្តិការដែលត្រូវនឹងលក្ខខណ្ឌស្វែងរករបស់អ្នកទេ។
                </p>
              </div>
            )}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="sakura-card mt-4 p-3.5 rounded-2xl bg-white/75 backdrop-blur-md border border-purple-200/60 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex items-center justify-between text-xs font-bold text-[#64748B] sakura-text-muted">
                <div>
                  ទំព័រ <span className="font-num text-[#7C3AED]">{page}</span> នៃ{' '}
                  <span className="font-num text-[#1E1B4B] sakura-text-main">{totalPages}</span>{' '}
                  <span className="font-num text-[11px] font-medium">
                    ({totalOrders.toLocaleString()} orders)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-2 rounded-xl bg-[#FAF8FF] hover:bg-[#EDE9FE] border border-purple-200/70 text-[#1E1B4B] disabled:opacity-40 transition active:scale-95"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-2 rounded-xl bg-[#FAF8FF] hover:bg-[#EDE9FE] border border-purple-200/70 text-[#1E1B4B] disabled:opacity-40 transition active:scale-95"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* 5. Order Details Modal (Soft Glassmorphism + Purple & White Theme) */}
          {(selectedOrder || orderDetailLoading) && (
            <div className="fixed inset-0 z-[1000] bg-[#1E1B4B]/40 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="sakura-card bg-white/95 backdrop-blur-xl border border-purple-200/80 rounded-[24px] w-full max-w-lg shadow-[0_24px_60px_rgba(30,27,75,0.22)] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                {orderDetailLoading && !selectedOrder ? (
                  <div className="p-12 text-center space-y-2.5">
                    <RefreshCw className="w-6 h-6 animate-spin text-[#7C3AED] mx-auto" />
                    <p className="text-xs font-bold text-[#64748B]">កំពុងទាញយកព័ត៌មានលម្អិត...</p>
                  </div>
                ) : (
                  selectedOrder && (
                    <>
                      <div className="p-5 border-b border-[#EDE9FE] sakura-divider flex items-center justify-between bg-[#FAF8FF] sakura-subcard">
                        <div>
                          <h3 className="text-sm font-extrabold text-[#1E1B4B] sakura-text-main flex items-center gap-2">
                            <span>ព័ត៌មានលម្អិត៖</span>
                            <span className="font-num font-mono text-[#7C3AED]">
                              #{selectedOrder.orderNumber}
                            </span>
                          </h3>
                          <p className="text-[11px] text-[#64748B] sakura-text-muted mt-0.5">
                            កំណត់ត្រាផ្លូវការនៃប្រតិបត្តិការ SakuraAPI
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(null)}
                          className="p-1.5 rounded-xl bg-white hover:bg-[#EDE9FE] border border-[#EDE9FE] text-[#64748B] hover:text-[#1E1B4B] transition"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="p-5 space-y-4 text-xs">
                        {/* Status Banner */}
                        <div
                          className={`p-3.5 rounded-2xl border flex items-center justify-between ${
                            selectedOrder.status === 'SUCCESS'
                              ? 'bg-[#DCFCE7]/70 border-emerald-200 text-[#10B981]'
                              : selectedOrder.status === 'PENDING' ||
                                selectedOrder.status === 'PROCESSING'
                              ? 'bg-[#FEF3C7]/70 border-amber-200 text-[#D97706]'
                              : 'bg-[#FFE4E6]/70 border-rose-200 text-[#F43F5E]'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            {selectedOrder.status === 'SUCCESS' && (
                              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                            )}
                            {(selectedOrder.status === 'PENDING' ||
                              selectedOrder.status === 'PROCESSING') && (
                              <Clock className="w-4 h-4 text-[#F59E0B]" />
                            )}
                            {(selectedOrder.status === 'FAILED' ||
                              selectedOrder.status === 'REFUNDED') && (
                              <XCircle className="w-4 h-4 text-[#F43F5E]" />
                            )}
                            <span className="font-extrabold">
                              {selectedOrder.status === 'SUCCESS'
                                ? 'ស្ថានភាព៖ ជោគជ័យ (Success)'
                                : selectedOrder.status === 'PENDING' ||
                                  selectedOrder.status === 'PROCESSING'
                                ? 'ស្ថានភាព៖ កំពុងដំណើរការ (Pending)'
                                : 'ស្ថានភាព៖ បរាជ័យ (Failed)'}
                            </span>
                          </div>
                          <span className="font-num font-extrabold text-[#1E1B4B] text-base">
                            ${parseFloat(selectedOrder.amount).toFixed(2)} USD
                          </span>
                        </div>

                        {selectedOrder.failureReason && (
                          <div className="p-3.5 rounded-2xl bg-[#FFE4E6]/60 border border-rose-200 text-[#F43F5E] text-xs flex items-start gap-2">
                            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                            <div>
                              <strong>មូលហេតុ៖</strong> {selectedOrder.failureReason}
                            </div>
                          </div>
                        )}

                        {(selectedOrder.status === 'FAILED' ||
                          selectedOrder.status === 'REFUNDED') && (
                          <div className="p-3.5 rounded-2xl bg-[#DCFCE7]/60 border border-emerald-200 text-[#10B981] text-xs flex items-center justify-between">
                            <div className="flex items-center gap-2 font-bold">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <div>
                                <div>បានបង្វិលទឹកប្រាក់ជូនវិញរួចរាល់ (Auto Refunded)</div>
                                <div className="text-[10px] text-[#64748B] font-medium mt-0.5">
                                  ទឹកប្រាក់ត្រូវបានបញ្ចូលទៅក្នុងសមតុល្យគណនីរបស់អ្នកវិញដោយស្វ័យប្រវត្តិ
                                </div>
                              </div>
                            </div>
                            <span className="font-num font-extrabold text-[#10B981] text-sm shrink-0">
                              +${parseFloat(selectedOrder.amount).toFixed(2)}
                            </span>
                          </div>
                        )}

                        {/* Metadata Breakdown */}
                        <div className="sakura-subcard bg-[#FAF8FF] rounded-2xl p-4 border border-[#EDE9FE] space-y-2.5">
                          <div className="flex justify-between py-1 border-b border-[#EDE9FE] sakura-divider">
                            <span className="text-[#64748B] font-medium">កូដយោង Reseller Ref៖</span>
                            <span className="font-num font-mono text-[#1E1B4B] sakura-text-main font-bold">
                              {selectedOrder.resellerOrderId || 'N/A'}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-[#EDE9FE] sakura-divider">
                            <span className="text-[#64748B] font-medium">កូដយោង Provider Ref៖</span>
                            <span className="font-num font-mono text-[#7C3AED] font-bold">
                              {selectedOrder.providerOrderId || 'N/A'}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-[#EDE9FE] sakura-divider">
                            <span className="text-[#64748B] font-medium">ហ្គេម (Game)៖</span>
                            <span className="text-[#1E1B4B] sakura-text-main font-extrabold">
                              {selectedOrder.game?.name || selectedOrder.game}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-[#EDE9FE] sakura-divider">
                            <span className="text-[#64748B] font-medium">កញ្ចប់ទំនិញ (Product)៖</span>
                            <span className="text-[#1E1B4B] sakura-text-main font-bold">
                              {selectedOrder.product?.name || selectedOrder.product}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-[#EDE9FE] sakura-divider">
                            <span className="text-[#64748B] font-medium">Player UID៖</span>
                            <span className="font-num font-mono text-[#10B981] font-extrabold">
                              {selectedOrder.playerInfo?.playerId || selectedOrder.playerId}
                            </span>
                          </div>
                          {(selectedOrder.playerInfo?.serverId || selectedOrder.serverId) && (
                            <div className="flex justify-between py-1 border-b border-[#EDE9FE] sakura-divider">
                              <span className="text-[#64748B] font-medium">Zone / Server ID៖</span>
                              <span className="font-num font-mono text-[#7C3AED] font-bold">
                                {selectedOrder.playerInfo?.serverId || selectedOrder.serverId}
                              </span>
                            </div>
                          )}
                          <div className="flex justify-between py-1">
                            <span className="text-[#64748B] font-medium">ពេលវេលាបញ្ជាទិញ៖</span>
                            <span className="font-num text-[#1E1B4B] sakura-text-main font-semibold">
                              {formatTimestamp(selectedOrder.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="p-4 border-t border-[#EDE9FE] sakura-divider bg-[#FAF8FF] sakura-subcard text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(null)}
                          className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] hover:from-[#7C3AED] hover:to-[#6D28D9] text-white text-xs font-extrabold transition shadow-[0_6px_18px_rgba(124,58,237,0.28)] active:scale-95"
                        >
                          បិទផ្ទាំង (Close)
                        </button>
                      </div>
                    </>
                  )
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </AuthGuard>
  );
}
