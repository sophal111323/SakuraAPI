'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import AuthGuard from '@/components/AuthGuard';
import { useAuth } from '@/context/AuthContext';
import {
  History,
  Search,
  RefreshCw,
  ArrowDownCircle,
  ArrowUpCircle,
  ShoppingCart,
  RotateCcw,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Copy,
  Check,
  FileText,
  Sparkles,
} from 'lucide-react';

interface TransactionItem {
  id: string;
  resellerId: string;
  reseller?: {
    id: string;
    companyName: string;
    balance: string;
    currency: string;
    user?: {
      name: string;
      email: string;
      telegram: string;
    };
  };
  type: 'ADMIN_CREDIT' | 'ADMIN_DEBIT' | 'ORDER_PAYMENT' | 'ORDER_REFUND';
  amount: string;
  balanceBefore: string;
  balanceAfter: string;
  referenceId?: string;
  note?: string;
  createdAt: string;
}

const FILTER_OPTIONS = [
  { key: 'ALL', label: 'ALL' },
  { key: 'ADMIN_CREDIT', label: 'ADMIN CREDIT' },
  { key: 'ADMIN_DEBIT', label: 'ADMIN DEBIT' },
  { key: 'ORDER_PAYMENT', label: 'ORDER PAYMENT' },
  { key: 'ORDER_REFUND', label: 'ORDER REFUND' },
] as const;

