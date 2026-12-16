'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import AuthGuard from '@/components/AuthGuard';
import { useAuth } from '@/context/AuthContext';
import { QRCodeSVG } from 'qrcode.react';
import {
  Wallet,
  RefreshCw,
  CheckCircle2,
  Clock,
  XCircle,
  QrCode,
  X,
  Sparkles,
  ArrowRight,
  Smartphone,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  Search,
  ArrowDownLeft,
  ShoppingBag,
  Plus,
} from 'lucide-react';

interface Transaction {
  id: string;
  transactionNumber: string;
  amount: string;
  previousBalance: string;
  newBalance: string;
  type: 'ADMIN_CREDIT' | 'ADMIN_DEBIT' | 'ORDER_PAYMENT' | 'ORDER_REFUND' | 'MANUAL_ADJUSTMENT';
  status: 'COMPLETED' | 'PENDING' | 'FAILED';
  note?: string;
  createdAt: string;
}

interface KhqrData {
  tran_id: string;
  amount: string;
  currency: string;
  qr_string: string;
  deeplink: string;
  checkout_url: string;
  download_qr?: string;
  expire_in_sec: number;
}

export default function FundingPage() {
  const { reseller, token, refreshProfile } = useAuth();
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedTxId, setCopiedTxId] = useState<string | null>(null);

  // Deposit Modal & KHQR state
  const [depositModalOpen, setDepositModalOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState<string>('5.00');
  const [customAmount, setCustomAmount] = useState<string>('');
  const [isGeneratingQr, setIsGeneratingQr] = useState(false);
  const [khqrData, setKhqrData] = useState<KhqrData | null>(null);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState<any>(null);

  // Countdown timer for KHQR
  const [countdown, setCountdown] = useState<number>(180);
  const checkIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://sakuraapi.lol/api/v1';

  const fetchTransactions = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const authToken =
        token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

      if (!authToken) {
        setAllTransactions([]);
        if (!silent) setLoading(false);
        return;
      }

      const res = await fetch(`${apiUrl}/transactions?limit=100`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (res.ok) {
        const json = await res.json();
        const data = json.data || json;
        setAllTransactions(data.items || []);
      }
    } catch {
      // Ignore background fetch error
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();
    const interval = setInterval(() => {
      fetchTransactions(true);
    }, 4000);
    return () => clearInterval(interval);
  }, [token]);

  // Compute Top 4 Bento Summary Metrics from allTransactions + reseller balance
  const summaryStats = useMemo(() => {
    let totalDeposit = 0;
    let totalOrdersDeducted = 0;
    let pendingCount = 0;
    let pendingAmount = 0;

    for (const tx of allTransactions) {
      const rawAmt = Math.abs(parseFloat(tx.amount || '0')) || 0;
      if (tx.type === 'ADMIN_CREDIT' && tx.status !== 'FAILED') {
        totalDeposit += rawAmt;
      }
      if (tx.type === 'ORDER_PAYMENT' && tx.status !== 'FAILED') {
        totalOrdersDeducted += rawAmt;
      }
      if (tx.status === 'PENDING') {
        pendingCount += 1;
        pendingAmount += rawAmt;
      }
    }

    return {
      balance: parseFloat(reseller?.balance || '0.00').toFixed(2),
      currency: reseller?.currency || 'USD',
      totalDeposit: totalDeposit.toFixed(2),
      totalOrdersDeducted: totalOrdersDeducted.toFixed(2),
      pendingCount,
      pendingAmount: pendingAmount.toFixed(2),
    };
  }, [allTransactions, reseller]);

  // Filtered transactions based on selected pill + search query
  const filteredTransactions = useMemo(() => {
    return allTransactions.filter((tx) => {
      if (typeFilter !== 'ALL' && tx.type !== typeFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchId = tx.transactionNumber.toLowerCase().includes(q);
        const matchNote = (tx.note || '').toLowerCase().includes(q);
        const matchAmt = tx.amount.toLowerCase().includes(q);
        return matchId || matchNote || matchAmt;
      }
      return true;
    });
  }, [allTransactions, typeFilter, searchQuery]);

  const handleCopyTxId = (txNumber: string) => {
    navigator.clipboard.writeText(txNumber);
    setCopiedTxId(txNumber);
    setTimeout(() => {
      setCopiedTxId((prev) => (prev === txNumber ? null : prev));
    }, 1800);
  };

  // Handle KHQR Generation
  const handleGenerateKhqr = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const amt = parseFloat(customAmount || depositAmount);
    if (isNaN(amt) || amt < 0.1) {
      setDepositError('សូមបញ្ចូលទឹកប្រាក់ចាប់ពី $0.10 ឡើងទៅ');
      return;
    }

    setIsGeneratingQr(true);
    setDepositError(null);
    setPaymentSuccess(null);

    try {
      const authToken =
        token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

      const res = await fetch(`${apiUrl}/funding/create-khqr`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ amount: amt }),
      });

      const json = await res.json();
      if (!res.ok || !json.data?.qr_string) {
        throw new Error(json.error?.message || json.message || 'មិនអាចបង្កើត KHQR បានទេ');
      }

      const qrDetails = json.data || json;
      setKhqrData(qrDetails);
      setCountdown(qrDetails.expire_in_sec || 180);

      // Trigger mobile banking app deep link if on mobile device
      if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) && qrDetails.deeplink) {
        window.location.href = qrDetails.deeplink;
      }
    } catch (err: any) {
      setDepositError(err.message || 'មានបញ្ហាក្នុងការបង្កើត KHQR សូមព្យាយាមម្តងទៀត');
    } finally {
      setIsGeneratingQr(false);
    }
  };

  // Timer & Real-time Payment Status Checker
  useEffect(() => {
    if (!khqrData || paymentSuccess) {
      if (checkIntervalRef.current) clearInterval(checkIntervalRef.current);
      return;
    }

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const pollPayment = async () => {
      try {
        const authToken =
          token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

        const res = await fetch(`${apiUrl}/funding/check-status`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ tran_id: khqrData.tran_id }),
        });

        const json = await res.json();
        const resData = json.data || json;

        if (resData.paid) {
          setPaymentSuccess(resData);
          if (checkIntervalRef.current) clearInterval(checkIntervalRef.current);
          fetchTransactions();
          refreshProfile();
        }
      } catch {
        // Continue polling
      }
    };

    checkIntervalRef.current = setInterval(pollPayment, 3000);

    return () => {
      clearInterval(timer);
      if (checkIntervalRef.current) clearInterval(checkIntervalRef.current);
    };
  }, [khqrData, paymentSuccess]);

  const getTypeBadge = (type: Transaction['type']) => {
    switch (type) {
      case 'ADMIN_CREDIT':
        return {
          label: 'បញ្ចូលលុយ (Deposit)',
          className: 'bg-emerald-50 text-emerald-600 border-emerald-200/70',
        };
      case 'ORDER_PAYMENT':
        return {
          label: 'កាត់ប្រាក់បញ្ជាទិញ (Order)',
          className: 'bg-[#EDE9FE]/80 text-[#7C3AED] border-purple-200/70',
        };
      case 'ORDER_REFUND':
        return {
          label: 'បង្វិលសងវិញ (Refund)',
          className: 'bg-sky-50 text-sky-600 border-sky-200/70',
        };
      case 'ADMIN_DEBIT':
        return {
          label: 'កាត់ប្រាក់ (Admin Debit)',
          className: 'bg-amber-50 text-amber-700 border-amber-200/70',
        };
      default:
        return {
          label: 'កែសម្រួល (Adjustment)',
          className: 'bg-slate-100 text-slate-600 border-slate-200/70',
        };
    }
  };

  const getAmountDisplay = (tx: Transaction) => {
    const val = parseFloat(tx.amount || '0');
    const isPositive = val > 0 || tx.type === 'ADMIN_CREDIT' || tx.type === 'ORDER_REFUND';
    const formatted = `${isPositive ? '+' : '-'}$${Math.abs(val).toFixed(2)}`;

    if (tx.type === 'ADMIN_CREDIT') {
      return { text: formatted, colorClass: 'text-[#10B981]' };
    }
    if (tx.type === 'ORDER_REFUND') {
      return { text: formatted, colorClass: 'text-sky-600' };
    }
    if (tx.type === 'ORDER_PAYMENT') {
      return {
        text: val < 0 ? `-$${Math.abs(val).toFixed(2)}` : `$${Math.abs(val).toFixed(2)}`,
        colorClass: 'text-[#1E1B4B] sakura-text-main',
      };
    }
    return {
      text: formatted,
      colorClass: isPositive ? 'text-[#10B981]' : 'text-[#1E1B4B] sakura-text-main',
    };
  };

  const getStatusBadge = (status: Transaction['status']) => {
    if (status === 'COMPLETED') {
      return {
        label: 'ជោគជ័យ',
        icon: CheckCircle2,
        className: 'bg-emerald-50 text-emerald-600 border-emerald-200/60',
      };
    }
    if (status === 'PENDING') {
      return {
        label: 'កំពុងរង់ចាំ',
        icon: Clock,
        className: 'bg-amber-50 text-amber-700 border-amber-200/60',
      };
    }
    return {
      label: 'បរាជ័យ',
      icon: XCircle,
      className: 'bg-red-50 text-red-600 border-red-200/60',
    };
  };

  const formatDateParts = (iso: string) => {
    const d = new Date(iso);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    const secs = String(d.getSeconds()).padStart(2, '0');
    return {
      dateStr: `${day}/${month}/${year}`,
      timeStr: `${hours}:${mins}:${secs}`,
    };
  };

  const formatCountdown = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <AuthGuard redirectTo="/login">
      <div className="min-h-screen bg-[#FAF8FF] text-[#1E1B4B] flex flex-col justify-between relative overflow-x-hidden selection:bg-purple-500/20 selection:text-[#7C3AED]">
        {/* Soft Ambient Pastel Mesh Gradient Canvas */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
          <div className="absolute -top-28 -left-24 w-[460px] h-[460px] rounded-full bg-[#F3E8FF]/80 blur-[110px]" />
          <div className="absolute top-[20%] -right-24 w-[400px] h-[400px] rounded-full bg-[#FCE7F3]/70 blur-[115px]" />
          <div className="absolute bottom-8 left-[18%] w-[450px] h-[450px] rounded-full bg-[#EDE9FE]/75 blur-[120px]" />
        </div>

        <div>
          <Navigation pageTitle="បញ្ចូលប្រាក់ (Funding)" />

          <main className="relative z-10 max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-28 space-y-5">
            {/* 2. Streamlined Header Row */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#1E1B4B] sakura-text-main">
                    ប្រវត្តិបញ្ចូលសមតុល្យ &amp; ប្រតិបត្តិការ (Funding Ledger)
                  </h1>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#10B981] bg-[#DCFCE7]/85 border border-emerald-200/80 px-2.5 py-0.5 rounded-full shadow-sm">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                    <span>ទិន្នន័យផ្សាយផ្ទាល់ • Live</span>
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#64748B] sakura-text-muted">
                  រាល់ការបញ្ចូលទឹកប្រាក់ ការកាត់ប្រាក់កម្ម៉ង់ និងការបង្វិលសងស្វ័យប្រវត្តិ។
                </p>
              </div>

              {/* Right Side: Primary Purple-Pink CTA + Circular Frosted Refresh Button */}
              <div className="flex items-center gap-2.5 self-start md:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setKhqrData(null);
                    setPaymentSuccess(null);
                    setDepositError(null);
                    setDepositModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:from-purple-700 hover:to-fuchsia-600 text-white text-xs sm:text-sm font-extrabold shadow-[0_8px_24px_rgba(139,92,246,0.28)] hover:-translate-y-0.5 flex items-center gap-1.5 transition-all active:scale-95 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>បញ្ចូលសមតុល្យ (Deposit KHQR)</span>
                </button>

                <button
                  type="button"
                  onClick={() => fetchTransactions(false)}
                  disabled={loading}
                  title="ទាញយកទិន្នន័យថ្មី (Refresh)"
                  aria-label="Refresh Funding Ledger"
                  className="sakura-card w-10 h-10 rounded-full bg-white/75 hover:bg-purple-50/90 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 text-[#7C3AED] flex items-center justify-center shadow-[0_8px_30px_rgba(139,92,246,0.06)] transition active:scale-95 disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* 3. Top Bento Grid Summary (4-Card Responsive Grid) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Current Balance */}
              <div className="sakura-card p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex flex-col justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#EDE9FE] text-[#7C3AED] flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-[#64748B] sakura-text-muted leading-snug">
                    សមតុល្យបច្ចុប្បន្ន (Balance)
                  </span>
                </div>
                <div className="mt-3.5">
                  <div className="font-num text-xl sm:text-2xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                    ${summaryStats.balance}{' '}
                    <span className="text-xs font-bold text-[#7C3AED]">{summaryStats.currency}</span>
                  </div>
                  <p className="text-[11px] font-semibold text-[#64748B] sakura-text-muted mt-0.5">
                    Ready for API &amp; orders
                  </p>
                </div>
              </div>

              {/* Card 2: Total Deposits */}
              <div className="sakura-card p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex flex-col justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#DCFCE7] text-[#10B981] flex items-center justify-center shrink-0">
                    <ArrowDownLeft className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-[#64748B] sakura-text-muted leading-snug">
                    បញ្ចូលលុយ (Total Deposit)
                  </span>
                </div>
                <div className="mt-3.5">
                  <div className="font-num text-xl sm:text-2xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                    ${summaryStats.totalDeposit}
                  </div>
                  <p className="text-[11px] font-semibold text-[#10B981] mt-0.5">
                    Via ABA KHQR
                  </p>
                </div>
              </div>

              {/* Card 3: Order Deductions */}
              <div className="sakura-card p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex flex-col justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#E0E7FF] text-[#4F46E5] flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-[#64748B] sakura-text-muted leading-snug">
                    កាត់ប្រាក់បញ្ជាទិញ (Orders)
                  </span>
                </div>
                <div className="mt-3.5">
                  <div className="font-num text-xl sm:text-2xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                    ${summaryStats.totalOrdersDeducted}
                  </div>
                  <p className="text-[11px] font-semibold text-[#4F46E5] mt-0.5">
                    Auto-deducted
                  </p>
                </div>
              </div>

              {/* Card 4: Pending / Refunds */}
              <div className="sakura-card p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex flex-col justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-bold text-[#64748B] sakura-text-muted leading-snug">
                    កំពុងរង់ចាំ (Pending)
                  </span>
                </div>
                <div className="mt-3.5">
                  <div className="font-num text-xl sm:text-2xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                    {summaryStats.pendingCount}
                  </div>
                  <p className="font-num text-[11px] font-semibold text-[#D97706] mt-0.5">
                    ${summaryStats.pendingAmount} processing
                  </p>
                </div>
              </div>
            </div>

            {/* 4. Filter Pills & Search Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Segmented Glass Filter Pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                {[
                  { id: 'ALL', label: 'ប្រតិបត្តិការទាំងអស់ (All)' },
                  { id: 'ADMIN_CREDIT', label: 'បញ្ចូលលុយ (Deposit)' },
                  { id: 'ORDER_PAYMENT', label: 'កាត់ប្រាក់បញ្ជាទិញ (Orders)' },
                  { id: 'ORDER_REFUND', label: 'បង្វិលសងវិញ (Refunds)' },
                ].map((tab) => {
                  const active = typeFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTypeFilter(tab.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all duration-200 whitespace-nowrap ${
                        active
                          ? 'bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] text-white shadow-[0_4px_14px_rgba(124,58,237,0.25)]'
                          : 'sakura-card bg-white/60 backdrop-blur-md border border-purple-200/60 text-slate-600 sakura-text-muted hover:bg-purple-50/80 hover:text-[#1E1B4B]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Compact Frosted Glass Quick Search Input */}
              <div className="relative w-full lg:w-72 shrink-0">
                <Search className="w-4 h-4 text-[#7C3AED] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ស្វែងរកលេខកូដប្រតិបត្តិការ TX ID..."
                  className="sakura-card w-full pl-9 pr-8 py-2 rounded-xl bg-white/75 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 text-xs font-semibold text-[#1E1B4B] sakura-text-main placeholder:text-[#64748B]/70 shadow-[0_4px_20px_rgba(139,92,246,0.05)] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/40 transition"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#1E1B4B]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* 5. Clean Funding Ledger (6-Column Glass Table on Desktop / Stacked Bento Cards on Mobile) */}
            <div className="sakura-card rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/50 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] overflow-hidden">
              {/* Desktop 6-Column Glass Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sakura-subcard bg-[#F3E8FF]/55 text-[#64748B] sakura-text-muted uppercase text-[11px] font-extrabold tracking-wider border-b border-purple-200/50">
                    <tr>
                      <th className="py-3.5 px-5">លេខកូដប្រតិបត្តិការ (TX ID) &amp; កំណត់ចំណាំ</th>
                      <th className="py-3.5 px-4">ប្រភេទ (Type)</th>
                      <th className="py-3.5 px-4">ទឹកប្រាក់ (Amount)</th>
                      <th className="py-3.5 px-4">សមតុល្យ (Balance Flow)</th>
                      <th className="py-3.5 px-4">ស្ថានភាព (Status)</th>
                      <th className="py-3.5 px-5 text-right">កាលបរិច្ឆេទ (Date)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-purple-100/80 sakura-divider">
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="py-14 text-center text-[#64748B]">
                          <div className="flex flex-col items-center gap-2">
                            <RefreshCw className="w-5 h-5 animate-spin text-[#7C3AED]" />
                            <span className="font-semibold">កំពុងទាញទិន្នន័យប្រតិបត្តិការ...</span>
                          </div>
                        </td>
                      </tr>
                    ) : filteredTransactions.length > 0 ? (
                      filteredTransactions.map((tx) => {
                        const typeBadge = getTypeBadge(tx.type);
                        const amtInfo = getAmountDisplay(tx);
                        const statusBadge = getStatusBadge(tx.status);
                        const StatusIcon = statusBadge.icon;
                        const { dateStr, timeStr } = formatDateParts(tx.createdAt);
                        const isCopied = copiedTxId === tx.transactionNumber;

                        return (
                          <tr
                            key={tx.id}
                            className="hover:bg-purple-50/40 transition-colors"
                          >
                            {/* Col 1: TX ID (Single-line monospace + copy) & Note */}
                            <td className="py-3.5 px-5 max-w-[300px]">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs font-extrabold text-[#1E1B4B] sakura-text-main whitespace-nowrap">
                                  {tx.transactionNumber}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyTxId(tx.transactionNumber)}
                                  title="Copy TX ID"
                                  className="p-1 rounded-md text-[#64748B] hover:text-[#7C3AED] hover:bg-purple-100/60 transition shrink-0"
                                >
                                  {isCopied ? (
                                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                              <p className="text-[11px] text-[#64748B] sakura-text-muted truncate mt-0.5">
                                {tx.note || 'PayWay KHQR / System Transaction'}
                              </p>
                            </td>

                            {/* Col 2: Type */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${typeBadge.className}`}
                              >
                                {typeBadge.label}
                              </span>
                            </td>

                            {/* Col 3: Amount */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span
                                className={`font-num text-sm font-extrabold ${amtInfo.colorClass}`}
                              >
                                {amtInfo.text}
                              </span>
                            </td>

                            {/* Col 4: Balance Flow ($Old -> $New) */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5 font-num text-xs">
                                <span className="text-[#64748B] sakura-text-muted font-medium">
                                  ${parseFloat(tx.previousBalance).toFixed(2)}
                                </span>
                                <ArrowRight className="w-3.5 h-3.5 text-[#8B5CF6]" />
                                <span className="font-extrabold text-[#1E1B4B] sakura-text-main">
                                  ${parseFloat(tx.newBalance).toFixed(2)}
                                </span>
                              </div>
                            </td>

                            {/* Col 5: Status */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${statusBadge.className}`}
                              >
                                <StatusIcon className="w-3 h-3" />
                                <span>{statusBadge.label}</span>
                              </span>
                            </td>

                            {/* Col 6: Right-aligned Date (Line 1 Date, Line 2 Time) */}
                            <td className="py-3.5 px-5 text-right whitespace-nowrap font-num">
                              <div className="text-xs font-bold text-[#1E1B4B] sakura-text-main">
                                {dateStr}
                              </div>
                              <div className="text-[11px] text-[#64748B] sakura-text-muted">
                                {timeStr}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={6} className="py-14 text-center text-[#64748B]">
                          <div className="space-y-1">
                            <p className="text-xs font-bold text-[#1E1B4B] sakura-text-main">
                              មិនទាន់មានប្រវត្តិប្រតិបត្តិការនៅឡើយទេ
                            </p>
                            <p className="text-[11px] text-[#64748B] sakura-text-muted">
                              រាល់ការបញ្ចូលសមតុល្យតាមរយៈ KHQR និងប្រតិបត្តិការបញ្ជាទិញនឹងបង្ហាញនៅទីនេះ
                            </p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Bento Cards View */}
              <div className="md:hidden divide-y divide-purple-100/80 sakura-divider">
                {loading ? (
                  <div className="py-12 text-center text-[#64748B] flex flex-col items-center gap-2">
                    <RefreshCw className="w-5 h-5 animate-spin text-[#7C3AED]" />
                    <span className="text-xs font-semibold">កំពុងទាញទិន្នន័យប្រតិបត្តិការ...</span>
                  </div>
                ) : filteredTransactions.length > 0 ? (
                  filteredTransactions.map((tx) => {
                    const typeBadge = getTypeBadge(tx.type);
                    const amtInfo = getAmountDisplay(tx);
                    const statusBadge = getStatusBadge(tx.status);
                    const StatusIcon = statusBadge.icon;
                    const { dateStr, timeStr } = formatDateParts(tx.createdAt);
                    const isCopied = copiedTxId === tx.transactionNumber;

                    return (
                      <div key={tx.id} className="p-4 space-y-2.5 hover:bg-purple-50/30 transition">
                        {/* Top Row: Single-line TX ID + Copy & Amount */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-extrabold text-[#1E1B4B] sakura-text-main whitespace-nowrap truncate">
                                {tx.transactionNumber}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyTxId(tx.transactionNumber)}
                                className="p-1 rounded-md text-[#64748B] hover:text-[#7C3AED] shrink-0"
                                aria-label="Copy Transaction ID"
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            <p className="text-[11px] text-[#64748B] sakura-text-muted truncate mt-0.5">
                              {tx.note || 'PayWay KHQR / System Transaction'}
                            </p>
                          </div>

                          <span
                            className={`font-num text-base font-extrabold shrink-0 ${amtInfo.colorClass}`}
                          >
                            {amtInfo.text}
                          </span>
                        </div>

                        {/* Middle Row: Type Badge & Status Badge */}
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${typeBadge.className}`}
                          >
                            {typeBadge.label}
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge.className}`}
                          >
                            <StatusIcon className="w-3 h-3" />
                            <span>{statusBadge.label}</span>
                          </span>
                        </div>

                        {/* Bottom Row: Balance Flow & Timestamp */}
                        <div className="pt-2 border-t border-purple-100/70 sakura-divider flex items-center justify-between text-[11px] font-num">
                          <div className="inline-flex items-center gap-1.5">
                            <span className="text-[#64748B] sakura-text-muted">សមតុល្យ:</span>
                            <span className="text-[#64748B] sakura-text-muted font-medium">
                              ${parseFloat(tx.previousBalance).toFixed(2)}
                            </span>
                            <ArrowRight className="w-3 h-3 text-[#8B5CF6]" />
                            <span className="font-extrabold text-[#1E1B4B] sakura-text-main">
                              ${parseFloat(tx.newBalance).toFixed(2)}
                            </span>
                          </div>

                          <div className="text-right text-[#64748B] sakura-text-muted">
                            <span className="font-bold text-[#1E1B4B] sakura-text-main">
                              {dateStr}
                            </span>{' '}
                            <span>{timeStr}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-12 px-4 text-center space-y-1">
                    <p className="text-xs font-bold text-[#1E1B4B] sakura-text-main">
                      មិនទាន់មានប្រវត្តិប្រតិបត្តិការនៅឡើយទេ
                    </p>
                    <p className="text-[11px] text-[#64748B] sakura-text-muted">
                      រាល់ការបញ្ចូលសមតុល្យតាមរយៈ KHQR និងប្រតិបត្តិការបញ្ជាទិញនឹងបង្ហាញនៅទីនេះ
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Modal: Deposit Funds via PayWay KHQR (Portaled to document.body for guaranteed viewport centering on desktop & ergonomic bottom-sheet on mobile) */}
            {depositModalOpen &&
              typeof document !== 'undefined' &&
              createPortal(
                <div
                  onClick={() => {
                    setDepositModalOpen(false);
                    setKhqrData(null);
                    setPaymentSuccess(null);
                  }}
                  style={{ position: 'fixed', inset: 0, zIndex: 1100 }}
                  className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-purple-950/25 backdrop-blur-md transition-opacity animate-in fade-in duration-200"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="sakura-card w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-8 sm:p-6 max-h-[90vh] overflow-y-auto bg-white/85 bg-gradient-to-br from-purple-50/70 via-white/90 to-pink-50/60 backdrop-blur-2xl border border-white ring-1 ring-purple-200/60 shadow-[0_20px_60px_-15px_rgba(124,58,237,0.18)] space-y-4 animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200 relative"
                  >
                    {/* Mobile Top Drag-Handle Pill */}
                    <div className="w-10 h-1 bg-purple-200 rounded-full mx-auto mb-3 sm:hidden" />

                    {/* 1. Modal Header */}
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-purple-100/80 sakura-divider">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-purple-500 to-fuchsia-500 text-white shadow-sm shadow-purple-500/20 flex items-center justify-center shrink-0">
                          <QrCode className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-base font-extrabold text-[#1E1B4B] sakura-text-main truncate">
                            បញ្ចូលសមតុល្យតាម KHQR (PayWay)
                          </h3>
                          <p className="text-[11px] text-[#64748B] sakura-text-muted truncate mt-0.5">
                            ស្គេនទូទាត់ជាមួយគ្រប់ធនាគារក្នុងប្រទេសកម្ពុជា
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDepositModalOpen(false);
                          setKhqrData(null);
                          setPaymentSuccess(null);
                        }}
                        aria-label="Close modal"
                        className="w-8 h-8 rounded-full bg-purple-50/80 hover:bg-purple-100 text-slate-500 hover:text-[#1E1B4B] flex items-center justify-center transition shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* State 1: Payment Success Screen */}
                    {paymentSuccess ? (
                      <div className="text-center py-4 space-y-4">
                        <div className="w-16 h-16 mx-auto rounded-full bg-[#DCFCE7] text-[#10B981] border border-emerald-200 flex items-center justify-center shadow-md">
                          <CheckCircle2 className="w-9 h-9 animate-bounce" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                            ការបញ្ចូលទឹកប្រាក់ជោគជ័យ!
                          </h4>
                          <p className="text-xs text-[#64748B] sakura-text-muted">
                            សមតុល្យចំនួន{' '}
                            <strong className="text-[#10B981] font-num text-sm">
                              +${paymentSuccess.amount} USD
                            </strong>{' '}
                            ត្រូវបានបញ្ចូលទៅក្នុងកាបូបរបស់អ្នករួចរាល់ហើយ។
                          </p>
                        </div>

                        <div className="sakura-subcard p-4 rounded-2xl bg-white/90 border border-purple-200/70 text-xs space-y-1.5 font-num">
                          <div className="flex justify-between text-[#64748B]">
                            <span>លេខកូដសម្គាល់:</span>
                            <span className="text-[#7C3AED] font-bold">
                              {paymentSuccess.tran_id || khqrData?.tran_id}
                            </span>
                          </div>
                          <div className="flex justify-between text-[#64748B]">
                            <span>សមតុល្យថ្មីក្នុងកាបូប:</span>
                            <span className="text-[#10B981] font-extrabold">
                              ${parseFloat(paymentSuccess.newBalance || '0').toFixed(2)} USD
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setDepositModalOpen(false);
                            setKhqrData(null);
                            setPaymentSuccess(null);
                          }}
                          className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-purple-600 via-violet-600 to-fuchsia-500 hover:opacity-95 active:scale-[0.99] text-white font-semibold text-xs sm:text-sm shadow-lg shadow-purple-500/25 transition-all"
                        >
                          បិទផ្ទាំង (រួចរាល់)
                        </button>
                      </div>
                    ) : khqrData ? (
                      /* State 2: Display Generated KHQR Screen */
                      <div className="space-y-4">
                        {/* Official KHQR Card */}
                        <div className="bg-white rounded-3xl p-5 text-zinc-900 border border-purple-200/80 shadow-xl space-y-3 relative overflow-hidden">
                          <div className="bg-[#E11925] -mx-5 -mt-5 px-5 py-3 flex items-center justify-between text-white">
                            <div className="font-extrabold tracking-wider text-base flex items-center gap-1.5">
                              <span>KHQR</span>
                            </div>
                            <span className="text-[10px] font-semibold bg-white/20 px-2 py-0.5 rounded-full uppercase">
                              PayWay ABA
                            </span>
                          </div>

                          <div className="text-center pt-1">
                            <div className="text-xs font-bold text-zinc-600 uppercase tracking-wide">
                              SAKURA API / TANG SOVANN
                            </div>
                            <div className="font-num text-2xl font-black text-zinc-900 mt-0.5">
                              ${parseFloat(khqrData.amount).toFixed(2)}{' '}
                              <span className="text-sm font-semibold text-zinc-500">USD</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-center p-3 bg-white rounded-2xl border-2 border-zinc-100 shadow-inner">
                            <QRCodeSVG
                              value={khqrData.qr_string}
                              size={200}
                              level="M"
                              includeMargin={false}
                            />
                          </div>

                          <div className="text-center space-y-1">
                            <div className="text-[11px] font-semibold text-zinc-700 flex items-center justify-center gap-1.5">
                              <Smartphone className="w-3.5 h-3.5 text-[#E11925]" />
                              <span>ស្គេនជាមួយ App ធនាគារណាក៏បាន (Bakong / KHQR)</span>
                            </div>
                            <div className="font-mono text-[10px] text-zinc-400">
                              លេខកូដ: {khqrData.tran_id}
                            </div>
                          </div>
                        </div>

                        {/* Timer & Live Status Check */}
                        <div className="sakura-subcard p-3.5 rounded-2xl bg-white/90 border border-purple-200/70 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span className="relative flex h-2.5 w-2.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#10B981]"></span>
                            </span>
                            <span className="text-[#1E1B4B] sakura-text-main font-bold">
                              កំពុងរង់ចាំការទូទាត់...
                            </span>
                          </div>
                          <div className="flex items-center gap-1 font-num text-[#7C3AED] font-extrabold">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{formatCountdown(countdown)}</span>
                          </div>
                        </div>

                        {khqrData.deeplink && (
                          <a
                            href={khqrData.deeplink}
                            className="w-full py-3 rounded-2xl bg-[#005f73] hover:bg-[#0a9396] text-white text-xs font-extrabold transition flex items-center justify-center gap-1.5 shadow-md active:scale-95"
                          >
                            <Smartphone className="w-4 h-4" />
                            <span>បើកក្នុង ABA Mobile</span>
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => setKhqrData(null)}
                          className="w-full text-center text-xs font-bold text-[#64748B] hover:text-[#7C3AED] transition py-1"
                        >
                          ← ជ្រើសរើសចំនួនទឹកប្រាក់ផ្សេង
                        </button>
                      </div>
                    ) : (
                      /* State 3: Enter Amount Form (5 Bento Sections) */
                      <form onSubmit={handleGenerateKhqr} className="space-y-4">
                        {depositError && (
                          <div className="p-3 rounded-2xl bg-red-50/90 border border-red-200 text-red-600 text-xs font-semibold flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                            <span>{depositError}</span>
                          </div>
                        )}

                        {/* 2. Quick Select Bento Grid */}
                        <div className="space-y-2">
                          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 sakura-text-muted">
                            ជ្រើសរើសចំនួនទឹកប្រាក់រហ័ស (Quick Select)៖
                          </label>
                          <div className="grid grid-cols-3 gap-2.5">
                            {['1.00', '5.00', '10.00', '20.00', '50.00', '100.00'].map((amt) => {
                              const selected = depositAmount === amt && !customAmount;
                              return (
                                <button
                                  key={amt}
                                  type="button"
                                  onClick={() => {
                                    setDepositAmount(amt);
                                    setCustomAmount('');
                                    setDepositError(null);
                                  }}
                                  className={`font-num rounded-xl py-2.5 text-sm font-bold transition-all ${
                                    selected
                                      ? 'bg-gradient-to-r from-violet-600 to-purple-500 text-white border border-transparent shadow-md shadow-purple-500/25 scale-[1.02]'
                                      : 'sakura-subcard bg-white/80 hover:bg-purple-50/60 border border-purple-100 text-[#1E1B4B] sakura-text-main'
                                  }`}
                                >
                                  ${amt}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* 3. Custom Amount Input Bento Box */}
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-[#1E1B4B] sakura-text-main">
                            ឬបញ្ចូលចំនួនទឹកប្រាក់ផ្ទាល់ខ្លួន ($ USD)៖
                          </label>
                          <div className="sakura-subcard relative flex items-center bg-white/90 border border-purple-200/80 focus-within:border-purple-500 focus-within:ring-4 focus-within:ring-purple-500/10 rounded-2xl px-4 py-3 transition-all">
                            <span className="font-num text-base font-extrabold text-[#7C3AED] mr-2 select-none">
                              $
                            </span>
                            <input
                              type="number"
                              step="0.01"
                              min="0.10"
                              placeholder="ឧ. 15.00"
                              value={customAmount}
                              onChange={(e) => {
                                setCustomAmount(e.target.value);
                                setDepositError(null);
                              }}
                              className="font-num w-full bg-transparent text-[#1E1B4B] sakura-text-main text-sm font-extrabold placeholder:text-[#64748B]/60 focus:outline-none"
                            />
                            <span className="ml-2 px-2 py-0.5 rounded-lg bg-[#EDE9FE] text-[#7C3AED] text-[11px] font-extrabold shrink-0 select-none">
                              USD
                            </span>
                          </div>
                        </div>

                        {/* 4. Compact Trust & Instant Credit Bento Banner */}
                        <div className="sakura-subcard bg-gradient-to-r from-purple-50/90 to-indigo-50/70 border border-purple-200/50 rounded-2xl p-3.5 flex items-start gap-3">
                          <div className="w-8 h-8 rounded-xl bg-white/90 border border-purple-200/60 text-[#7C3AED] flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                            <Sparkles className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#1E1B4B] sakura-text-main">
                              ស្វ័យប្រវត្តិ 100% គ្មានរង់ចាំ Admin អនុម័តឡើយ
                            </p>
                            <p className="text-[11px] leading-relaxed text-slate-600 sakura-text-muted mt-0.5">
                              បន្ទាប់ពីស្គេនទូទាត់ជោគជ័យ ប្រព័ន្ធនឹងបញ្ចូលទឹកប្រាក់ទៅក្នុង Balance Reseller ភ្លាមៗក្នុងរយៈពេលក្រោម ២ វិនាទី។
                            </p>
                          </div>
                        </div>

                        {/* 5. Primary Action Button */}
                        <button
                          type="submit"
                          disabled={isGeneratingQr}
                          className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-purple-600 via-violet-600 to-fuchsia-500 hover:opacity-95 active:scale-[0.99] text-white text-xs sm:text-sm font-semibold shadow-lg shadow-purple-500/25 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                        >
                          {isGeneratingQr ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>កំពុងបង្កើត KHQR Code...</span>
                            </>
                          ) : (
                            <>
                              <QrCode className="w-4 h-4" />
                              <span>
                                បង្កើត KHQR ដើម្បីស្គេនទូទាត់ ($
                                {parseFloat(customAmount || depositAmount || '0').toFixed(2)} USD)
                              </span>
                            </>
                          )}
                        </button>
                      </form>
                    )}
                  </div>
                </div>,
                document.body,
              )}
          </main>
        </div>

        <Footer />
      </div>
    </AuthGuard>
  );
}
