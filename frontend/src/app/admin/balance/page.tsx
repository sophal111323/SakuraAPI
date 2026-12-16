'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import Navigation from '@/components/Navigation';
import AuthGuard from '@/components/AuthGuard';
import { useAuth } from '@/context/AuthContext';
import {
  Coins,
  PlusCircle,
  MinusCircle,
  ShieldCheck,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Users,
  Wallet,
  ArrowRight,
  Loader2,
  FileText,
  DollarSign,
  Calculator,
  ChevronDown,
  ChevronUp,
  Check,
  AlertTriangle,
  History,
  ExternalLink,
  Sparkles,
} from 'lucide-react';

interface ResellerItem {
  id: string;
  name: string;
  displayName?: string;
  email: string;
  companyName?: string;
  status?: string;
  balance: string;
  currency?: string;
  avatarUrl?: string | null;
  avatar_url?: string | null;
}

interface RecentTransaction {
  id: string;
  transactionNumber?: string;
  amount: string;
  type: string;
  status: string;
  note?: string;
  createdAt: string;
}

export default function AdminBalancePage() {
  const { token, refreshProfile } = useAuth();
  const [resellers, setResellers] = useState<ResellerItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [selectedResellerId, setSelectedResellerId] = useState('');
  const [amount, setAmount] = useState('50.00');
  const [actionType, setActionType] = useState<'ADMIN_CREDIT' | 'ADMIN_DEBIT'>('ADMIN_CREDIT');
  const [note, setNote] = useState('បញ្ចូលលុយតាមរយៈ ABA Bank Deposit');
  const [submitting, setSubmitting] = useState(false);
  const [resultMessage, setResultMessage] = useState<any>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Custom Dropdown State
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [searchResellerQuery, setSearchResellerQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Confirmation Step State
  const [confirmStep, setConfirmStep] = useState(false);
  const confirmTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [countdown, setCountdown] = useState(3);

  // Collapsible Notice on Mobile
  const [isNoticeExpanded, setIsNoticeExpanded] = useState(false);

  // Reseller Detailed Activity & Transactions
  const [recentTransactions, setRecentTransactions] = useState<RecentTransaction[]>([]);
  const [loadingTransactions, setLoadingTransactions] = useState(false);
  const [avatarErrors, setAvatarErrors] = useState<Record<string, boolean>>({});

  const getApiUrl = () => process.env.NEXT_PUBLIC_API_URL || 'https://sakuraapi.lol/api/v1';
  const getAuthToken = () => token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

  // Close custom dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch all resellers
  const fetchResellers = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/resellers?limit=100`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (res.ok) {
        const json = await res.json();
        const items = json.data?.items || json.items || [];
        setResellers(items);
        if (items.length > 0 && !selectedResellerId) {
          setSelectedResellerId(items[0].id);
        }
      }
    } catch {
      // Offline fallback
    } finally {
      setLoading(false);
    }
  };

  // Fetch selected reseller details & recent transactions
  const fetchResellerDetails = async (id: string) => {
    if (!id) return;
    setLoadingTransactions(true);
    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/resellers/${id}`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (res.ok) {
        const json = await res.json();
        const data = json.data || json;
        if (data.recentTransactions) {
          setRecentTransactions(data.recentTransactions.slice(0, 5));
        } else {
          setRecentTransactions([]);
        }
      }
    } catch {
      setRecentTransactions([]);
    } finally {
      setLoadingTransactions(false);
    }
  };

  useEffect(() => {
    fetchResellers();
  }, []);

  useEffect(() => {
    if (selectedResellerId) {
      fetchResellerDetails(selectedResellerId);
    }
  }, [selectedResellerId]);

  // Handle Double-Click Confirmation Logic
  const handleInitiateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedResellerId) {
      setErrorMessage('សូមជ្រើសរើសគណនី Reseller មួយ');
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage('សូមបញ្ចូលចំនួនទឹកប្រាក់ដែលធំជាង 0');
      return;
    }

    if (!confirmStep) {
      // First click: activate confirmation countdown
      setConfirmStep(true);
      setCountdown(3);

      if (confirmTimerRef.current) clearInterval(confirmTimerRef.current);

      let counter = 3;
      confirmTimerRef.current = setInterval(() => {
        counter -= 1;
        if (counter <= 0) {
          clearInterval(confirmTimerRef.current!);
          setConfirmStep(false);
          setCountdown(3);
        } else {
          setCountdown(counter);
        }
      }, 1000);
      return;
    }

    // Second click: execute adjustment
    if (confirmTimerRef.current) clearInterval(confirmTimerRef.current);
    setConfirmStep(false);
    executeAdjustBalance(parsedAmount);
  };

  const executeAdjustBalance = async (parsedAmount: number) => {
    setSubmitting(true);
    setErrorMessage(null);
    setResultMessage(null);

    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/balance/adjust`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          resellerId: selectedResellerId,
          amount: parsedAmount,
          type: actionType,
          note: note.trim() || 'Manual balance adjustment',
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || json.message || 'ការកែប្រែសមតុល្យបានបរាជ័យ');
      }

      const data = json.data || json;
      setResultMessage(data);
      await fetchResellers();
      await fetchResellerDetails(selectedResellerId);
      refreshProfile();
    } catch (err: any) {
      setErrorMessage(err.message || 'មានបញ្ហាក្នុងការកែប្រែសមតុល្យ');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedReseller = resellers.find((r) => r.id === selectedResellerId);

  // Filter resellers for dropdown search
  const filteredResellers = useMemo(() => {
    if (!searchResellerQuery.trim()) return resellers;
    const q = searchResellerQuery.toLowerCase();
    return resellers.filter(
      (r) =>
        r.name?.toLowerCase().includes(q) ||
        r.email?.toLowerCase().includes(q) ||
        r.companyName?.toLowerCase().includes(q)
    );
  }, [resellers, searchResellerQuery]);

  // Compute live projected balance
  const currentBalanceNum = parseFloat(selectedReseller?.balance || '0');
  const adjustAmountNum = parseFloat(amount || '0') || 0;
  const projectedBalanceNum =
    actionType === 'ADMIN_CREDIT'
      ? currentBalanceNum + adjustAmountNum
      : currentBalanceNum - adjustAmountNum;

  const isDebitExceeding = actionType === 'ADMIN_DEBIT' && adjustAmountNum > currentBalanceNum;

  // Reseller avatar helper
  const getAvatarDisplay = (reseller?: ResellerItem, size = 32) => {
    const name = reseller?.displayName || reseller?.name || reseller?.companyName || 'Reseller';
    const initial = (name.trim().charAt(0) || 'R').toUpperCase();
    const avatarUrl = reseller?.avatarUrl || reseller?.avatar_url || null;
    const isFailed = avatarUrl ? avatarErrors[avatarUrl] : true;

    if (avatarUrl && !isFailed) {
      return (
        <img
          src={avatarUrl}
          alt={`${name} logo`}
          loading="lazy"
          onError={() => setAvatarErrors((prev) => ({ ...prev, [avatarUrl]: true }))}
          className="w-full h-full rounded-full object-cover"
        />
      );
    }

    return (
      <div className="w-full h-full rounded-full bg-gradient-to-tr from-purple-600 to-pink-500 flex items-center justify-center text-white font-extrabold shadow-inner text-xs">
        {initial}
      </div>
    );
  };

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
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/70 backdrop-blur-md border border-white/80 shadow-sm shadow-purple-500/5 text-purple-700 text-xs font-semibold mb-2">
                <Coins className="w-3.5 h-3.5 text-purple-600" />
                <span>SakuraAPI Balance System</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1B4B] tracking-tight khmer-leading flex items-center gap-2.5">
                <span>គ្រប់គ្រងសមតុល្យ Reseller (Balance Manager)</span>
              </h1>
              <p className="text-xs sm:text-sm text-[#64748B] mt-1 max-w-2xl leading-relaxed">
                បញ្ចូលទឹកប្រាក់ ឬកាត់ទឹកប្រាក់ពីគណនី Reseller ជាមួយការកត់ត្រា Audit Log ស្វ័យប្រវត្ត
              </p>
            </div>

            <button
              onClick={() => {
                fetchResellers();
                if (selectedResellerId) fetchResellerDetails(selectedResellerId);
              }}
              disabled={loading}
              className="btn-gradient self-start sm:self-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold text-white shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40 active:scale-95 transition disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>ចាប់ទិន្នន័យថ្មី / Refresh</span>
            </button>
          </div>

          {/* Desktop & Mobile Bento Grid Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN (col-span-7) */}
            <div className="lg:col-span-7 space-y-6 order-2 lg:order-1">
              {/* IMMUTABLE LEDGER NOTICE CARD */}
              <div className="bg-amber-50/80 backdrop-blur-md border border-amber-300/60 border-l-4 border-l-amber-500 rounded-[20px] p-4 shadow-sm transition">
                <div
                  onClick={() => setIsNoticeExpanded(!isNoticeExpanded)}
                  className="flex items-center justify-between cursor-pointer sm:cursor-default"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700 shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-bold text-amber-900">
                      ប្រព័ន្ធសុវត្ថិភាពប្រតិបត្តិការ (Immutable Ledger Guarantee):
                    </span>
                  </div>
                  <button
                    type="button"
                    className="sm:hidden text-amber-700 p-1"
                    aria-label="Toggle notice details"
                  >
                    {isNoticeExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
                <div className={`mt-2 text-xs text-[#64748B] leading-relaxed ${isNoticeExpanded ? 'block' : 'hidden sm:block'}`}>
                  រាល់ប្រតិបត្តិការបញ្ចូល ឬកាត់លុយ ត្រូវបានការពារដោយ Atomic Database Transaction និងកត់ត្រាចូលក្នុងប្រព័ន្ធ Audit Log ជាមួយនឹង ID របស់ Admin, សមតុល្យមុន និងក្រោយពេលកែប្រែ ព្រមទាំងមូលហេតុយ៉ាងច្បាស់លាស់។
                </div>
              </div>

              {/* ADJUSTMENT FORM CARD */}
              <div className="glass-card rounded-[24px] p-6 sm:p-7 shadow-xl space-y-6">
                <div className="flex items-center justify-between border-b border-purple-100/80 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-purple-100/80 border border-purple-200/60 flex items-center justify-center text-purple-700">
                      <Wallet className="w-4 h-4" />
                    </div>
                    <h2 className="text-sm sm:text-base font-extrabold text-[#1E1B4B]">
                      អនុវត្តការបញ្ចូល ឬកាត់លុយ (Execute Adjustment)
                    </h2>
                  </div>
                </div>

                {/* Error Banner */}
                {errorMessage && (
                  <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2.5 shadow-sm animate-fade-in">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span className="font-semibold">{errorMessage}</span>
                  </div>
                )}

                {/* Success Banner */}
                {resultMessage && (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-1.5 shadow-sm animate-fade-in">
                    <div className="flex items-center gap-2 font-extrabold text-sm text-emerald-900">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>សមតុល្យត្រូវបានកែប្រែដោយជោគជ័យ!</span>
                    </div>
                    <div className="font-mono text-xs text-emerald-700">
                      សមតុល្យមុន: ${parseFloat(resultMessage.previousBalance || '0').toFixed(2)} ➔ សមតុល្យថ្មី:{' '}
                      <span className="font-bold text-emerald-900">${parseFloat(resultMessage.newBalance || '0').toFixed(2)} USD</span>
                    </div>
                  </div>
                )}

                <form onSubmit={handleInitiateSubmit} className="space-y-5 text-xs">
                  {/* RESELLER SELECTOR (Custom Dropdown) */}
                  <div className="relative" ref={dropdownRef}>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] mb-2">
                      ជ្រើសរើស Reseller <span className="text-rose-500">*</span>
                    </label>

                    {/* Trigger Button */}
                    <div
                      role="combobox"
                      aria-expanded={isDropdownOpen}
                      tabIndex={0}
                      onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setIsDropdownOpen(!isDropdownOpen);
                        }
                      }}
                      className="w-full h-14 px-4 rounded-2xl bg-white/80 border border-purple-200/80 hover:border-purple-300 focus:outline-none focus:ring-2 focus:ring-purple-400/50 flex items-center justify-between cursor-pointer transition shadow-inner"
                    >
                      {selectedReseller ? (
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-full ring-2 ring-purple-400/30 p-[1px] bg-gradient-to-tr from-purple-500 to-pink-500 shrink-0 overflow-hidden">
                            {getAvatarDisplay(selectedReseller, 32)}
                          </div>
                          <div className="min-w-0 text-left">
                            <div className="font-bold text-xs text-[#1E1B4B] truncate">
                              {selectedReseller.name}
                            </div>
                            <div className="text-[11px] text-[#64748B] truncate">
                              {selectedReseller.email} {selectedReseller.companyName && `• ${selectedReseller.companyName}`}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">សូមជ្រើសរើស Reseller...</span>
                      )}

                      <div className="flex items-center gap-2 shrink-0">
                        {selectedReseller && (
                          <span className="text-xs font-bold font-mono px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                            ${parseFloat(selectedReseller.balance || '0').toFixed(2)} USD
                          </span>
                        )}
                        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
                      </div>
                    </div>

                    {/* Dropdown Menu */}
                    {isDropdownOpen && (
                      <div className="absolute top-full left-0 right-0 mt-2 z-30 bg-white/95 backdrop-blur-2xl border border-white/80 rounded-2xl shadow-2xl overflow-hidden animate-fade-in">
                        <div className="p-2 border-b border-purple-100/60 bg-purple-50/30">
                          <input
                            type="text"
                            placeholder="Search reseller by name or email..."
                            value={searchResellerQuery}
                            onChange={(e) => setSearchResellerQuery(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full px-3 py-2 rounded-xl bg-white border border-purple-100 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-purple-400"
                          />
                        </div>

                        <ul
                          role="listbox"
                          className="max-h-60 overflow-y-auto no-scrollbar divide-y divide-purple-100/40 p-1"
                        >
                          {filteredResellers.length === 0 ? (
                            <li className="p-4 text-center text-xs text-slate-400">
                              រកមិនឃើញ Reseller ត្រូវតាមការស្វែងរក
                            </li>
                          ) : (
                            filteredResellers.map((r) => {
                              const isSelected = r.id === selectedResellerId;
                              return (
                                <li
                                  key={r.id}
                                  role="option"
                                  aria-selected={isSelected}
                                  onClick={() => {
                                    setSelectedResellerId(r.id);
                                    setIsDropdownOpen(false);
                                  }}
                                  className={`p-3 rounded-xl flex items-center justify-between cursor-pointer transition ${
                                    isSelected
                                      ? 'bg-purple-100/60 text-[#1E1B4B]'
                                      : 'hover:bg-purple-500/[0.06] text-slate-700'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-full ring-2 ring-purple-400/30 p-[1px] bg-gradient-to-tr from-purple-500 to-pink-500 shrink-0 overflow-hidden">
                                      {getAvatarDisplay(r, 32)}
                                    </div>
                                    <div className="min-w-0 text-left">
                                      <div className="font-bold text-xs text-[#1E1B4B] truncate">{r.name}</div>
                                      <div className="text-[10px] text-[#64748B] truncate">{r.email}</div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <span
                                      className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full ${
                                        parseFloat(r.balance || '0') > 0
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-slate-100 text-slate-600'
                                      }`}
                                    >
                                      ${parseFloat(r.balance || '0').toFixed(2)} USD
                                    </span>
                                    {isSelected && <Check className="w-4 h-4 text-purple-600" />}
                                  </div>
                                </li>
                              );
                            })
                          )}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* ACTION TYPE TOGGLE */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] mb-2">
                      ប្រភេទប្រតិបត្តិការ (Action Type) <span className="text-rose-500">*</span>
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setActionType('ADMIN_CREDIT');
                          setConfirmStep(false);
                        }}
                        className={`h-[52px] rounded-2xl flex items-center justify-center gap-2 text-xs transition duration-200 active:scale-[0.98] ${
                          actionType === 'ADMIN_CREDIT'
                            ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white font-extrabold shadow-lg shadow-emerald-500/25 border border-emerald-400'
                            : 'bg-white/80 border border-slate-200 text-slate-600 hover:bg-white font-semibold'
                        }`}
                      >
                        <PlusCircle className={`w-4 h-4 ${actionType === 'ADMIN_CREDIT' ? 'text-white' : 'text-emerald-600'}`} />
                        <span>+ បញ្ចូលលុយ (Credit)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActionType('ADMIN_DEBIT');
                          setConfirmStep(false);
                        }}
                        className={`h-[52px] rounded-2xl flex items-center justify-center gap-2 text-xs transition duration-200 active:scale-[0.98] ${
                          actionType === 'ADMIN_DEBIT'
                            ? 'bg-gradient-to-r from-rose-600 to-red-500 text-white font-extrabold shadow-lg shadow-rose-500/25 border border-rose-400'
                            : 'bg-white/80 border border-slate-200 text-slate-600 hover:bg-white font-semibold'
                        }`}
                      >
                        <MinusCircle className={`w-4 h-4 ${actionType === 'ADMIN_DEBIT' ? 'text-white' : 'text-rose-600'}`} />
                        <span>- កាត់លុយ (Debit)</span>
                      </button>
                    </div>
                  </div>

                  {/* QUICK AMOUNT CHIPS */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] mb-2">
                      ជ្រើសរើសចំនួនទឹកប្រាក់ ($):
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {['5.00', '10.00', '25.00', '50.00', '100.00', '200.00', '500.00'].map((amt) => {
                        const isSelected = parseFloat(amount) === parseFloat(amt);
                        return (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => {
                              setAmount(amt);
                              setConfirmStep(false);
                            }}
                            className={`px-3.5 py-1.5 rounded-full font-mono text-xs font-bold transition active:scale-95 ${
                              isSelected
                                ? 'btn-gradient text-white shadow-md shadow-purple-500/25 scale-[1.02]'
                                : 'bg-white/80 hover:bg-white text-slate-700 border border-slate-200/80 font-semibold'
                            }`}
                          >
                            ${parseInt(amt)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* CUSTOM AMOUNT INPUT */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] mb-2">
                      ចំនួនទឹកប្រាក់ ($ USD) <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-mono font-bold text-slate-400 pointer-events-none">
                        $
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={amount}
                        onChange={(e) => {
                          setAmount(e.target.value);
                          setConfirmStep(false);
                        }}
                        placeholder="50.00"
                        className="w-full h-14 pl-9 pr-12 rounded-2xl bg-white/80 border border-purple-200/80 text-2xl font-mono font-black text-[#1E1B4B] tabular-nums focus:outline-none focus:ring-2 focus:ring-purple-400/50 focus:border-purple-300 transition shadow-inner"
                      />
                      <button
                        type="button"
                        aria-label="Reset amount to 0"
                        title="Clear amount"
                        onClick={() => {
                          setAmount('0.00');
                          setConfirmStep(false);
                        }}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-purple-600 hover:bg-purple-100/50 transition"
                      >
                        <Calculator className="w-5 h-5" />
                      </button>
                    </div>

                    {/* Live Preview Line */}
                    <div className="flex items-center justify-between text-xs text-[#64748B] mt-1.5 px-1">
                      <span role="status" aria-live="polite">
                        = <span className="font-mono font-bold text-slate-900">${(parseFloat(amount) || 0).toFixed(2)} USD</span>
                      </span>
                      {isDebitExceeding && (
                        <span className="text-rose-600 font-bold flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          ចំនួនកាត់លើសពីសមតុល្យបច្ចុប្បន្ន!
                        </span>
                      )}
                    </div>
                  </div>

                  {/* NOTE PRESETS + TEXTAREA */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                        មូលហេតុ / កំណត់ចំណាំ{' '}
                        <span className="text-purple-600 font-bold">*ចាំបាច់សម្រាប់ Audit Log</span>
                      </label>
                      <span className="text-[11px] text-slate-400 font-mono">{note.length} / 200</span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 mb-2.5">
                      {[
                        'ABA Bank Deposit',
                        'Wing / Bakong Deposit',
                        'Telegram Support Top-up',
                        'Bonus Promotion Top-up',
                        'Reversal / Error Refund',
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setNote(preset);
                            setConfirmStep(false);
                          }}
                          className="text-[11px] px-2.5 py-1 rounded-full bg-white/80 hover:bg-purple-50 border border-purple-200/60 text-slate-700 hover:text-purple-700 font-medium transition shadow-sm"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    <textarea
                      required
                      rows={3}
                      maxLength={200}
                      value={note}
                      onChange={(e) => {
                        setNote(e.target.value);
                        setConfirmStep(false);
                      }}
                      placeholder="e.g. ABA Bank transfer #12345, bonus top-up..."
                      className="w-full p-3.5 rounded-2xl bg-white/80 border border-purple-200/80 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-400/50 focus:border-purple-300 transition shadow-inner min-h-[90px]"
                    />
                  </div>

                  {/* SUBMIT BUTTON WITH CONFIRMATION SAFETY */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className={`w-full h-14 rounded-full font-extrabold text-sm text-white transition flex items-center justify-center gap-2 shadow-xl active:scale-[0.98] disabled:opacity-50 ${
                        confirmStep
                          ? 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/30 border-2 border-white'
                          : actionType === 'ADMIN_CREDIT'
                          ? 'bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 shadow-emerald-600/30'
                          : 'bg-gradient-to-r from-rose-600 to-red-500 hover:from-rose-500 hover:to-red-400 shadow-rose-600/30'
                      }`}
                    >
                      {submitting ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : confirmStep ? (
                        <>
                          <AlertTriangle className="w-5 h-5 text-white animate-bounce" />
                          <span>Are you sure? Click again to confirm ({countdown}s)</span>
                        </>
                      ) : actionType === 'ADMIN_CREDIT' ? (
                        <>
                          <PlusCircle className="w-5 h-5" />
                          <span>បញ្ជាក់ការបញ្ចូលប្រាក់ ${(parseFloat(amount) || 0).toFixed(2)} USD</span>
                        </>
                      ) : (
                        <>
                          <MinusCircle className="w-5 h-5" />
                          <span>បញ្ជាក់ការកាត់ប្រាក់ ${(parseFloat(amount) || 0).toFixed(2)} USD</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>

            {/* RIGHT COLUMN (col-span-5) */}
            <div className="lg:col-span-5 space-y-6 order-1 lg:order-2 lg:sticky lg:top-6">
              {/* SELECTED RESELLER PREVIEW CARD */}
              <div className="glass-card rounded-[24px] p-6 shadow-xl space-y-5">
                <div className="flex items-center justify-between border-b border-purple-100/80 pb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    គណនី RESELLER ជ្រើសរើស
                  </span>
                  {selectedReseller?.status && (
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        selectedReseller.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-rose-100 text-rose-800 border border-rose-200'
                      }`}
                    >
                      {selectedReseller.status}
                    </span>
                  )}
                </div>

                {selectedReseller ? (
                  <div className="space-y-5">
                    {/* Reseller Profile Head */}
                    <div className="flex items-center gap-4">
                      <div className="w-[72px] h-[72px] rounded-full ring-4 ring-purple-400/30 p-[2.5px] bg-gradient-to-tr from-purple-500 to-pink-500 shrink-0 overflow-hidden shadow-lg shadow-purple-500/20">
                        {getAvatarDisplay(selectedReseller, 72)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-lg font-black text-[#1E1B4B] truncate">
                          {selectedReseller.displayName || selectedReseller.name}
                        </h3>
                        <p className="text-xs text-[#64748B] font-mono truncate">{selectedReseller.email}</p>
                        <p className="text-xs font-semibold text-[#7C3AED] truncate mt-0.5">
                          {selectedReseller.companyName || `${selectedReseller.name}'s Store`}
                        </p>
                      </div>
                    </div>

                    {/* Balance & Projected Balance */}
                    <div className="p-4 rounded-2xl bg-white/70 border border-purple-100 space-y-3">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-[#64748B] font-semibold">សមតុល្យបច្ចុប្បន្ន:</span>
                        <span className="font-mono font-black text-xl text-[#16A34A] tabular-nums">
                          ${currentBalanceNum.toFixed(2)} USD
                        </span>
                      </div>

                      {/* Animated Gradient Divider */}
                      <div className="h-[2px] w-full bg-gradient-to-r from-purple-500 via-pink-400 to-emerald-400 rounded-full opacity-60" />

                      <div className="flex justify-between items-center text-xs">
                        <span className="text-[#64748B] font-semibold">សមតុល្យក្រោយកែប្រែ:</span>
                        <span
                          className={`font-mono font-black text-lg tabular-nums px-2.5 py-0.5 rounded-full ${
                            actionType === 'ADMIN_CREDIT'
                              ? 'bg-emerald-100 text-emerald-800'
                              : projectedBalanceNum >= 0
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-red-200 text-red-900'
                          }`}
                        >
                          ${projectedBalanceNum.toFixed(2)} USD
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-400 py-8 text-center">
                    សូមជ្រើសរើស Reseller ដើម្បីមើលព័ត៌មានលម្អិត
                  </div>
                )}
              </div>

              {/* LIVE PREVIEW MIRROR CARD */}
              <div className="glass-card rounded-[24px] p-5 shadow-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                    </span>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#1E1B4B]">
                      មើលទិន្នន័យតាមខ្លួន (LIVE PREVIEW)
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-purple-600 font-bold">Realtime</span>
                </div>

                <div className="space-y-2 text-xs divide-y divide-purple-100/60">
                  <div className="flex justify-between py-1.5 text-xs">
                    <span className="text-[#64748B]">Reseller Target:</span>
                    <span className="font-bold text-[#1E1B4B] truncate max-w-[180px]">
                      {selectedReseller?.name || 'None'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 text-xs">
                    <span className="text-[#64748B]">ប្រភេទកែប្រែ:</span>
                    <span
                      className={`font-extrabold ${
                        actionType === 'ADMIN_CREDIT' ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {actionType === 'ADMIN_CREDIT' ? '+ បញ្ចូល (Credit)' : '- កាត់ (Debit)'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 text-xs">
                    <span className="text-[#64748B]">ចំនួនទឹកប្រាក់:</span>
                    <span className="font-mono font-black text-slate-900">
                      ${(parseFloat(amount) || 0).toFixed(2)} USD
                    </span>
                  </div>
                  <div className="py-1.5 text-xs">
                    <span className="text-[#64748B] block mb-0.5">កំណត់ចំណាំ (Audit Note):</span>
                    <span className="font-medium text-slate-800 italic break-words">{note || 'No note'}</span>
                  </div>
                </div>

                {isDebitExceeding && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-[11px] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>ការកាត់ប្រាក់នេះនឹងធ្វើឱ្យសមតុល្យ Reseller អវិជ្ជមាន!</span>
                  </div>
                )}
              </div>

              {/* RECENT ADJUSTMENTS CARD */}
              <div className="glass-card rounded-[24px] p-5 shadow-xl space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-purple-600" />
                    <span className="text-xs font-bold uppercase tracking-wider text-[#1E1B4B]">
                      ការកែប្រែថ្មីៗ (Recent Adjustments)
                    </span>
                  </div>
                  <Link
                    href={`/admin/transactions?resellerId=${selectedResellerId}`}
                    className="text-[11px] font-bold text-purple-600 hover:text-purple-800 flex items-center gap-1"
                  >
                    <span>View All</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>

                {loadingTransactions ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-purple-600 mb-1" />
                    <span>កំពុងទាញយកប្រតិបត្តិការ...</span>
                  </div>
                ) : recentTransactions.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    មិនមានប្រតិបត្តិការថ្មីៗសម្រាប់ Reseller នេះទេ។
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {recentTransactions.map((tx) => {
                      const isCredit = tx.type === 'ADMIN_CREDIT' || parseFloat(tx.amount) > 0;
                      return (
                        <div
                          key={tx.id}
                          className="p-2.5 rounded-xl bg-white/70 border border-purple-100 flex items-center justify-between text-xs hover:bg-white transition"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-md ${
                                  isCredit
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {tx.type || (isCredit ? 'CREDIT' : 'DEBIT')}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">
                                {new Date(tx.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#64748B] truncate mt-0.5">
                              {tx.note || 'Manual adjustment'}
                            </div>
                          </div>

                          <div
                            className={`font-mono font-black text-xs tabular-nums shrink-0 ${
                              isCredit ? 'text-[#16A34A]' : 'text-[#DC2626]'
                            }`}
                          >
                            {isCredit ? `+$${parseFloat(tx.amount).toFixed(2)}` : `-$${Math.abs(parseFloat(tx.amount)).toFixed(2)}`}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </AuthGuard>
  );
}
