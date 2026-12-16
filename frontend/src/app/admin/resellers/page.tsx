'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import AuthGuard from '@/components/AuthGuard';
import { useAuth } from '@/context/AuthContext';
import {
  Users,
  Search,
  CheckCircle2,
  Eye,
  RefreshCw,
  X,
  Wallet,
  Sliders,
  PlusCircle,
  MinusCircle,
  Loader2,
  AlertCircle,
  Check,
  Store,
  Ban,
  Clock,
  ChevronLeft,
  ChevronRight,
  BadgeCheck,
} from 'lucide-react';

interface ResellerItem {
  id: string;
  userId: string;
  name: string;
  displayName?: string | null;
  username?: string | null;
  email: string;
  companyName?: string;
  avatarUrl?: string | null;
  avatar_url?: string | null;
  avatarRemoved?: boolean;
  telegram?: string;
  telegramPhotoUrl?: string;
  balance: string;
  currency: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'PENDING';
  pricingTier: string;
  markupPercentage: string;
  fixedMarkup: string;
  ordersCount: number;
  apiKeysCount: number;
  createdAt: string;
}

export default function AdminResellersPage() {
  const { token, refreshProfile } = useAuth();
  const [resellers, setResellers] = useState<ResellerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [statusCounts, setStatusCounts] = useState({
    all: 0,
    active: 0,
    suspended: 0,
  });

  // Track broken avatar images by reseller ID so onerror falls back to gradient initial chip
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});

  // Detail Modal State
  const [selectedReseller, setSelectedReseller] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionProcessing, setActionProcessing] = useState(false);

  // Quick Balance Modal State
  const [balanceModalReseller, setBalanceModalReseller] = useState<ResellerItem | null>(null);
  const [balanceAmount, setBalanceAmount] = useState('20.00');
  const [balanceActionType, setBalanceActionType] = useState<'ADMIN_CREDIT' | 'ADMIN_DEBIT'>(
    'ADMIN_CREDIT',
  );
  const [balanceNote, setBalanceNote] = useState('បញ្ចូលលុយដោយ Admin');
  const [adjustingBalance, setAdjustingBalance] = useState(false);

  // Pricing Form
  const [newMarkupPct, setNewMarkupPct] = useState('5.0');
  const [newFixedMarkup, setNewFixedMarkup] = useState('0.00');

  // Feedback toast
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  const getApiUrl = () => process.env.NEXT_PUBLIC_API_URL || 'https://sakuraapi.lol/api/v1';
  const apiOrigin = useMemo(() => getApiUrl().replace(/\/api\/v1\/?$/, ''), []);
  const getAuthToken = () =>
    token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

  // Resolve Reseller Avatar URL from profile editing (avatar_url / avatarUrl / telegram fallback)
  const resolveAvatarSrc = (r: ResellerItem): string | null => {
    if (brokenAvatars[r.id] || r.avatarRemoved) return null;
    const rawUrl = r.avatar_url || r.avatarUrl || r.telegramPhotoUrl;
    if (rawUrl) {
      if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
        return rawUrl;
      }
      return `${apiOrigin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
    }
    if (r.telegram) {
      const cleanTg = r.telegram.replace(/^@/, '').trim();
      if (cleanTg) return `${getApiUrl()}/avatar/${cleanTg}`;
    }
    return null;
  };

  const fetchResellers = async () => {
    setLoading(true);
    try {
      const authToken = getAuthToken();
      const params = new URLSearchParams();
      params.set('page', page.toString());
      params.set('limit', limit.toString());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());

      const res = await fetch(`${getApiUrl()}/admin/resellers?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (res.ok) {
        const json = await res.json();
        const payload = json.data || json;
        const items: ResellerItem[] = payload.items || [];
        setResellers(items);
        if (payload.pagination) {
          setTotalPages(payload.pagination.totalPages || 1);
          setTotalItems(payload.pagination.total ?? items.length);
        } else {
          setTotalItems(items.length);
        }
        if (payload.counts) {
          setStatusCounts(payload.counts);
        } else {
          const active = items.filter((i) => i.status === 'ACTIVE').length;
          const suspended = items.filter((i) => i.status === 'SUSPENDED').length;
          setStatusCounts({
            all: payload.pagination?.total ?? items.length,
            active: statusFilter === 'ACTIVE' ? payload.pagination?.total ?? active : active,
            suspended:
              statusFilter === 'SUSPENDED' ? payload.pagination?.total ?? suspended : suspended,
          });
        }
      }
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  const openResellerDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/resellers/${id}`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (res.ok) {
        const json = await res.json();
        const details = json.data || json;
        setSelectedReseller(details);
        setNewMarkupPct(details.markupPercentage || '0');
        setNewFixedMarkup(details.fixedMarkup || '0');
      }
    } catch {
      // Fallback
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleStatus = async (id: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    if (!confirm(`តើអ្នកពិតជាចង់ប្តូរស្ថានភាពគណនី Reseller ទៅជា ${nextStatus} មែនទេ?`)) return;

    setActionProcessing(true);
    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/resellers/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (res.ok) {
        showFeedback('success', `បានកែប្រែស្ថានភាពទៅជា ${nextStatus} ដោយជោគជ័យ`);
        await fetchResellers();
        if (selectedReseller && selectedReseller.id === id) {
          openResellerDetail(id);
        }
      } else {
        showFeedback('error', 'បរាជ័យក្នុងការកែប្រែស្ថានភាព');
      }
    } catch {
      showFeedback('error', 'មានបញ្ហាក្នុងការតភ្ជាប់');
    } finally {
      setActionProcessing(false);
    }
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReseller) return;

    setActionProcessing(true);
    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/resellers/${selectedReseller.id}/pricing`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          markupPercentage: parseFloat(newMarkupPct),
          fixedMarkup: parseFloat(newFixedMarkup),
        }),
      });

      if (res.ok) {
        showFeedback('success', 'បានកែប្រែភាគរយ Markup តម្លៃរួចរាល់');
        fetchResellers();
        openResellerDetail(selectedReseller.id);
      } else {
        showFeedback('error', 'បរាជ័យក្នុងការរក្សាទុក Markup');
      }
    } catch {
      showFeedback('error', 'មានបញ្ហាក្នុងការតភ្ជាប់');
    } finally {
      setActionProcessing(false);
    }
  };

  // Quick Balance Adjustment
  const openBalanceModal = (reseller: ResellerItem) => {
    setBalanceModalReseller(reseller);
    setBalanceAmount('20.00');
    setBalanceActionType('ADMIN_CREDIT');
    setBalanceNote('បញ្ចូលលុយដោយ Admin (Manual Top-up)');
  };

  const handleQuickAdjustBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!balanceModalReseller) return;

    const parsedAmount = parseFloat(balanceAmount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      showFeedback('error', 'សូមបញ្ចូលចំនួនទឹកប្រាក់ត្រឹមត្រូវ');
      return;
    }

    setAdjustingBalance(true);
    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/balance/adjust`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          resellerId: balanceModalReseller.id,
          amount: parsedAmount,
          type: balanceActionType,
          note: balanceNote.trim() || 'Admin balance adjustment',
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(
          json.message || json.error?.message || 'បរាជ័យក្នុងការកែប្រែសមតុល្យ',
        );
      }

      const resData = json.data || json;
      showFeedback(
        'success',
        `បាន${
          balanceActionType === 'ADMIN_CREDIT' ? 'បញ្ចូលលុយ' : 'កាត់លុយ'
        } $${parsedAmount.toFixed(2)} ទៅកាន់ ${
          balanceModalReseller.name
        } រួចរាល់! (សមតុល្យថ្មី: $${parseFloat(resData.newBalance).toFixed(2)})`,
      );

      setBalanceModalReseller(null);
      await fetchResellers();
      if (selectedReseller && selectedReseller.id === balanceModalReseller.id) {
        openResellerDetail(balanceModalReseller.id);
      }
      refreshProfile();
    } catch (err: any) {
      showFeedback('error', err.message || 'មានបញ្ហាក្នុងការកែប្រែសមតុល្យ');
    } finally {
      setAdjustingBalance(false);
    }
  };

  useEffect(() => {
    fetchResellers();
  }, [page, statusFilter]);

  const handleClearFilter = () => {
    setStatusFilter('ALL');
    setSearch('');
    setPage(1);
    setTimeout(() => fetchResellers(), 0);
  };

  // Render Status Pill (never color-alone)
  const renderStatusBadge = (status: string) => {
    if (status === 'ACTIVE') {
      return (
        <span
          role="status"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#DCFCE7] text-[#16A34A] border border-emerald-300/70 shrink-0"
        >
          <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse" />
          <span>សកម្ម</span>
        </span>
      );
    }
    if (status === 'PENDING') {
      return (
        <span
          role="status"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#FEF3C7] text-[#D97706] border border-amber-300/70 shrink-0"
        >
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>Pending</span>
        </span>
      );
    }
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#FEE2E2] text-[#DC2626] border border-red-300/70 shrink-0"
      >
        <Ban className="w-3.5 h-3.5 shrink-0" />
        <span>ផ្អាក</span>
      </span>
    );
  };

  const startEntry = totalItems === 0 ? 0 : (page - 1) * limit + 1;
  const endEntry = Math.min(page * limit, totalItems);

  const pageNumbers = useMemo(() => {
    const total = Math.max(1, totalPages);
    const pages: number[] = [];
    const start = Math.max(1, page - 2);
    const end = Math.min(total, start + 4);
    for (let i = Math.max(1, end - 4); i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }, [page, totalPages]);

  return (
    <AuthGuard requireAdmin>
      <div className="min-h-screen flex flex-col justify-between bg-gradient-to-br from-[#FAF8FF] via-[#F4F0FF] to-[#FAF8FF] text-[#1E1B4B] relative overflow-x-hidden selection:bg-[#7C3AED]/15 selection:text-[#7C3AED]">
        {/* Sticky Glass Navbar */}
        <Navigation />

        {/* Ambient Pastel Gradient Blobs */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden z-0"
        >
          <div className="absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full bg-[#E9D5FF]/55 blur-[120px] animate-blob-float" />
          <div className="absolute top-1/3 -right-28 w-[380px] h-[380px] rounded-full bg-[#FBCFE8]/45 blur-[120px] animate-blob-float-slow" />
          <div className="absolute bottom-10 left-1/4 w-[360px] h-[360px] rounded-full bg-[#BAE6FD]/40 blur-[125px] animate-blob-float" />
        </div>

        <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 pb-24 space-y-6">
          {/* Feedback Toast */}
          {feedback && (
            <div
              role="alert"
              className={`p-4 rounded-2xl flex items-center justify-between gap-3 text-xs font-bold shadow-lg backdrop-blur-xl animate-fade-up ${
                feedback.type === 'success'
                  ? 'bg-[#DCFCE7]/90 border border-emerald-300 text-[#16A34A]'
                  : 'bg-[#FEE2E2]/90 border border-red-300 text-[#DC2626]'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span className="khmer-leading">{feedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Close notification"
                className="p-1 rounded-full hover:bg-black/5 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ================= PAGE HEADER ================= */}
          <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 animate-fade-up">
            <div>
              <h1 className="text-2xl sm:text-3xl lg:text-[32px] font-extrabold tracking-tight text-[#1E1B4B] flex items-center gap-3 khmer-leading">
                <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#7C3AED] via-[#9333EA] to-[#EC4899] text-white flex items-center justify-center shadow-[0_8px_20px_rgba(124,58,237,0.28)] shrink-0">
                  <Users className="w-5 h-5" />
                </span>
                <span>គ្រប់គ្រងគណនី Reseller (Reseller Accounts)</span>
              </h1>
              <p className="text-xs sm:text-sm text-[#64748B] mt-2 leading-relaxed khmer-leading">
                ពិនិត្យសមតុល្យទឹកប្រាក់, បញ្ចូលលុយរហ័ស, បើក/ផ្អាកគណនី, និងកំណត់ភាគរយចំណេញ (Markup Pricing)
              </p>
            </div>

            <button
              type="button"
              onClick={fetchResellers}
              disabled={loading}
              aria-label="ទាញទិន្នន័យថ្មី (Refresh Resellers)"
              className="btn-gradient min-h-[44px] self-start sm:self-auto px-5 py-2.5 rounded-full text-xs font-bold text-white flex items-center gap-2 shadow-[0_8px_24px_rgba(124,58,237,0.28)] transition active:scale-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>ទាញទិន្នន័យថ្មី</span>
            </button>
          </header>

          {/* ================= FILTER & SEARCH BAR (Glass Card, Full Width) ================= */}
          <section
            aria-label="Filter and Search Resellers"
            className="glass-card rounded-[24px] p-4 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4"
          >
            {/* Left: 3 Filter Pill Tabs */}
            <div
              role="tablist"
              aria-label="Reseller Status Filter"
              className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 no-scrollbar"
            >
              {[
                { id: 'ALL', label: 'ទាំងអស់ (All)', count: statusCounts.all },
                { id: 'ACTIVE', label: 'សកម្ម (Active)', count: statusCounts.active },
                { id: 'SUSPENDED', label: 'ផ្អាក (Suspended)', count: statusCounts.suspended },
              ].map((s) => {
                const active = statusFilter === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setStatusFilter(s.id as any);
                      setPage(1);
                    }}
                    className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                      active
                        ? 'btn-gradient text-white shadow-[0_6px_20px_rgba(124,58,237,0.28)]'
                        : 'bg-white/80 hover:bg-white text-[#64748B] hover:text-[#1E1B4B] border border-[#EDE9FE]'
                    }`}
                  >
                    <span>{s.label}</span>
                    <span
                      className={`font-num text-[10px] font-extrabold px-2 py-0.5 rounded-full tabular-nums ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-[#F4F0FF] text-[#7C3AED]'
                      }`}
                    >
                      {s.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Right: 48px Rounded-Full Glass Search Input */}
            <div className="relative w-full md:w-96 shrink-0">
              <Search className="w-4 h-4 text-[#7C3AED] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="ស្វែងរកតាមឈ្មោះ, Email, ក្រុមហ៊ុន..."
                aria-label="ស្វែងរកតាមឈ្មោះ, Email, ក្រុមហ៊ុន"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setPage(1);
                    fetchResellers();
                  }
                }}
                className="w-full h-12 pl-11 pr-20 rounded-full bg-white/85 border border-[#EDE9FE] text-xs sm:text-sm font-medium text-[#1E1B4B] placeholder-[#64748B] shadow-[inset_0_1px_2px_rgba(124,58,237,0.05)] focus:outline-none focus:bg-white focus:border-[#7C3AED] focus:ring-4 focus:ring-[#7C3AED]/15 transition-all"
              />
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  fetchResellers();
                }}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 px-3.5 rounded-full bg-[#EDE9FE] hover:bg-[#DDD6FE] text-[#7C3AED] text-xs font-bold transition-colors"
              >
                ស្វែងរក
              </button>
            </div>
          </section>

          {/* ================= RESELLER CARDS BENTO GRID ================= */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="glass-card rounded-[24px] p-5 sm:p-6 space-y-4 animate-pulse"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#EDE9FE]" />
                      <div className="space-y-2">
                        <div className="h-4 w-32 rounded bg-[#EDE9FE]" />
                        <div className="h-3 w-44 rounded bg-[#F3E8FF]" />
                      </div>
                    </div>
                    <div className="h-6 w-20 rounded-full bg-[#EDE9FE]" />
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#EDE9FE]">
                    <div className="h-14 rounded-2xl bg-white/60" />
                    <div className="h-14 rounded-2xl bg-white/60" />
                  </div>
                  <div className="flex gap-3 pt-2">
                    <div className="h-11 flex-1 rounded-full bg-[#EDE9FE]" />
                    <div className="h-11 w-28 rounded-full bg-[#F3E8FF]" />
                  </div>
                </div>
              ))}
            </div>
          ) : resellers.length > 0 ? (
            <section
              aria-label="Reseller Accounts Grid"
              className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5"
            >
              {resellers.map((r) => {
                const avatarSrc = resolveAvatarSrc(r);
                const initial = (r.displayName || r.name || 'R').slice(0, 1).toUpperCase();
                const balNum = parseFloat(r.balance || '0');
                const balColor =
                  balNum > 0
                    ? 'text-[#16A34A]'
                    : balNum < 0
                    ? 'text-[#DC2626]'
                    : 'text-[#64748B]';

                return (
                  <article
                    key={r.id}
                    aria-label={r.name}
                    className="group glass-card rounded-[24px] p-5 sm:p-6 relative overflow-hidden border border-white/85 ring-1 ring-[#EDE9FE] hover:ring-[#C4B5FD] shadow-[0_8px_32px_rgba(124,58,237,0.10)] hover:shadow-[0_16px_40px_rgba(124,58,237,0.18)] hover:-translate-y-[3px] transition-all duration-200 flex flex-col justify-between space-y-4"
                  >
                    {/* Top border gradient shimmer on hover */}
                    <div
                      aria-hidden="true"
                      className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#7C3AED] via-[#EC4899] to-[#A78BFA] opacity-40 group-hover:opacity-100 transition-opacity duration-200"
                    />

                    {/* TOP SECTION: Avatar (Left) + Reseller Info (Center) + Status Badge (Right) */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        {/* Circular Reseller Avatar (48px mobile / 56px desktop, 2px purple-to-pink gradient border) */}
                        <div className="relative shrink-0">
                          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full p-[2px] bg-gradient-to-tr from-[#7C3AED] via-[#A855F7] to-[#EC4899] shadow-[0_6px_18px_rgba(124,58,237,0.22)]">
                            <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-br from-[#7C3AED] to-[#9333EA] flex items-center justify-center">
                              {avatarSrc ? (
                                <img
                                  src={avatarSrc}
                                  alt={`${r.name} logo`}
                                  loading="lazy"
                                  onError={() =>
                                    setBrokenAvatars((prev) => ({
                                      ...prev,
                                      [r.id]: true,
                                    }))
                                  }
                                  className="w-full h-full object-cover rounded-full transition-transform duration-300 group-hover:scale-105"
                                />
                              ) : (
                                <span className="text-white font-extrabold text-lg sm:text-xl select-none transition-transform duration-300 group-hover:scale-105">
                                  {initial}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Verified / Active overlap badge at bottom-right of avatar */}
                          {r.status === 'ACTIVE' && (
                            <span
                              title="Verified Reseller Account"
                              className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-white flex items-center justify-center shadow-sm"
                            >
                              <BadgeCheck className="w-4 h-4 text-[#7C3AED]" />
                            </span>
                          )}
                        </div>

                        {/* Center: Name, Email, Store Name */}
                        <div className="min-w-0">
                          <h2 className="text-base sm:text-[18px] font-extrabold text-[#1E1B4B] leading-snug truncate">
                            {r.name}
                          </h2>
                          <p
                            title={r.email}
                            className="text-xs text-[#64748B] font-mono truncate mt-0.5"
                          >
                            {r.email}
                          </p>
                          <div className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#7C3AED] truncate max-w-full">
                            <Store className="w-3.5 h-3.5 shrink-0 text-[#A78BFA]" />
                            <span className="truncate">
                              {r.companyName || 'Reseller Store'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Status Badge */}
                      {renderStatusBadge(r.status)}
                    </div>

                    {/* MIDDLE SECTION: 2-Column Inner Grid (Balance + Orders & Markup) */}
                    <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#EDE9FE]">
                      {/* Left Cell: សមតុល្យ (Balance) */}
                      <div className="p-3.5 rounded-2xl bg-white/75 border border-[#EDE9FE] shadow-[0_2px_10px_rgba(124,58,237,0.04)]">
                        <span className="text-[11px] uppercase tracking-wider font-bold text-[#64748B] block khmer-leading">
                          សមតុល្យ (Balance)
                        </span>
                        <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
                          <span
                            className={`font-num text-xl sm:text-2xl font-extrabold tracking-tight tabular-nums ${balColor}`}
                          >
                            ${balNum.toFixed(2)}
                          </span>
                          <span className="text-[10px] font-bold text-[#64748B]">
                            {r.currency || 'USD'}
                          </span>
                        </div>
                      </div>

                      {/* Right Cell: ការបញ្ជាទិញ & Markup */}
                      <div className="p-3.5 rounded-2xl bg-white/75 border border-[#EDE9FE] shadow-[0_2px_10px_rgba(124,58,237,0.04)] flex flex-col justify-between">
                        <span className="text-[11px] uppercase tracking-wider font-bold text-[#64748B] block khmer-leading">
                          ការបញ្ជាទិញ &amp; Markup
                        </span>
                        <div className="mt-1 font-num text-sm sm:text-base font-extrabold text-[#1E1B4B] tabular-nums">
                          {r.ordersCount} orders{' '}
                          <span className="text-[#7C3AED]">
                            &bull; +{parseFloat(r.markupPercentage || '0').toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* BOTTOM SECTION: Action Buttons (+ បញ្ចូលលុយ & គ្រប់គ្រង) */}
                    <div className="pt-1 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => openBalanceModal(r)}
                        aria-label={`បញ្ចូលលុយសម្រាប់ ${r.name}`}
                        className="flex-1 min-h-[44px] px-4 py-2.5 rounded-full bg-gradient-to-r from-[#16A34A] via-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-[0_8px_20px_rgba(22,163,74,0.25)] hover:shadow-[0_12px_26px_rgba(22,163,74,0.35)] hover:-translate-y-0.5 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A]"
                      >
                        <PlusCircle className="w-4 h-4 shrink-0" />
                        <span>+ បញ្ចូលលុយ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openResellerDetail(r.id)}
                        aria-label={`គ្រប់គ្រងគណនី ${r.name}`}
                        className="min-w-[112px] min-h-[44px] px-4 py-2.5 rounded-full bg-white/85 hover:bg-[#EDE9FE]/80 border border-[#C4B5FD] text-[#7C3AED] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-sm hover:-translate-y-0.5 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                      >
                        <Eye className="w-4 h-4 shrink-0" />
                        <span>គ្រប់គ្រង</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          ) : (
            /* ================= EMPTY STATE ================= */
            <div className="glass-card rounded-[28px] p-10 sm:p-14 text-center max-w-lg mx-auto my-6">
              {/* Simple SVG Illustration: Person with Question Mark in Purple/Lavender */}
              <div className="w-20 h-20 rounded-full bg-[#EDE9FE] border border-[#C4B5FD]/70 flex items-center justify-center mx-auto mb-4 shadow-sm">
                <svg
                  viewBox="0 0 64 64"
                  fill="none"
                  className="w-11 h-11 text-[#7C3AED]"
                  aria-hidden="true"
                >
                  <circle
                    cx="26"
                    cy="22"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="3.5"
                    fill="#DDD6FE"
                  />
                  <path
                    d="M10 50c0-8.837 7.163-16 16-16s16 7.163 16 16"
                    stroke="currentColor"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M44 20c0-3.314 2.686-6 6-6s6 2.686 6 6c0 2.5-1.5 4.2-3.5 5.2-1.5.8-2.5 1.8-2.5 3.8"
                    stroke="#9333EA"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <circle cx="50" cy="36" r="2.2" fill="#9333EA" />
                </svg>
              </div>

              <h2 className="text-lg sm:text-xl font-extrabold text-[#1E1B4B] khmer-leading">
                រកមិនឃើញ Reseller
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-1 mb-5 khmer-leading">
                ព្យាយាមស្វែងរកម្ដងទៀត
              </p>

              <button
                type="button"
                onClick={handleClearFilter}
                className="btn-gradient min-h-[44px] px-6 py-2.5 rounded-full text-xs font-bold text-white inline-flex items-center justify-center gap-2 shadow-md"
              >
                <span>Clear Filter</span>
              </button>
            </div>
          )}

          {/* ================= PAGINATION BAR ================= */}
          {totalItems > 0 && (
            <div className="glass-card rounded-[22px] p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
              <div
                role="status"
                aria-live="polite"
                className="text-[#64748B] font-medium tabular-nums"
              >
                Showing{' '}
                <span className="font-bold text-[#1E1B4B]">{startEntry}</span>–
                <span className="font-bold text-[#1E1B4B]">{endEntry}</span> of{' '}
                <span className="font-bold text-[#7C3AED]">{totalItems}</span>{' '}
                resellers
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous Page"
                  className="min-h-[44px] min-w-[44px] px-3.5 rounded-full bg-white/85 hover:bg-white border border-[#EDE9FE] text-[#1E1B4B] font-bold inline-flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-sm"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">Prev</span>
                </button>

                {/* Mobile Simplified Indicator */}
                <span className="sm:hidden font-num text-xs font-bold text-[#1E1B4B] px-2 tabular-nums">
                  Page {page} of {Math.max(1, totalPages)}
                </span>

                {/* Desktop Page Number Pills */}
                <div className="hidden sm:flex items-center gap-1.5">
                  {pageNumbers.map((pageNum) => {
                    const isCurrent = pageNum === page;
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setPage(pageNum)}
                        disabled={loading}
                        aria-current={isCurrent ? 'page' : undefined}
                        className={`min-h-[40px] min-w-[40px] rounded-full font-num text-xs font-bold transition-all tabular-nums ${
                          isCurrent
                            ? 'btn-gradient text-white shadow-[0_4px_14px_rgba(124,58,237,0.3)]'
                            : 'bg-white/80 hover:bg-white text-[#64748B] hover:text-[#1E1B4B] border border-[#EDE9FE]'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next Page"
                  className="min-h-[44px] min-w-[44px] px-3.5 rounded-full bg-white/85 hover:bg-white border border-[#EDE9FE] text-[#1E1B4B] font-bold inline-flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-sm"
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* MODAL: QUICK BALANCE ADJUSTMENT (Soft Glassmorphism) */}
          {/* ========================================================= */}
          {balanceModalReseller && (
            <div className="fixed inset-0 z-[1000] bg-purple-950/30 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
              <div className="bg-white/95 backdrop-blur-2xl border border-white ring-1 ring-[#EDE9FE] rounded-t-3xl sm:rounded-3xl w-full max-w-md p-5 sm:p-6 shadow-[0_24px_60px_rgba(124,58,237,0.22)] space-y-5">
                <div className="w-10 h-1 bg-[#DDD6FE] rounded-full mx-auto mb-1 sm:hidden" />

                <div className="flex items-center justify-between border-b border-[#EDE9FE] pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-[#DCFCE7] border border-emerald-200 flex items-center justify-center text-[#16A34A]">
                      <Wallet className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-[#1E1B4B] text-base khmer-leading">
                        កែប្រែសមតុល្យ (Balance)
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        សម្រាប់: <strong className="text-[#1E1B4B]">{balanceModalReseller.name}</strong>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBalanceModalReseller(null)}
                    aria-label="Close balance modal"
                    className="w-9 h-9 rounded-full bg-[#F4F0FF] hover:bg-[#EDE9FE] text-[#64748B] hover:text-[#1E1B4B] flex items-center justify-center transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Reseller Info Box */}
                <div className="bg-[#FAF8FF] border border-[#EDE9FE] rounded-2xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-[#64748B] block">
                      សមតុល្យបច្ចុប្បន្ន
                    </span>
                    <span className="text-xl font-extrabold font-num text-[#16A34A]">
                      ${parseFloat(balanceModalReseller.balance).toFixed(2)} USD
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-[#64748B] block font-mono truncate max-w-[180px]">
                      {balanceModalReseller.email}
                    </span>
                  </div>
                </div>

                <form onSubmit={handleQuickAdjustBalance} className="space-y-4 text-xs">
                  {/* Credit / Debit Toggle */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setBalanceActionType('ADMIN_CREDIT')}
                      className={`min-h-[44px] p-2.5 rounded-2xl border text-center font-bold transition flex items-center justify-center gap-1.5 ${
                        balanceActionType === 'ADMIN_CREDIT'
                          ? 'bg-[#DCFCE7] border-emerald-400 text-[#16A34A]'
                          : 'bg-white border-[#EDE9FE] text-[#64748B]'
                      }`}
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>+ បញ្ចូលលុយ (Credit)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBalanceActionType('ADMIN_DEBIT')}
                      className={`min-h-[44px] p-2.5 rounded-2xl border text-center font-bold transition flex items-center justify-center gap-1.5 ${
                        balanceActionType === 'ADMIN_DEBIT'
                          ? 'bg-[#FEE2E2] border-red-400 text-[#DC2626]'
                          : 'bg-white border-[#EDE9FE] text-[#64748B]'
                      }`}
                    >
                      <MinusCircle className="w-4 h-4" />
                      <span>- កាត់លុយ (Debit)</span>
                    </button>
                  </div>

                  {/* Preset Amount Chips */}
                  <div>
                    <label className="block text-[#1E1B4B] font-bold mb-1.5">
                      ជ្រើសរើសចំនួនប្រាក់រហ័ស ($):
                    </label>
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                      {['5.00', '10.00', '20.00', '50.00', '100.00', '200.00', '500.00'].map(
                        (amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setBalanceAmount(amt)}
                            className={`py-2 px-1.5 rounded-xl border text-center font-num font-bold text-xs transition ${
                              balanceAmount === amt
                                ? 'btn-gradient text-white border-transparent shadow-sm'
                                : 'bg-[#FAF8FF] border-[#EDE9FE] text-[#1E1B4B] hover:bg-[#EDE9FE]/60'
                            }`}
                          >
                            ${parseInt(amt)}
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  {/* Custom Amount Input */}
                  <div>
                    <label className="block text-[#1E1B4B] font-bold mb-1">
                      ចំនួនទឹកប្រាក់ ($ USD) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={balanceAmount}
                      onChange={(e) => setBalanceAmount(e.target.value)}
                      placeholder="20.00"
                      className="w-full h-11 px-4 rounded-2xl bg-[#FAF8FF] border border-[#EDE9FE] text-sm text-[#1E1B4B] font-num font-bold focus:outline-none focus:bg-white focus:border-[#7C3AED] focus:ring-4 focus:ring-[#7C3AED]/15"
                    />
                  </div>

                  {/* Reason Note */}
                  <div>
                    <label className="block text-[#1E1B4B] font-bold mb-1">
                      មូលហេតុ / ចំណាំ (Audit Note) *
                    </label>
                    <input
                      type="text"
                      required
                      value={balanceNote}
                      onChange={(e) => setBalanceNote(e.target.value)}
                      placeholder="e.g. ABA Bank deposit, Telegram Support, etc."
                      className="w-full h-11 px-4 rounded-2xl bg-[#FAF8FF] border border-[#EDE9FE] text-xs text-[#1E1B4B] placeholder-[#64748B] focus:outline-none focus:bg-white focus:border-[#7C3AED] focus:ring-4 focus:ring-[#7C3AED]/15"
                    />
                  </div>

                  {/* Actions */}
                  <div className="pt-2 flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setBalanceModalReseller(null)}
                      className="min-h-[44px] px-5 py-2 rounded-full bg-[#F4F0FF] hover:bg-[#EDE9FE] text-[#1E1B4B] font-bold text-xs transition"
                    >
                      បោះបង់
                    </button>
                    <button
                      type="submit"
                      disabled={adjustingBalance}
                      className={`min-h-[44px] px-6 py-2 rounded-full font-bold text-xs text-white transition flex items-center gap-1.5 shadow-md disabled:opacity-50 ${
                        balanceActionType === 'ADMIN_CREDIT'
                          ? 'bg-gradient-to-r from-[#16A34A] to-emerald-500 hover:from-emerald-600 hover:to-teal-500'
                          : 'bg-gradient-to-r from-[#DC2626] to-rose-500 hover:from-red-600 hover:to-rose-600'
                      }`}
                    >
                      {adjustingBalance ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {balanceActionType === 'ADMIN_CREDIT'
                          ? 'បញ្ជាក់ការបញ្ចូលលុយ'
                          : 'បញ្ជាក់ការកាត់លុយ'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* MODAL: RESELLER DETAIL & PRICING CONTROLS (Soft Glassmorphism) */}
          {/* ========================================================= */}
          {selectedReseller && (
            <div className="fixed inset-0 z-[1000] bg-purple-950/30 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
              <div className="bg-white/95 backdrop-blur-2xl border border-white ring-1 ring-[#EDE9FE] rounded-t-3xl sm:rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-hidden shadow-[0_24px_60px_rgba(124,58,237,0.22)] flex flex-col">
                {/* Modal Header */}
                <div className="p-5 border-b border-[#EDE9FE] flex items-center justify-between bg-[#FAF8FF]">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-full p-[2px] bg-gradient-to-tr from-[#7C3AED] to-[#EC4899] shrink-0">
                      <div className="w-full h-full rounded-full bg-gradient-to-br from-[#7C3AED] to-[#9333EA] flex items-center justify-center text-white font-extrabold text-base overflow-hidden">
                        {selectedReseller.name?.charAt(0)?.toUpperCase() || 'R'}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-[#1E1B4B] truncate">
                          {selectedReseller.name}
                        </h3>
                        {renderStatusBadge(selectedReseller.status)}
                      </div>
                      <p className="text-xs text-[#64748B] font-mono truncate mt-0.5">
                        {selectedReseller.user?.email || selectedReseller.email} &bull;{' '}
                        {selectedReseller.companyName || 'គ្មានឈ្មោះក្រុមហ៊ុន'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedReseller(null)}
                    aria-label="Close reseller details modal"
                    className="w-9 h-9 rounded-full bg-[#F4F0FF] hover:bg-[#EDE9FE] text-[#64748B] hover:text-[#1E1B4B] flex items-center justify-center transition shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Modal Body */}
                <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-xs">
                  {/* Balance & Performance Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="bg-[#FAF8FF] p-4 rounded-2xl border border-[#EDE9FE] space-y-1">
                      <span className="text-[#64748B] text-[11px] font-bold">
                        សមតុល្យបច្ចុប្បន្ន (Balance)
                      </span>
                      <div className="text-xl font-extrabold text-[#16A34A] font-num">
                        ${parseFloat(selectedReseller.balance || '0.00').toFixed(2)}
                      </div>
                    </div>

                    <div className="bg-[#FAF8FF] p-4 rounded-2xl border border-[#EDE9FE] space-y-1">
                      <span className="text-[#64748B] text-[11px] font-bold">
                        ទឹកប្រាក់បានទិញសរុប (Spent)
                      </span>
                      <div className="text-xl font-extrabold text-[#1E1B4B] font-num">
                        ${parseFloat(selectedReseller.metrics?.totalSpent || '0.00').toFixed(2)}
                      </div>
                    </div>

                    <div className="bg-[#FAF8FF] p-4 rounded-2xl border border-[#EDE9FE] space-y-1">
                      <span className="text-[#64748B] text-[11px] font-bold">
                        ការកម្ម៉ង់ជោគជ័យ (Orders)
                      </span>
                      <div className="text-xl font-extrabold text-[#7C3AED] font-num">
                        {selectedReseller.metrics?.successfulOrders || 0} /{' '}
                        {selectedReseller.metrics?.totalOrders || 0}
                      </div>
                    </div>
                  </div>

                  {/* Account Actions */}
                  <div className="bg-[#F4F0FF]/80 border border-[#C4B5FD]/60 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="font-extrabold text-[#1E1B4B] khmer-leading">
                        ការគ្រប់គ្រងស្ថានភាពគណនី (Status Control)
                      </h4>
                      <p className="text-xs text-[#64748B] mt-0.5 khmer-leading">
                        {selectedReseller.status === 'ACTIVE'
                          ? 'Reseller អាច Generate API Key, បញ្ចូលលុយ និងកម្ម៉ង់ទំនិញបានធម្មតា។'
                          : 'គណនីត្រូវបានផ្អាក។ ការ Login និងរាល់ API requests ត្រូវបានបិទទាំងស្រុង។'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleStatus(selectedReseller.id, selectedReseller.status)
                      }
                      disabled={actionProcessing}
                      className={`min-h-[42px] px-4 py-2 rounded-full text-xs font-bold transition shrink-0 ${
                        selectedReseller.status === 'ACTIVE'
                          ? 'bg-[#FEE2E2] hover:bg-red-200 border border-red-300 text-[#DC2626]'
                          : 'bg-[#DCFCE7] hover:bg-emerald-200 border border-emerald-300 text-[#16A34A]'
                      }`}
                    >
                      {selectedReseller.status === 'ACTIVE'
                        ? 'ផ្អាកគណនី (Suspend)'
                        : 'បើកដំណើរការវិញ (Activate)'}
                    </button>
                  </div>

                  {/* Pricing Markup Config */}
                  <form
                    onSubmit={handleSavePricing}
                    className="bg-[#FAF8FF] border border-[#EDE9FE] rounded-2xl p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex items-center gap-2 font-extrabold text-[#1E1B4B] text-xs sm:text-sm">
                      <Sliders className="w-4 h-4 text-[#7C3AED]" />
                      <span>កំណត់តម្លៃពិសេសសម្រាប់ Reseller នេះ (Custom Pricing Markup)</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-[#64748B] font-bold mb-1 text-[11px]">
                          Markup បន្ថែមជាភាគរយ (%)
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={newMarkupPct}
                          onChange={(e) => setNewMarkupPct(e.target.value)}
                          className="w-full h-11 px-4 rounded-2xl bg-white border border-[#EDE9FE] text-[#1E1B4B] font-num font-bold focus:outline-none focus:border-[#7C3AED] focus:ring-4 focus:ring-[#7C3AED]/15"
                        />
                      </div>

                      <div>
                        <label className="block text-[#64748B] font-bold mb-1 text-[11px]">
                          Fixed Markup បន្ថែមថេរ ($)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={newFixedMarkup}
                          onChange={(e) => setNewFixedMarkup(e.target.value)}
                          className="w-full h-11 px-4 rounded-2xl bg-white border border-[#EDE9FE] text-[#1E1B4B] font-num font-bold focus:outline-none focus:border-[#7C3AED] focus:ring-4 focus:ring-[#7C3AED]/15"
                        />
                      </div>
                    </div>

                    <div className="text-right pt-1">
                      <button
                        type="submit"
                        disabled={actionProcessing}
                        className="btn-gradient min-h-[42px] px-5 py-2 rounded-full text-white text-xs font-bold transition shadow-md"
                      >
                        រក្សាទុកច្បាប់តម្លៃ (Save Pricing)
                      </button>
                    </div>
                  </form>
                </div>

                {/* Modal Footer */}
                <div className="p-4 border-t border-[#EDE9FE] bg-[#FAF8FF] text-right">
                  <button
                    type="button"
                    onClick={() => setSelectedReseller(null)}
                    className="min-h-[40px] px-5 py-2 rounded-full bg-[#EDE9FE] hover:bg-[#DDD6FE] text-[#7C3AED] text-xs font-bold transition"
                  >
                    បិទផ្ទាំង (Close)
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>

        <Footer />
      </div>
    </AuthGuard>
  );
}