export default function AdminTransactionsPage() {
  const { token } = useAuth();
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [summary, setSummary] = useState({
    totalCredited: '0.00',
    totalDebited: '0.00',
    netBalanceChange: '0.00',
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [pageSize, setPageSize] = useState<number>(25);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);

  const fetchTransactions = async (page = 1, customLimit = pageSize) => {
    setLoading(true);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
      const authToken =
        token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

      const params = new URLSearchParams({
        page: page.toString(),
        limit: customLimit.toString(),
      });
      if (typeFilter !== 'ALL') params.append('type', typeFilter);
      if (searchTerm.trim()) params.append('search', searchTerm.trim());

      const res = await fetch(`${apiUrl}/admin/transactions?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (res.ok) {
        const json = await res.json();
        const data = json.data || json;
        setTransactions(data.items || []);
        if (data.summary) setSummary(data.summary);
        if (data.pagination) setPagination(data.pagination);
      } else {
        setTransactions([]);
      }
    } catch (err: any) {
      console.error('Failed to fetch transactions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions(1, pageSize);
  }, [typeFilter, pageSize]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchTransactions(1, pageSize);
  };

  const handleCopy = (text: string, key: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const toggleExpandRow = (id: string) => {
    setExpandedRowId((prev) => (prev === id ? null : id));
  };

  // Compute filter badge counts from loaded items & total pagination count
  const filterCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: typeFilter === 'ALL' ? pagination.total : transactions.length,
      ADMIN_CREDIT: 0,
      ADMIN_DEBIT: 0,
      ORDER_PAYMENT: 0,
      ORDER_REFUND: 0,
    };
    transactions.forEach((tx) => {
      if (counts[tx.type] !== undefined) {
        counts[tx.type] += 1;
      }
    });
    if (typeFilter !== 'ALL') {
      counts[typeFilter] = pagination.total;
    }
    return counts;
  }, [transactions, pagination.total, typeFilter]);

  // Semantic Transaction Type Badge (never color-alone; always paired with distinct icon)
  const getTypeBadge = (type: string) => {
    switch (type) {
      case 'ADMIN_CREDIT':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#DCFCE7] text-[#16A34A] border border-emerald-300/70 shadow-sm transition-transform duration-200 group-hover:scale-[1.03]">
            <ArrowDownCircle className="w-3.5 h-3.5 shrink-0" />
            <span>ADMIN TOP-UP</span>
          </span>
        );
      case 'ADMIN_DEBIT':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#FEE2E2] text-[#DC2626] border border-red-300/70 shadow-sm transition-transform duration-200 group-hover:scale-[1.03]">
            <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
            <span>ADMIN DEBIT</span>
          </span>
        );
      case 'ORDER_PAYMENT':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#D97706] border border-amber-300/70 shadow-sm transition-transform duration-200 group-hover:scale-[1.03]">
            <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
            <span>ORDER PAYMENT</span>
          </span>
        );
      case 'ORDER_REFUND':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#DBEAFE] text-[#2563EB] border border-blue-300/70 shadow-sm transition-transform duration-200 group-hover:scale-[1.03]">
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>ORDER REFUND</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#EDE9FE] text-[#7C3AED] border border-[#C4B5FD]">
            <span>{type}</span>
          </span>
        );
    }
  };

  // Calculate visible entry range
  const startEntry =
    pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endEntry = Math.min(pagination.page * pagination.limit, pagination.total);

  // Page numbers for desktop pagination pills
  const pageNumbers = useMemo(() => {
    const total = Math.max(1, pagination.totalPages);
    const current = pagination.page;
    const pages: number[] = [];
    const start = Math.max(1, current - 2);
    const end = Math.min(total, start + 4);
    for (let i = Math.max(1, end - 4); i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }, [pagination.page, pagination.totalPages]);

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
          {/* ================= PAGE HEADER ================= */}
          <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2 animate-fade-up">
            <div>
              {/* Glass Pill Badge */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/75 backdrop-blur-md border border-[#EDE9FE] text-[#7C3AED] text-xs font-bold mb-3 shadow-[0_4px_16px_rgba(124,58,237,0.08)]">
                <RotateCcw className="w-3.5 h-3.5 text-[#7C3AED]" />
                <span>Financial Audit Ledger</span>
              </div>

              {/* Main Title */}
              <h1 className="text-2xl sm:text-3xl lg:text-[32px] font-extrabold text-[#1E1B4B] tracking-tight khmer-leading">
                កំណត់ត្រាហិរញ្ញវត្ថុ &amp; ចលនាតេសាលុយ (Transactions)
              </h1>

              {/* Subtitle */}
              <p className="text-xs sm:text-sm text-[#64748B] mt-1.5 leading-relaxed khmer-leading">
                ប្រវត្តិនៃការបញ្ចូលលុយ កាត់លុយ បង់ប្រាក់បញ្ជាទិញ និងបង្វែរប្រាក់ត្រឡប់មកវិញ (Audit Trail)
              </p>
            </div>

            {/* Right-aligned Refresh Ledger Gradient Pill Button */}
            <div className="flex items-center gap-3 self-start md:self-auto">
              <button
                type="button"
                onClick={() => fetchTransactions(pagination.page, pageSize)}
                disabled={loading}
                aria-label="Refresh Ledger"
                className="btn-gradient min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold text-white shadow-[0_8px_24px_rgba(124,58,237,0.28)] transition-all active:scale-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh Ledger</span>
              </button>
            </div>
          </header>

          {/* ================= STATS BENTO ROW (4 Equal Glass Cards) ================= */}
          <section
            aria-label="Ledger Summary Statistics"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            {/* Card 1: Total Entries */}
            <div className="glass-card glass-card-hover rounded-[24px] p-5 flex flex-col justify-between">
              <span className="text-[11px] uppercase tracking-wide text-[#64748B] font-bold">
                Total Entries
              </span>
              {loading ? (
                <div className="my-2 h-8 w-24 rounded-xl bg-gradient-to-r from-[#EDE9FE] via-[#F3E8FF] to-[#EDE9FE] animate-pulse" />
              ) : (
                <div className="font-num text-2xl sm:text-3xl font-extrabold text-[#1E1B4B] mt-1.5 tabular-nums">
                  {pagination.total.toLocaleString()}
                </div>
              )}
              <div className="text-xs font-semibold text-[#7C3AED] mt-1.5">
                Recorded balance events
              </div>
            </div>

            {/* Card 2: Total Credited */}
            <div className="glass-card glass-card-hover rounded-[24px] p-5 flex flex-col justify-between">
              <span className="text-[11px] uppercase tracking-wide text-[#64748B] font-bold">
                Total Credited
              </span>
              {loading ? (
                <div className="my-2 h-8 w-32 rounded-xl bg-gradient-to-r from-[#EDE9FE] via-[#F3E8FF] to-[#EDE9FE] animate-pulse" />
              ) : (
                <div className="font-num text-2xl sm:text-3xl font-extrabold text-[#16A34A] mt-1.5 tabular-nums">
                  +${parseFloat(summary.totalCredited || '0').toFixed(2)}
                </div>
              )}
              <div className="text-xs font-semibold text-[#16A34A] mt-1.5">
                Top-ups &amp; Refunds
              </div>
            </div>

            {/* Card 3: Total Debited */}
            <div className="glass-card glass-card-hover rounded-[24px] p-5 flex flex-col justify-between">
              <span className="text-[11px] uppercase tracking-wide text-[#64748B] font-bold">
                Total Debited
              </span>
              {loading ? (
                <div className="my-2 h-8 w-32 rounded-xl bg-gradient-to-r from-[#EDE9FE] via-[#F3E8FF] to-[#EDE9FE] animate-pulse" />
              ) : (
                <div className="font-num text-2xl sm:text-3xl font-extrabold text-[#DC2626] mt-1.5 tabular-nums">
                  -${parseFloat(summary.totalDebited || '0').toFixed(2)}
                </div>
              )}
              <div className="text-xs font-semibold text-[#DC2626] mt-1.5">
                Orders &amp; Deductions
              </div>
            </div>

            {/* Card 4: Net Flow */}
            <div className="glass-card glass-card-hover rounded-[24px] p-5 flex flex-col justify-between">
              <span className="text-[11px] uppercase tracking-wide text-[#64748B] font-bold">
                Net Flow
              </span>
              {loading ? (
                <div className="my-2 h-8 w-32 rounded-xl bg-gradient-to-r from-[#EDE9FE] via-[#F3E8FF] to-[#EDE9FE] animate-pulse" />
              ) : (
                <div className="font-num text-2xl sm:text-3xl font-extrabold text-[#7C3AED] mt-1.5 tabular-nums">
                  ${parseFloat(summary.netBalanceChange || '0').toFixed(2)}
                </div>
              )}
              <div className="text-xs font-semibold text-[#64748B] mt-1.5">
                Reseller wallet net change
              </div>
            </div>
          </section>

          {/* ================= SEARCH & FILTER BAR (Glass Card, Full Width) ================= */}
          <section
            aria-label="Search and Filter Transactions"
            className="glass-card rounded-[24px] p-4 sm:p-5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4"
          >
            {/* Left: 48px Rounded-Full Glass Search Input */}
            <form onSubmit={handleSearchSubmit} className="relative w-full lg:w-96 shrink-0">
              <Search className="w-4 h-4 text-[#7C3AED] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search Reseller, Reference ID, Note..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Search Reseller, Reference ID, or Note"
                className="w-full h-12 pl-11 pr-24 rounded-full bg-white/85 border border-[#EDE9FE] text-xs sm:text-sm font-medium text-[#1E1B4B] placeholder-[#64748B] shadow-[inset_0_1px_2px_rgba(124,58,237,0.05)] focus:outline-none focus:bg-white focus:border-[#7C3AED] focus:ring-4 focus:ring-[#7C3AED]/15 transition-all"
              />
              <button
                type="submit"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 px-3.5 rounded-full bg-[#EDE9FE] hover:bg-[#DDD6FE] text-[#7C3AED] text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
              >
                Search
              </button>
            </form>

            {/* Right: Horizontally Scrollable Filter Pill Radio Group */}
            <div
              role="radiogroup"
              aria-label="Filter by Transaction Type"
              className="flex items-center gap-2 overflow-x-auto w-full lg:w-auto px-1 py-1 no-scrollbar"
            >
              {FILTER_OPTIONS.map((opt) => {
                const active = typeFilter === opt.key;
                const count = filterCounts[opt.key] ?? 0;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setTypeFilter(opt.key)}
                    className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                      active
                        ? 'btn-gradient text-white shadow-[0_6px_20px_rgba(124,58,237,0.28)]'
                        : 'bg-white/80 hover:bg-white text-[#64748B] hover:text-[#1E1B4B] border border-[#EDE9FE]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`font-num text-[10px] font-extrabold px-2 py-0.5 rounded-full tabular-nums ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-[#F4F0FF] text-[#7C3AED]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* ================= TRANSACTIONS LEDGER CARD ================= */}
          <section className="glass-card rounded-[26px] overflow-hidden">
            {/* -------- DESKTOP & TABLET TABLE VIEW (md and up) -------- */}
            <div className="hidden md:block relative overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <caption className="sr-only">
                  Financial Audit Ledger Transactions Table
                </caption>
                <thead className="sticky top-0 z-10 bg-[#FAF8FF]/95 backdrop-blur-md border-b border-[#EDE9FE] text-[#64748B] text-[11px] font-bold uppercase tracking-widest">
                  <tr>
                    <th scope="col" className="py-4 px-5">
                      Date &amp; Time
                    </th>
                    <th scope="col" className="py-4 px-5">
                      Reseller
                    </th>
                    <th scope="col" className="py-4 px-5">
                      Transaction Type
                    </th>
                    <th scope="col" className="py-4 px-5 text-right">
                      Amount
                    </th>
                    <th scope="col" className="py-4 px-5 text-center">
                      Balance Transition
                    </th>
                    <th scope="col" className="py-4 px-5">
                      Note / Reference
                    </th>
                    <th scope="col" className="py-4 px-3 text-right">
                      <span className="sr-only">Expand Details</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE9FE]">
                  {loading ? (
                    Array.from({ length: 5 }).map((_, idx) => (
                      <tr key={idx} className="bg-white/40">
                        <td className="py-4 px-5">
                          <div className="h-4 w-24 rounded bg-[#EDE9FE] animate-pulse mb-1.5" />
                          <div className="h-3 w-16 rounded bg-[#F3E8FF] animate-pulse" />
                        </td>
                        <td className="py-4 px-5">
                          <div className="h-4 w-32 rounded bg-[#EDE9FE] animate-pulse mb-1.5" />
                          <div className="h-3 w-20 rounded bg-[#F3E8FF] animate-pulse" />
                        </td>
                        <td className="py-4 px-5">
                          <div className="h-6 w-28 rounded-full bg-[#EDE9FE] animate-pulse" />
                        </td>
                        <td className="py-4 px-5 text-right">
                          <div className="h-5 w-16 ml-auto rounded bg-[#EDE9FE] animate-pulse" />
                        </td>
                        <td className="py-4 px-5 text-center">
                          <div className="h-6 w-32 mx-auto rounded-full bg-[#EDE9FE] animate-pulse" />
                        </td>
                        <td className="py-4 px-5">
                          <div className="h-4 w-44 rounded bg-[#EDE9FE] animate-pulse" />
                        </td>
                        <td className="py-4 px-3" />
                      </tr>
                    ))
                  ) : transactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-16 text-center text-[#64748B]">
                        <div className="w-12 h-12 rounded-2xl bg-[#EDE9FE]/80 border border-[#C4B5FD]/60 flex items-center justify-center mx-auto mb-3 text-[#7C3AED]">
                          <History className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-bold text-[#1E1B4B] khmer-leading">
                          មិនទាន់មានទិន្នន័យប្រតិបត្តិការណាមួយឡើយ។
                        </p>
                        <p className="text-xs text-[#64748B] mt-1">
                          Try adjusting your search query or transaction type filter.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    transactions.map((tx, index) => {
                      const isCredit =
                        tx.type === 'ADMIN_CREDIT' || tx.type === 'ORDER_REFUND';
                      const amtNum = parseFloat(tx.amount || '0');
                      const beforeNum = parseFloat(tx.balanceBefore || '0');
                      const afterNum = parseFloat(tx.balanceAfter || '0');
                      const isExpanded = expandedRowId === tx.id;
                      const rawNote = tx.note || 'No note';
                      const truncatedNote =
                        rawNote.length > 40 ? `${rawNote.slice(0, 40)}…` : rawNote;

                      return (
                        <React.Fragment key={tx.id}>
                          <tr
                            onClick={() => toggleExpandRow(tx.id)}
                            className={`group cursor-pointer transition-colors ${
                              index % 2 === 1
                                ? 'bg-[#EDE9FE]/30'
                                : 'bg-white/45'
                            } hover:bg-[#EDE9FE]/65`}
                          >
                            {/* DATE & TIME */}
                            <td className="py-4 px-5 tabular-nums whitespace-nowrap">
                              <div className="font-bold text-[#1E1B4B]">
                                {new Date(tx.createdAt).toLocaleDateString()}
                              </div>
                              <div className="text-[11px] text-[#64748B] mt-0.5">
                                {new Date(tx.createdAt).toLocaleTimeString()}
                              </div>
                            </td>

                            {/* RESELLER */}
                            <td className="py-4 px-5">
                              <div className="font-bold text-[#1E1B4B]">
                                {tx.reseller?.companyName ||
                                  tx.reseller?.user?.name ||
                                  'Reseller'}
                              </div>
                              <div className="text-[11px] text-[#64748B] mt-0.5">
                                {tx.reseller?.user?.telegram ||
                                  tx.reseller?.user?.email ||
                                  'N/A'}
                              </div>
                            </td>

                            {/* TRANSACTION TYPE */}
                            <td className="py-4 px-5 whitespace-nowrap">
                              {getTypeBadge(tx.type)}
                            </td>

                            {/* AMOUNT */}
                            <td className="py-4 px-5 text-right tabular-nums whitespace-nowrap">
                              <span
                                className={`font-num text-sm font-extrabold ${
                                  amtNum === 0
                                    ? 'text-[#64748B]'
                                    : isCredit
                                    ? 'text-[#16A34A]'
                                    : 'text-[#DC2626]'
                                }`}
                              >
                                {amtNum === 0 ? '' : isCredit ? '+' : '-'}$
                                {amtNum.toFixed(2)}
                              </span>
                            </td>

                            {/* BALANCE TRANSITION */}
                            <td className="py-4 px-5 text-center tabular-nums whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5 font-num text-[11px] px-3 py-1 rounded-full bg-white/85 border border-[#EDE9FE] text-[#64748B] shadow-sm">
                                <span>${beforeNum.toFixed(2)}</span>
                                <ArrowRight className="w-3 h-3 text-[#7C3AED]" />
                                <span className="font-bold text-[#1E1B4B]">
                                  ${afterNum.toFixed(2)}
                                </span>
                              </div>
                            </td>

                            {/* NOTE / REFERENCE */}
                            <td className="py-4 px-5 max-w-[260px]">
                              <div
                                title={rawNote}
                                className="text-[#1E1B4B] font-medium truncate"
                              >
                                {truncatedNote}
                              </div>
                              {tx.referenceId && (
                                <div className="text-[11px] font-mono text-[#64748B] truncate flex items-center gap-1.5 mt-0.5">
                                  <span title={tx.referenceId}>
                                    Ref: {tx.referenceId}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) =>
                                      handleCopy(tx.referenceId!, tx.id, e)
                                    }
                                    aria-label="Copy Reference ID"
                                    className="p-1 rounded hover:bg-[#EDE9FE] text-[#7C3AED] transition"
                                  >
                                    {copiedKey === tx.id ? (
                                      <Check className="w-3 h-3 text-[#16A34A]" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              )}
                            </td>

                            {/* EXPAND BUTTON */}
                            <td className="py-4 px-3 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleExpandRow(tx.id);
                                }}
                                aria-expanded={isExpanded}
                                aria-label="Toggle full transaction details"
                                className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#7C3AED] hover:bg-[#EDE9FE] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                              >
                                <ChevronRight
                                  className={`w-4 h-4 transition-transform duration-200 ${
                                    isExpanded ? 'rotate-90' : ''
                                  }`}
                                />
                              </button>
                            </td>
                          </tr>

                          {/* Expanded Inline Detail Accordion Row */}
                          {isExpanded && (
                            <tr className="bg-[#F4F0FF]/80">
                              <td colSpan={7} className="p-5">
                                <div className="rounded-2xl bg-white/90 border border-[#C4B5FD]/70 p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs shadow-sm">
                                  <div>
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                                      Transaction Record ID
                                    </span>
                                    <div className="font-mono font-bold text-[#1E1B4B] mt-1 flex items-center gap-2">
                                      <span className="break-all">{tx.id}</span>
                                      <button
                                        type="button"
                                        onClick={(e) =>
                                          handleCopy(tx.id, `id-${tx.id}`, e)
                                        }
                                        aria-label="Copy Transaction ID"
                                        className="p-1 rounded-md bg-[#EDE9FE] text-[#7C3AED]"
                                      >
                                        {copiedKey === `id-${tx.id}` ? (
                                          <Check className="w-3 h-3 text-[#16A34A]" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                      </button>
                                    </div>
                                  </div>

                                  <div>
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                                      Reference ID
                                    </span>
                                    <div className="font-mono font-semibold text-[#7C3AED] mt-1 break-all">
                                      {tx.referenceId || 'None'}
                                    </div>
                                  </div>

                                  <div>
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                                      Full Audit Note
                                    </span>
                                    <div className="text-[#1E1B4B] font-medium mt-1 leading-relaxed break-words">
                                      {rawNote}
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* -------- MOBILE CARD LIST VIEW (below md, zero horizontal scroll) -------- */}
            <div className="md:hidden p-4 space-y-3">
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-white/75 border border-[#EDE9FE] p-4 space-y-3 animate-pulse"
                  >
                    <div className="flex justify-between">
                      <div className="h-3.5 w-28 rounded bg-[#EDE9FE]" />
                      <div className="h-4 w-16 rounded bg-[#EDE9FE]" />
                    </div>
                    <div className="flex justify-between">
                      <div className="h-4 w-32 rounded bg-[#EDE9FE]" />
                      <div className="h-6 w-24 rounded-full bg-[#EDE9FE]" />
                    </div>
                    <div className="h-3.5 w-full rounded bg-[#F3E8FF]" />
                  </div>
                ))
              ) : transactions.length === 0 ? (
                <div className="py-12 text-center text-[#64748B]">
                  <History className="w-8 h-8 mx-auto text-[#7C3AED] mb-2 opacity-70" />
                  <p className="text-sm font-bold text-[#1E1B4B] khmer-leading">
                    មិនទាន់មានទិន្នន័យប្រតិបត្តិការណាមួយឡើយ។
                  </p>
                </div>
              ) : (
                transactions.map((tx) => {
                  const isCredit =
                    tx.type === 'ADMIN_CREDIT' || tx.type === 'ORDER_REFUND';
                  const amtNum = parseFloat(tx.amount || '0');
                  const beforeNum = parseFloat(tx.balanceBefore || '0');
                  const afterNum = parseFloat(tx.balanceAfter || '0');
                  const isExpanded = expandedRowId === tx.id;
                  const rawNote = tx.note || 'No note';

                  return (
                    <div
                      key={tx.id}
                      onClick={() => toggleExpandRow(tx.id)}
                      className="rounded-2xl bg-white/80 backdrop-blur-md border border-[#EDE9FE] p-4 shadow-[0_4px_18px_rgba(124,58,237,0.06)] transition-all active:scale-[0.99] cursor-pointer space-y-2.5"
                    >
                      {/* Top Row: Date/Time (left) + Amount (right) */}
                      <div className="flex items-center justify-between gap-2 tabular-nums">
                        <span className="text-[11px] font-medium text-[#64748B]">
                          {new Date(tx.createdAt).toLocaleDateString()} &bull;{' '}
                          {new Date(tx.createdAt).toLocaleTimeString()}
                        </span>
                        <span
                          className={`font-num text-sm font-extrabold ${
                            amtNum === 0
                              ? 'text-[#64748B]'
                              : isCredit
                              ? 'text-[#16A34A]'
                              : 'text-[#DC2626]'
                          }`}
                        >
                          {amtNum === 0 ? '' : isCredit ? '+' : '-'}$
                          {amtNum.toFixed(2)}
                        </span>
                      </div>

                      {/* Second Row: Reseller Name + Type Badge */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[#1E1B4B] truncate">
                            {tx.reseller?.companyName ||
                              tx.reseller?.user?.name ||
                              'Reseller'}
                          </div>
                          <div className="text-[11px] text-[#64748B] truncate">
                            {tx.reseller?.user?.telegram ||
                              tx.reseller?.user?.email ||
                              'N/A'}
                          </div>
                        </div>
                        <div className="shrink-0">{getTypeBadge(tx.type)}</div>
                      </div>

                      {/* Third Row: Balance Transition + Truncated Note */}
                      <div className="pt-2 border-t border-[#EDE9FE] flex items-center justify-between gap-2 text-[11px]">
                        <div className="inline-flex items-center gap-1 font-num text-[#64748B] tabular-nums shrink-0">
                          <span>${beforeNum.toFixed(2)}</span>
                          <ArrowRight className="w-3 h-3 text-[#7C3AED]" />
                          <span className="font-bold text-[#1E1B4B]">
                            ${afterNum.toFixed(2)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 min-w-0 text-[#64748B]">
                          <span className="truncate">{rawNote}</span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-[#7C3AED] shrink-0 transition-transform ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </div>
                      </div>

                      {/* Expanded Mobile Details */}
                      {isExpanded && (
                        <div className="pt-2.5 mt-2 border-t border-[#EDE9FE] text-xs space-y-2 bg-[#FAF8FF] -mx-4 -mb-4 p-4 rounded-b-2xl">
                          <div>
                            <span className="text-[10px] font-bold uppercase text-[#64748B]">
                              Full Note:
                            </span>
                            <p className="text-[#1E1B4B] font-medium mt-0.5 break-words">
                              {rawNote}
                            </p>
                          </div>
                          {tx.referenceId && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] text-[#7C3AED] break-all">
                                Ref: {tx.referenceId}
                              </span>
                              <button
                                type="button"
                                onClick={(e) =>
                                  handleCopy(tx.referenceId!, tx.id, e)
                                }
                                className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#EDE9FE] text-[#7C3AED] text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                              >
                                {copiedKey === tx.id ? (
                                  <Check className="w-3 h-3 text-[#16A34A]" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>Copy</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* ================= PAGINATION BAR ================= */}
            <div className="p-4 sm:p-5 border-t border-[#EDE9FE] bg-white/60 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
              {/* Left: Showing X-Y of Z entries + Items-per-page selector */}
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
                <div
                  role="status"
                  aria-live="polite"
                  className="text-[#64748B] font-medium tabular-nums"
                >
                  Showing{' '}
                  <span className="font-bold text-[#1E1B4B]">{startEntry}</span>–
                  <span className="font-bold text-[#1E1B4B]">{endEntry}</span> of{' '}
                  <span className="font-bold text-[#7C3AED]">
                    {pagination.total}
                  </span>{' '}
                  entries
                </div>

                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="ledger-page-size"
                    className="text-[11px] text-[#64748B] font-semibold"
                  >
                    Rows:
                  </label>
                  <select
                    id="ledger-page-size"
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="h-9 px-2.5 rounded-full bg-white border border-[#EDE9FE] text-xs font-bold text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                  >
                    <option value={20}>20</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>
              </div>

              {/* Right: Mobile Simplified "< Page X of Y >" + Desktop Page Pills */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1 || loading}
                  onClick={() => fetchTransactions(pagination.page - 1, pageSize)}
                  aria-label="Previous Page"
                  className="min-h-[44px] min-w-[44px] px-3 rounded-full bg-white/85 hover:bg-white border border-[#EDE9FE] text-[#1E1B4B] font-bold inline-flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">Prev</span>
                </button>

                {/* Mobile Indicator */}
                <span className="sm:hidden font-num text-xs font-bold text-[#1E1B4B] px-2 tabular-nums">
                  Page {pagination.page} of {Math.max(1, pagination.totalPages)}
                </span>

                {/* Desktop Page Number Pills */}
                <div className="hidden sm:flex items-center gap-1.5">
                  {pageNumbers.map((pageNum) => {
                    const isCurrent = pageNum === pagination.page;
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => fetchTransactions(pageNum, pageSize)}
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
                  disabled={pagination.page >= pagination.totalPages || loading}
                  onClick={() => fetchTransactions(pagination.page + 1, pageSize)}
                  aria-label="Next Page"
                  className="min-h-[44px] min-w-[44px] px-3 rounded-full bg-white/85 hover:bg-white border border-[#EDE9FE] text-[#1E1B4B] font-bold inline-flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>
        </main>

        <Footer />
      </div>
    </AuthGuard>
  );
}
