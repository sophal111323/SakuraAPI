'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Navigation from '@/components/Navigation';
import AuthGuard from '@/components/AuthGuard';
import { useAuth } from '@/context/AuthContext';
import {
  Receipt,
  Search,
  Filter,
  RefreshCw,
  Eye,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  ArrowUpRight,
  TrendingUp,
  DollarSign,
  Gamepad2,
  User,
  ShieldCheck,
  Copy,
  Check,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Loader2,
  Layers,
  X,
  Sparkles,
} from 'lucide-react';

interface OrderItem {
  id: string;
  orderNumber: string;
  resellerOrderId?: string;
  resellerId?: string;
  reseller?: {
    id?: string;
    companyName?: string;
    name?: string;
    displayName?: string;
    avatarUrl?: string | null;
    avatar_url?: string | null;
    balance?: string;
    email?: string;
    telegram?: string;
    user?: {
      id?: string;
      name?: string;
      displayName?: string;
      email?: string;
      telegram?: string;
      avatarUrl?: string | null;
      avatar_url?: string | null;
    };
  };
  gameId?: string;
  game?: {
    id: string;
    name: string;
    code?: string;
    slug?: string;
    iconUrl?: string;
  };
  productId?: string;
  product?: {
    id: string;
    name: string;
    code: string;
    resellerPrice?: string | number;
    providerPrice?: string | number;
  };
  playerId: string;
  zoneId?: string;
  serverId?: string;
  additionalData?: any;
  amount: string;
  cost?: string;
  providerPrice?: string;
  profit: string;
  status: 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
  providerOrderId?: string;
  providerStatus?: string;
  providerResponse?: any;
  failureReason?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export default function AdminOrdersPage() {
  const { token } = useAuth();
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [summary, setSummary] = useState<{
    totalRevenue?: string;
    totalProfit?: string;
    successCount?: number;
    failedCount?: number;
    pendingCount?: number;
    refundedCount?: number;
  }>({
    totalRevenue: '0.00',
    totalProfit: '0.00',
    successCount: 0,
    failedCount: 0,
    pendingCount: 0,
    refundedCount: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [pageSize, setPageSize] = useState<number>(20);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedOrder, setSelectedOrder] = useState<OrderItem | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [newStatus, setNewStatus] = useState<string>('');
  const [avatarErrors, setAvatarErrors] = useState<Record<string, boolean>>({});

  const fetchOrders = async (page = 1, limit = pageSize) => {
    setLoading(true);
    setActionMessage(null);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
      const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

      const params = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString(),
      });
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      if (searchTerm.trim()) params.append('search', searchTerm.trim());

      const res = await fetch(`${apiUrl}/admin/orders?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (res.ok) {
        const json = await res.json();
        const data = json.data || json;
        setOrders(data.items || []);
        if (data.summary) setSummary(data.summary);
        if (data.pagination) {
          setPagination({
            page: data.pagination.page,
            limit: data.pagination.limit,
            total: data.pagination.total,
            totalPages: data.pagination.totalPages,
          });
        }
      } else {
        setOrders([]);
      }
    } catch (err: any) {
      console.error('Failed to fetch orders:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders(1, pageSize);
  }, [statusFilter, pageSize]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchOrders(1, pageSize);
  };

  const handleClearSearch = () => {
    setSearchTerm('');
    // Trigger immediate refetch without waiting for state
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
    const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);
    const params = new URLSearchParams({
      page: '1',
      limit: pageSize.toString(),
    });
    if (statusFilter !== 'ALL') params.append('status', statusFilter);

    setLoading(true);
    fetch(`${apiUrl}/admin/orders?${params.toString()}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => res.json())
      .then((json) => {
        const data = json.data || json;
        setOrders(data.items || []);
        if (data.summary) setSummary(data.summary);
        if (data.pagination) setPagination(data.pagination);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleRefund = async (orderId: string) => {
    if (!confirm('តើអ្នកប្រាកដថាចង់ Refund ការបញ្ជាទិញនេះ និងបង្វែរលុយចូលកាបូប Reseller វិញទេ?')) return;

    setActionLoading(true);
    setActionMessage(null);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
      const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

      const res = await fetch(`${apiUrl}/admin/orders/${orderId}/refund`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ reason: 'Admin manual refund from dashboard' }),
      });

      const json = await res.json();
      if (res.ok) {
        setActionMessage({ type: 'success', text: 'ការបង្វែរប្រាក់ (Refund) ជោគជ័យរួចរាល់!' });
        fetchOrders(pagination.page, pageSize);
        if (selectedOrder && selectedOrder.id === orderId) {
          setSelectedOrder({ ...selectedOrder, status: 'REFUNDED' });
        }
      } else {
        setActionMessage({ type: 'error', text: json.message || 'ការបង្វែរប្រាក់បរាជ័យ' });
      }
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.message || 'Network error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateStatus = async (orderId: string, status: string) => {
    if (!status) return;
    setActionLoading(true);
    setActionMessage(null);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
      const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

      const res = await fetch(`${apiUrl}/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status }),
      });

      const json = await res.json();
      if (res.ok) {
        setActionMessage({ type: 'success', text: `បានកែប្រែស្ថានភាពទៅជា ${status} ជោគជ័យ!` });
        fetchOrders(pagination.page, pageSize);
        if (selectedOrder && selectedOrder.id === orderId) {
          setSelectedOrder({ ...selectedOrder, status: status as any });
        }
      } else {
        setActionMessage({ type: 'error', text: json.message || 'បរាជ័យក្នុងការកែប្រែ' });
      }
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.message || 'Network error' });
    } finally {
      setActionLoading(false);
    }
  };

  // Helper to extract reseller avatar and name
  const getResellerDetails = (reseller?: OrderItem['reseller']) => {
    const name =
      reseller?.displayName ||
      reseller?.user?.displayName ||
      reseller?.name ||
      reseller?.user?.name ||
      reseller?.companyName ||
      'Unknown Reseller';
    const store = reseller?.companyName || `${name}'s Store`;
    const contact = reseller?.telegram || reseller?.user?.telegram || reseller?.email || reseller?.user?.email || 'No contact';
    const avatarUrl =
      reseller?.avatarUrl ||
      reseller?.avatar_url ||
      reseller?.user?.avatarUrl ||
      reseller?.user?.avatar_url ||
      null;
    const initial = (name.trim().charAt(0) || 'R').toUpperCase();

    return { name, store, contact, avatarUrl, initial };
  };

  // Render Status Badge with semantic role and colors
  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'SUCCESS':
        return (
          <span
            role="status"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#DCFCE7] text-[#16A34A] border border-[#BBF7D0] shadow-sm shadow-emerald-500/10"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
            SUCCESS
          </span>
        );
      case 'PENDING':
        return (
          <span
            role="status"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#D97706] border border-[#FDE68A] shadow-sm shadow-amber-500/10"
          >
            <Clock className="w-3.5 h-3.5 text-[#D97706]" />
            PENDING
          </span>
        );
      case 'PROCESSING':
        return (
          <span
            role="status"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#DBEAFE] text-[#2563EB] border border-[#BFDBFE] shadow-sm shadow-blue-500/10"
          >
            <Loader2 className="w-3.5 h-3.5 text-[#2563EB] animate-spin" />
            PROCESSING
          </span>
        );
      case 'FAILED':
        return (
          <span
            role="status"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#FEE2E2] text-[#DC2626] border border-[#FECACA] shadow-sm shadow-red-500/10"
          >
            <XCircle className="w-3.5 h-3.5 text-[#DC2626]" />
            FAILED
          </span>
        );
      case 'REFUNDED':
        return (
          <span
            role="status"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#475569]" />
            REFUNDED
          </span>
        );
      default:
        return (
          <span
            role="status"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200"
          >
            {status}
          </span>
        );
    }
  };

  // Status Filter Counts
  const filterTabs = [
    { key: 'ALL', label: 'ALL', count: pagination.total },
    { key: 'SUCCESS', label: 'SUCCESS', count: summary.successCount || 0 },
    { key: 'PENDING', label: 'PENDING', count: summary.pendingCount || 0 },
    { key: 'PROCESSING', label: 'PROCESSING', count: undefined },
    { key: 'FAILED', label: 'FAILED', count: summary.failedCount || 0 },
    { key: 'REFUNDED', label: 'REFUNDED', count: summary.refundedCount || 0 },
  ];

  return (
    <AuthGuard requireAdmin>
      <div className="min-h-screen bg-[#FAF8FF] text-[#1E1B4B] relative overflow-hidden selection:bg-purple-500 selection:text-white">
        {/* Ambient Pastel Background Blobs */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
          <div className="absolute -top-40 -left-40 w-96 sm:w-[500px] h-96 sm:h-[500px] bg-gradient-to-br from-purple-200/50 via-violet-200/40 to-pink-200/40 rounded-full blur-3xl animate-blob-float" />
          <div className="absolute top-1/3 -right-40 w-96 sm:w-[500px] h-96 sm:h-[500px] bg-gradient-to-bl from-pink-200/40 via-purple-100/50 to-indigo-200/40 rounded-full blur-3xl animate-blob-float-slow" />
          <div className="absolute -bottom-40 left-1/4 w-96 sm:w-[500px] h-96 sm:h-[500px] bg-gradient-to-tr from-sky-100/50 via-purple-100/40 to-pink-100/50 rounded-full blur-3xl" />
        </div>

        <Navigation />

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2">
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/70 backdrop-blur-md border border-white/80 shadow-sm shadow-purple-500/5 text-purple-700 text-xs font-semibold mb-2">
                <Receipt className="w-3.5 h-3.5 text-purple-600" />
                <span>SakuraAPI Order Management System</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1B4B] tracking-tight khmer-leading">
                ការគ្រប់គ្រងការបញ្ជាទិញ (Orders)
              </h1>
              <p className="text-xs sm:text-sm text-[#64748B] mt-1 max-w-2xl leading-relaxed">
                ពិនិត្យតាមដាន គ្រប់គ្រងប្រតិបត្តិការបញ្ជាទិញ Top-up ហ្គេម ស្ថានភាព Provider និងធ្វើការ Refund ភ្លាមៗ
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => fetchOrders(pagination.page, pageSize)}
                disabled={loading}
                className="btn-gradient inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold text-white shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40 active:scale-95 transition disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh Data</span>
              </button>
            </div>
          </div>

          {/* Stats Bento Grid (6 glass cards: 3-col desktop, 2-col tablet, 1-col mobile) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Total Orders */}
            <div className="glass-card rounded-[24px] p-5 hover:translate-y-[-2px] transition duration-200">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Total Orders</span>
                <div className="w-8 h-8 rounded-full bg-purple-100/70 border border-purple-200/50 flex items-center justify-center text-purple-600">
                  <Receipt className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                {loading ? (
                  <div className="h-8 w-24 bg-purple-200/40 animate-pulse rounded-lg" />
                ) : (
                  <div className="text-2xl sm:text-3xl font-black text-[#1E1B4B] tracking-tight tabular-nums">
                    {pagination.total.toLocaleString()}
                  </div>
                )}
                <div className="text-xs font-semibold text-[#7C3AED] mt-1">Overall transactions</div>
              </div>
            </div>

            {/* Total Revenue */}
            <div className="glass-card rounded-[24px] p-5 hover:translate-y-[-2px] transition duration-200">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Total Revenue</span>
                <div className="w-8 h-8 rounded-full bg-emerald-100/70 border border-emerald-200/50 flex items-center justify-center text-emerald-600">
                  <DollarSign className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                {loading ? (
                  <div className="h-8 w-28 bg-emerald-200/40 animate-pulse rounded-lg" />
                ) : (
                  <div className="text-2xl sm:text-3xl font-black text-[#16A34A] tracking-tight tabular-nums">
                    ${parseFloat(summary.totalRevenue || '0').toFixed(2)}
                  </div>
                )}
                <div className="text-xs text-[#64748B] mt-1">From completed orders</div>
              </div>
            </div>

            {/* Platform Net Profit */}
            <div className="glass-card rounded-[24px] p-5 hover:translate-y-[-2px] transition duration-200">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Platform Net Profit</span>
                <div className="w-8 h-8 rounded-full bg-violet-100/70 border border-violet-200/50 flex items-center justify-center text-violet-600">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                {loading ? (
                  <div className="h-8 w-28 bg-violet-200/40 animate-pulse rounded-lg" />
                ) : (
                  <div className="text-2xl sm:text-3xl font-black text-[#7C3AED] tracking-tight tabular-nums">
                    ${parseFloat(summary.totalProfit || '0').toFixed(2)}
                  </div>
                )}
                <div className="text-xs text-[#7C3AED]/80 mt-1">Provider markup margin</div>
              </div>
            </div>

            {/* Success (Subtle emerald tint) */}
            <div className="glass-card rounded-[24px] p-5 bg-emerald-500/[0.04] border-emerald-200/60 hover:translate-y-[-2px] transition duration-200">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Success</span>
                <div className="w-8 h-8 rounded-full bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-600">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                {loading ? (
                  <div className="h-8 w-20 bg-emerald-200/40 animate-pulse rounded-lg" />
                ) : (
                  <div className="text-2xl sm:text-3xl font-black text-[#16A34A] tracking-tight tabular-nums">
                    {(summary.successCount || 0).toLocaleString()}
                  </div>
                )}
                <div className="text-xs text-emerald-600 mt-1">Delivered to players</div>
              </div>
            </div>

            {/* Pending / Queue (Subtle amber tint) */}
            <div className="glass-card rounded-[24px] p-5 bg-amber-500/[0.04] border-amber-200/60 hover:translate-y-[-2px] transition duration-200">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Pending / Queue</span>
                <div className="w-8 h-8 rounded-full bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-600">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                {loading ? (
                  <div className="h-8 w-20 bg-amber-200/40 animate-pulse rounded-lg" />
                ) : (
                  <div className="text-2xl sm:text-3xl font-black text-[#D97706] tracking-tight tabular-nums">
                    {(summary.pendingCount || 0).toLocaleString()}
                  </div>
                )}
                <div className="text-xs text-amber-600 mt-1">Awaiting fulfillment</div>
              </div>
            </div>

            {/* Failed & Refunded (Subtle red tint) */}
            <div className="glass-card rounded-[24px] p-5 bg-rose-500/[0.04] border-rose-200/60 hover:translate-y-[-2px] transition duration-200">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Failed & Refunded</span>
                <div className="w-8 h-8 rounded-full bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600">
                  <XCircle className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                {loading ? (
                  <div className="h-8 w-20 bg-rose-200/40 animate-pulse rounded-lg" />
                ) : (
                  <div className="text-2xl sm:text-3xl font-black text-[#DC2626] tracking-tight tabular-nums">
                    {((summary.failedCount || 0) + (summary.refundedCount || 0)).toLocaleString()}
                  </div>
                )}
                <div className="text-xs text-rose-600 mt-1">Requires review</div>
              </div>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="glass-card rounded-[24px] p-3 sm:p-4 shadow-sm">
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              {/* Search Form */}
              <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-lg">
                <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search Order ID, Reseller, Player ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full h-12 pl-11 pr-10 rounded-full bg-white/80 border border-purple-100 text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-400/50 focus:border-purple-300 transition shadow-inner"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    aria-label="Clear search"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </form>

              {/* Status Pill Tabs */}
              <div
                role="tablist"
                aria-label="Order status filters"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1"
              >
                {filterTabs.map((tab) => {
                  const isActive = statusFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setStatusFilter(tab.key)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs whitespace-nowrap transition active:scale-95 ${
                        isActive
                          ? 'btn-gradient text-white font-bold shadow-md shadow-purple-500/20'
                          : 'bg-white/70 hover:bg-white text-slate-600 hover:text-[#1E1B4B] border border-slate-200/60 font-semibold'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {tab.count !== undefined && (
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                            isActive ? 'bg-white/25 text-white' : 'bg-purple-100/80 text-purple-700'
                          }`}
                        >
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Action Message Alert */}
          {actionMessage && (
            <div
              className={`p-4 rounded-2xl text-xs flex items-center justify-between gap-3 shadow-md transition ${
                actionMessage.type === 'success'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border border-rose-200 text-rose-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {actionMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                )}
                <span className="font-semibold">{actionMessage.text}</span>
              </div>
              <button
                onClick={() => setActionMessage(null)}
                className="p-1 rounded-lg hover:bg-black/5 text-slate-500 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Desktop & Tablet Orders Table (hidden md:block) */}
          <div className="hidden md:block glass-card rounded-[24px] overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <caption className="sr-only">SakuraAPI Orders Table</caption>
                <thead className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border-b border-purple-100/80">
                  <tr className="text-[#64748B] text-[11px] font-bold uppercase tracking-wider">
                    <th scope="col" className="py-4 px-4">
                      Order ID & Date
                    </th>
                    <th scope="col" className="py-4 px-4">
                      Reseller
                    </th>
                    <th scope="col" className="py-4 px-4">
                      Game & Package
                    </th>
                    <th scope="col" className="py-4 px-4">
                      Player Target
                    </th>
                    <th scope="col" className="py-4 px-4 text-right">
                      Price / Cost
                    </th>
                    <th scope="col" className="py-4 px-4 text-right">
                      Profit
                    </th>
                    <th scope="col" className="py-4 px-4 text-center">
                      Status
                    </th>
                    <th scope="col" className="py-4 px-4 text-center">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-100/60">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-16 text-center text-[#64748B]">
                        <RefreshCw className="w-7 h-7 animate-spin mx-auto text-purple-600 mb-2" />
                        <span className="text-xs font-semibold">កំពុងទាញយកទិន្នន័យការបញ្ជាទិញ...</span>
                      </td>
                    </tr>
                  ) : orders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-16 text-center text-[#64748B]">
                        <Receipt className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                        <span className="text-xs font-medium">មិនមានការបញ្ជាទិញណាមួយត្រូវតាមលក្ខខណ្ឌស្វែងរកនោះទេ។</span>
                      </td>
                    </tr>
                  ) : (
                    orders.map((ord) => {
                      const amountNum = parseFloat(ord.amount || '0');
                      const costNum = parseFloat(ord.providerPrice || ord.cost || '0');
                      const profitNum = parseFloat(ord.profit || (amountNum - costNum).toFixed(2));
                      const marginPercent =
                        amountNum > 0 ? ((profitNum / amountNum) * 100).toFixed(1) : '0.0';
                      const { name, store, contact, avatarUrl, initial } = getResellerDetails(ord.reseller);
                      const isImgFailed = avatarUrl ? avatarErrors[avatarUrl] : true;

                      return (
                        <tr
                          key={ord.id}
                          onClick={() => setSelectedOrder(ord)}
                          className="even:bg-[#EDE9FE]/20 hover:bg-purple-500/[0.06] transition-colors duration-150 cursor-pointer"
                        >
                          {/* ORDER ID & DATE */}
                          <td className="py-3.5 px-4">
                            <div className="font-mono font-bold text-xs text-[#1E1B4B] flex items-center gap-1.5">
                              <span>{ord.orderNumber || ord.id.slice(0, 12)}</span>
                              <button
                                type="button"
                                aria-label="Copy Order ID"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopy(ord.orderNumber || ord.id, ord.id);
                                }}
                                className="p-1 rounded-md text-slate-400 hover:text-purple-600 hover:bg-purple-100/50 transition"
                              >
                                {copiedKey === ord.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            <div className="text-[11px] text-[#64748B] font-medium mt-0.5">
                              {new Date(ord.createdAt).toLocaleString()}
                            </div>
                          </td>

                          {/* RESELLER (With avatar/logo) */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-full ring-2 ring-purple-400/30 p-[1.5px] bg-gradient-to-tr from-purple-500 to-pink-500 shrink-0 overflow-hidden shadow-sm">
                                {avatarUrl && !isImgFailed ? (
                                  <img
                                    src={avatarUrl}
                                    alt={`${name} logo`}
                                    loading="lazy"
                                    onError={() => setAvatarErrors((prev) => ({ ...prev, [avatarUrl]: true }))}
                                    className="w-full h-full rounded-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full rounded-full bg-gradient-to-tr from-purple-600 to-pink-500 flex items-center justify-center text-white font-extrabold text-xs shadow-inner">
                                    {initial}
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-xs text-[#1E1B4B] truncate max-w-[150px]">
                                  {name}
                                </div>
                                <div className="text-[11px] font-semibold text-[#7C3AED] truncate max-w-[150px]">
                                  {store}
                                </div>
                                <div className="text-[10px] text-[#64748B] truncate max-w-[150px]">
                                  {contact}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* GAME & PACKAGE */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-lg bg-teal-100/80 border border-teal-200/60 flex items-center justify-center text-teal-700 shrink-0 shadow-sm">
                                <Gamepad2 className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-xs text-[#1E1B4B] truncate max-w-[140px]">
                                  {ord.game?.name || 'Custom Game'}
                                </div>
                                <div className="text-[11px] text-[#64748B] truncate max-w-[140px]">
                                  {ord.product?.name || ord.product?.code || 'Game Package'}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* PLAYER TARGET */}
                          <td className="py-3.5 px-4">
                            <div className="font-mono text-xs">
                              <span className="text-[#64748B] font-medium mr-1">ID:</span>
                              <span className="font-bold text-slate-800">{ord.playerId}</span>
                            </div>
                            {ord.zoneId && (
                              <div className="text-[10px] font-mono text-purple-600 font-semibold mt-0.5">
                                Zone: ({ord.zoneId})
                              </div>
                            )}
                            <div className="text-[10px] text-[#64748B] tabular-nums">
                              Cost: ${costNum.toFixed(2)}
                            </div>
                          </td>

                          {/* PRICE / COST */}
                          <td className="py-3.5 px-4 text-right">
                            <div className="font-extrabold text-slate-900 text-xs sm:text-sm tabular-nums">
                              ${amountNum.toFixed(2)}
                            </div>
                            <div className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
                              Cost: ${costNum.toFixed(2)}
                            </div>
                          </td>

                          {/* PROFIT */}
                          <td className="py-3.5 px-4 text-right">
                            <div
                              className={`font-black text-xs sm:text-sm tabular-nums ${
                                profitNum > 0
                                  ? 'text-[#16A34A]'
                                  : profitNum < 0
                                  ? 'text-[#DC2626]'
                                  : 'text-[#64748B]'
                              }`}
                            >
                              {profitNum >= 0 ? `+$${profitNum.toFixed(2)}` : `-$${Math.abs(profitNum).toFixed(2)}`}
                            </div>
                            <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-0.5">
                              {marginPercent}%
                            </div>
                          </td>

                          {/* STATUS */}
                          <td className="py-3.5 px-4 text-center">
                            {renderStatusBadge(ord.status)}
                          </td>

                          {/* ACTIONS */}
                          <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                aria-label="View Order Details"
                                title="View Details"
                                onClick={() => setSelectedOrder(ord)}
                                className="w-8 h-8 rounded-xl bg-purple-100/70 hover:bg-purple-600 text-purple-700 hover:text-white border border-purple-200/60 shadow-sm flex items-center justify-center transition active:scale-90"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>

                              {ord.status !== 'REFUNDED' && (
                                <button
                                  type="button"
                                  aria-label="Refund Order"
                                  title="Refund to Wallet"
                                  disabled={actionLoading}
                                  onClick={() => handleRefund(ord.id)}
                                  className="w-8 h-8 rounded-xl bg-amber-100/70 hover:bg-amber-600 text-amber-700 hover:text-white border border-amber-200/60 shadow-sm flex items-center justify-center transition active:scale-90 disabled:opacity-50"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div className="p-4 border-t border-purple-100/80 bg-white/40 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
              <div role="status" aria-live="polite">
                Showing{' '}
                <span className="font-bold text-[#1E1B4B]">
                  {pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}
                </span>{' '}
                –{' '}
                <span className="font-bold text-[#1E1B4B]">
                  {Math.min(pagination.page * pagination.limit, pagination.total)}
                </span>{' '}
                of <span className="font-bold text-[#1E1B4B]">{pagination.total}</span> orders
              </div>

              <div className="flex items-center gap-3">
                {/* Items Per Page Selector */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium">Rows:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="px-2.5 py-1 rounded-lg bg-white border border-purple-200 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-purple-400"
                  >
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>

                {/* Page Prev/Next */}
                <div className="flex items-center gap-1.5">
                  <button
                    disabled={pagination.page <= 1 || loading}
                    onClick={() => fetchOrders(pagination.page - 1, pageSize)}
                    className="p-1.5 rounded-xl bg-white border border-purple-200 hover:bg-purple-50 text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition shadow-sm"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2 font-bold text-[#1E1B4B]">
                    {pagination.page} / {pagination.totalPages || 1}
                  </span>
                  <button
                    disabled={pagination.page >= pagination.totalPages || loading}
                    onClick={() => fetchOrders(pagination.page + 1, pageSize)}
                    className="p-1.5 rounded-xl bg-white border border-purple-200 hover:bg-purple-50 text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition shadow-sm"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Card List (md:hidden) */}
          <div className="md:hidden space-y-3">
            {loading ? (
              <div className="glass-card rounded-[20px] p-8 text-center text-[#64748B]">
                <RefreshCw className="w-7 h-7 animate-spin mx-auto text-purple-600 mb-2" />
                <span className="text-xs font-semibold">កំពុងទាញយកទិន្នន័យ...</span>
              </div>
            ) : orders.length === 0 ? (
              <div className="glass-card rounded-[20px] p-8 text-center text-[#64748B]">
                <Receipt className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                <span className="text-xs font-medium">មិនមានការបញ្ជាទិញណាមួយទេ។</span>
              </div>
            ) : (
              orders.map((ord) => {
                const amountNum = parseFloat(ord.amount || '0');
                const costNum = parseFloat(ord.providerPrice || ord.cost || '0');
                const profitNum = parseFloat(ord.profit || (amountNum - costNum).toFixed(2));
                const { name, store, contact, avatarUrl, initial } = getResellerDetails(ord.reseller);
                const isImgFailed = avatarUrl ? avatarErrors[avatarUrl] : true;

                return (
                  <div
                    key={ord.id}
                    onClick={() => setSelectedOrder(ord)}
                    className="glass-card rounded-[20px] p-4 space-y-3 shadow-md hover:border-purple-300 transition cursor-pointer"
                  >
                    {/* TOP ROW: Order ID & Status */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono font-bold text-xs text-[#1E1B4B] truncate">
                          {ord.orderNumber || ord.id.slice(0, 14)}
                        </span>
                        <button
                          type="button"
                          aria-label="Copy Order ID"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopy(ord.orderNumber || ord.id, ord.id);
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-purple-600 transition"
                        >
                          {copiedKey === ord.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                      <div className="shrink-0">{renderStatusBadge(ord.status)}</div>
                    </div>

                    {/* SECOND ROW: Reseller Avatar & Store */}
                    <div className="flex items-center gap-2.5 pt-1 border-t border-purple-100/50">
                      <div className="w-8 h-8 rounded-full ring-2 ring-purple-400/30 p-[1px] bg-gradient-to-tr from-purple-500 to-pink-500 shrink-0 overflow-hidden">
                        {avatarUrl && !isImgFailed ? (
                          <img
                            src={avatarUrl}
                            alt={`${name} logo`}
                            loading="lazy"
                            onError={() => setAvatarErrors((prev) => ({ ...prev, [avatarUrl]: true }))}
                            className="w-full h-full rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full rounded-full bg-gradient-to-tr from-purple-600 to-pink-500 flex items-center justify-center text-white font-extrabold text-[11px]">
                            {initial}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-[#1E1B4B] truncate">{name}</div>
                        <div className="text-[10px] font-semibold text-[#7C3AED] truncate">{store}</div>
                      </div>
                    </div>

                    {/* THIRD ROW: Game & Package */}
                    <div className="flex items-center gap-2 bg-purple-50/50 p-2 rounded-xl">
                      <Gamepad2 className="w-4 h-4 text-purple-600 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-[#1E1B4B] truncate">
                          {ord.game?.name || 'Custom Game'}
                        </div>
                        <div className="text-[10px] text-[#64748B] truncate">
                          {ord.product?.name || ord.product?.code || 'Package'}
                        </div>
                      </div>
                    </div>

                    {/* FOURTH ROW: Player ID | Price | Profit */}
                    <div className="grid grid-cols-3 gap-2 text-xs pt-1 border-t border-purple-100/50">
                      <div>
                        <div className="text-[10px] text-[#64748B]">Player ID</div>
                        <div className="font-mono font-bold text-slate-800 truncate">{ord.playerId}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#64748B]">Price</div>
                        <div className="font-extrabold text-slate-900 tabular-nums">${amountNum.toFixed(2)}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#64748B]">Profit</div>
                        <div
                          className={`font-black tabular-nums ${
                            profitNum > 0 ? 'text-[#16A34A]' : profitNum < 0 ? 'text-[#DC2626]' : 'text-slate-500'
                          }`}
                        >
                          {profitNum >= 0 ? `+$${profitNum.toFixed(2)}` : `-$${Math.abs(profitNum).toFixed(2)}`}
                        </div>
                      </div>
                    </div>

                    {/* BOTTOM ROW: Date left | Actions right */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-purple-100/50">
                      <div className="text-[10px] text-[#64748B]">
                        {new Date(ord.createdAt).toLocaleString()}
                      </div>

                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label="View Order Details"
                          onClick={() => setSelectedOrder(ord)}
                          className="px-3 py-1.5 rounded-full bg-purple-100 text-purple-700 font-bold text-xs flex items-center gap-1 active:scale-95"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>

                        {ord.status !== 'REFUNDED' && (
                          <button
                            type="button"
                            aria-label="Refund Order"
                            disabled={actionLoading}
                            onClick={() => handleRefund(ord.id)}
                            className="px-3 py-1.5 rounded-full bg-amber-100 text-amber-700 font-bold text-xs flex items-center gap-1 active:scale-95 disabled:opacity-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Refund</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {/* Mobile Pagination */}
            {pagination.totalPages > 1 && (
              <div className="glass-card rounded-[20px] p-3 flex items-center justify-between text-xs text-[#64748B]">
                <button
                  disabled={pagination.page <= 1 || loading}
                  onClick={() => fetchOrders(pagination.page - 1, pageSize)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-purple-200 text-[#1E1B4B] font-bold disabled:opacity-40"
                >
                  Prev
                </button>
                <span className="font-semibold">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <button
                  disabled={pagination.page >= pagination.totalPages || loading}
                  onClick={() => fetchOrders(pagination.page + 1, pageSize)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-purple-200 text-[#1E1B4B] font-bold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </main>

        {/* Order Detail Slide-Out Panel / Modal */}
        {selectedOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-end">
            {/* Backdrop */}
            <div
              onClick={() => setSelectedOrder(null)}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
            />

            {/* Slide-out Sheet */}
            <div className="relative w-full max-w-lg h-full bg-white/95 backdrop-blur-2xl border-l border-white/80 shadow-2xl p-6 sm:p-8 space-y-6 overflow-y-auto z-10 animate-fade-in">
              {/* Close Button */}
              <button
                type="button"
                aria-label="Close details"
                onClick={() => setSelectedOrder(null)}
                className="absolute top-5 right-5 p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Header */}
              <div className="space-y-1 pr-8">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-[#7C3AED]">
                    ORDER #{selectedOrder.orderNumber || selectedOrder.id}
                  </span>
                  {renderStatusBadge(selectedOrder.status)}
                </div>
                <h3 className="text-xl font-extrabold text-[#1E1B4B]">ព័ត៌មានលម្អិតនៃការបញ្ជាទិញ</h3>
                <p className="text-xs text-[#64748B]">
                  កាលបរិច្ឆេទ: {new Date(selectedOrder.createdAt).toLocaleString()}
                </p>
              </div>

              {/* Reseller Info Card */}
              {(() => {
                const { name, store, contact, avatarUrl, initial } = getResellerDetails(selectedOrder.reseller);
                const isImgFailed = avatarUrl ? avatarErrors[avatarUrl] : true;

                return (
                  <div className="p-4 rounded-2xl bg-purple-50/60 border border-purple-100 flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full ring-2 ring-purple-400/40 p-[2px] bg-gradient-to-tr from-purple-500 to-pink-500 shrink-0 overflow-hidden shadow-sm">
                      {avatarUrl && !isImgFailed ? (
                        <img
                          src={avatarUrl}
                          alt={`${name} logo`}
                          loading="lazy"
                          onError={() => setAvatarErrors((prev) => ({ ...prev, [avatarUrl]: true }))}
                          className="w-full h-full rounded-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full rounded-full bg-gradient-to-tr from-purple-600 to-pink-500 flex items-center justify-center text-white font-extrabold text-base">
                          {initial}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-purple-700">
                        Reseller Information
                      </div>
                      <div className="text-sm font-extrabold text-[#1E1B4B] truncate">{name}</div>
                      <div className="text-xs font-semibold text-purple-600 truncate">{store}</div>
                      <div className="text-xs text-[#64748B] truncate">{contact}</div>
                    </div>
                  </div>
                );
              })()}

              {/* Game & Product Information */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
                <div className="font-bold text-[#1E1B4B] flex items-center gap-2">
                  <Gamepad2 className="w-4 h-4 text-purple-600" />
                  <span>ព័ត៌មានហ្គេម & កញ្ចប់ទំនិញ</span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-[#64748B]">
                  <div>
                    <span className="block text-[10px] uppercase font-bold text-slate-400">ហ្គេម</span>
                    <span className="font-bold text-slate-800">{selectedOrder.game?.name || 'Game'}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase font-bold text-slate-400">កញ្ចប់</span>
                    <span className="font-bold text-purple-700">{selectedOrder.product?.name || 'Package'}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase font-bold text-slate-400">Player Target</span>
                    <span className="font-mono font-bold text-emerald-600">{selectedOrder.playerId}</span>
                  </div>
                  {selectedOrder.zoneId && (
                    <div>
                      <span className="block text-[10px] uppercase font-bold text-slate-400">Zone / Server</span>
                      <span className="font-mono font-bold text-slate-800">{selectedOrder.zoneId}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Financial Breakdown */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-purple-500/10 via-pink-500/5 to-purple-500/5 border border-purple-200/70 grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="text-[10px] font-bold text-[#64748B] uppercase">Reseller Price</div>
                  <div className="text-base font-black text-[#1E1B4B] mt-1 tabular-nums">
                    ${parseFloat(selectedOrder.amount || '0').toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[#64748B] uppercase">Provider Cost</div>
                  <div className="text-base font-black text-slate-600 mt-1 tabular-nums">
                    ${parseFloat(selectedOrder.providerPrice || selectedOrder.cost || '0').toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[#16A34A] uppercase">Net Profit</div>
                  <div className="text-base font-black text-[#16A34A] mt-1 tabular-nums">
                    +${parseFloat(selectedOrder.profit || '0').toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Provider Response Logs */}
              {selectedOrder.providerResponse && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[#1E1B4B]">Upstream Provider Response:</div>
                  <pre className="p-3 rounded-2xl bg-slate-900 text-slate-200 text-[11px] font-mono overflow-x-auto max-h-36">
                    {JSON.stringify(selectedOrder.providerResponse, null, 2)}
                  </pre>
                </div>
              )}

              {/* Admin Actions */}
              <div className="pt-4 border-t border-purple-100 space-y-3">
                <div className="text-xs font-bold text-[#1E1B4B] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-purple-600" />
                  <span>Admin Manual Actions</span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <select
                      value={newStatus || selectedOrder.status}
                      onChange={(e) => setNewStatus(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-white border border-purple-200 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-400"
                    >
                      <option value="SUCCESS">SUCCESS</option>
                      <option value="PENDING">PENDING</option>
                      <option value="PROCESSING">PROCESSING</option>
                      <option value="FAILED">FAILED</option>
                      <option value="REFUNDED">REFUNDED</option>
                    </select>

                    <button
                      onClick={() => handleUpdateStatus(selectedOrder.id, newStatus || selectedOrder.status)}
                      disabled={actionLoading || (newStatus === selectedOrder.status && !newStatus)}
                      className="btn-gradient px-4 py-2 rounded-xl text-xs font-bold text-white shadow-md shadow-purple-500/20 active:scale-95 disabled:opacity-50"
                    >
                      Save Status
                    </button>
                  </div>

                  {selectedOrder.status !== 'REFUNDED' && (
                    <button
                      onClick={() => handleRefund(selectedOrder.id)}
                      disabled={actionLoading}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md shadow-rose-600/20 active:scale-95 transition disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Refund to Wallet</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
