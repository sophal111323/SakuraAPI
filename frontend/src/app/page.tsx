'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import { useAuth } from '@/context/AuthContext';
import {
  Zap,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Code2,
  Copy,
  Check,
  Sparkles,
  Terminal,
  Headphones,
  Clock,
  Wallet,
  Gamepad2,
  Webhook,
  Activity,
  Lock,
  Globe,
  Send,
} from 'lucide-react';

export default function Home() {
  const router = useRouter();
  const { user, reseller, loading } = useAuth();
  const [copied, setCopied] = useState(false);

  // Redirect authenticated users directly to their Reseller Dashboard
  useEffect(() => {
    if (!loading && user) {
      router.replace('/dashboard');
    }
  }, [user, loading, router]);

  if (!loading && user) {
    return (
      <div className="min-h-screen bg-[#FAF8FF] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 rounded-full border-2 border-[#7C3AED] border-t-transparent animate-spin" />
          <span className="text-xs font-bold text-[#64748B]">កំពុងនាំទៅកាន់ Dashboard...</span>
        </div>
      </div>
    );
  }

  const sampleCurl = `curl -X POST https://sakuraapi.lol/api/v1/orders \\
  -H "Authorization: Bearer sk_live_YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "game": "mobile-legends",
    "userid": "1473883595",
    "serverid": "14309",
    "product_code": "MLBB_86"
  }'`;

  const copyToClipboard = () => {
    navigator.clipboard.writeText(sampleCurl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="sakura-page-bg min-h-screen bg-[#FAF8FF] text-[#1E1B4B] selection:bg-[#7C3AED]/20 selection:text-[#7C3AED] relative overflow-x-hidden flex flex-col justify-between">
      {/* Ambient Pastel Gradient Mesh Blobs (Lavender, Lilac, Sakura Pink, Baby Blue) */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        <div className="animate-blob-float absolute -top-28 -left-24 w-[460px] h-[460px] rounded-full bg-[#EDE9FE]/85 blur-[110px]" />
        <div
          className="animate-blob-float absolute top-[14%] -right-28 w-[420px] h-[420px] rounded-full bg-[#FCE7F3]/75 blur-[115px]"
          style={{ animationDelay: '-3.5s' }}
        />
        <div
          className="animate-blob-float absolute top-[52%] left-[8%] w-[380px] h-[380px] rounded-full bg-[#E0E7FF]/70 blur-[120px]"
          style={{ animationDelay: '-6s' }}
        />
        <div
          className="animate-blob-float absolute bottom-10 right-[12%] w-[440px] h-[440px] rounded-full bg-[#F3E8FF]/80 blur-[115px]"
          style={{ animationDelay: '-2s' }}
        />
      </div>

      <div>
        {/* 1. Sticky Glass Navbar */}
        <Navigation pageTitle="SakuraAPI Platform" />

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-12 pb-20 relative z-10 space-y-16 sm:space-y-24">
          {/* Logged-in User Quick Session Banner (fallback if viewed while session active) */}
          {user && (
            <div className="glass-card sakura-card p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ring-1 ring-purple-200/60">
              <div className="flex items-center gap-3.5">
                <div className="h-11 px-3 rounded-2xl bg-[#EDE9FE] border border-purple-200/80 flex items-center justify-center">
                  <img src="/logo.png" alt="SakuraAPI" className="h-7 w-auto object-contain" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold text-[#1E1B4B] sakura-text-main">
                      {user.name}
                    </h3>
                    <span className="text-[10px] uppercase font-bold px-2.5 py-0.5 rounded-full bg-[#EDE9FE] text-[#7C3AED] border border-purple-200">
                      {user.role} គណនី
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] sakura-text-muted">
                    {user.telegram || user.email}{' '}
                    {reseller?.companyName ? `• ${reseller.companyName}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                {reseller && (
                  <div className="text-right">
                    <div className="text-[11px] text-[#64748B] sakura-text-muted">
                      សមតុល្យក្នុងគណនី (Wallet)
                    </div>
                    <div className="font-num text-xl font-extrabold text-[#10B981]">
                      ${parseFloat(reseller.balance).toFixed(2)}{' '}
                      <span className="text-xs text-[#64748B]">{reseller.currency}</span>
                    </div>
                  </div>
                )}
                <Link
                  href="/dashboard"
                  className="min-h-[44px] px-5 py-2.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#C084FC] hover:opacity-95 text-white font-bold text-xs transition shadow-[0_8px_24px_rgba(124,58,237,0.28)] flex items-center gap-1.5"
                >
                  <span>ចូលទៅកាន់ Dashboard</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          )}

          {/* 2. Hero Section + Floating Glass Mockup + 3. Stats Ribbon */}
          <section className="space-y-10 sm:space-y-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Left Column: Badge, Headline, Subtitle & CTAs */}
              <div className="lg:col-span-7 text-center lg:text-left space-y-6">
                {/* Top Pill Badge */}
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#EDE9FE]/90 border border-[#C4B5FD]/70 text-[#7C3AED] text-xs font-extrabold shadow-sm animate-slide-up-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#7C3AED] animate-pulse shrink-0" />
                  <span>ប្រព័ន្ធចែកចាយស្វ័យប្រវត្តិកំពូល • Next-Gen Game Top-up API</span>
                </div>

                {/* Main Khmer/English Headline with generous line-height */}
                <h1 className="khmer-leading text-3xl sm:text-5xl xl:text-[54px] font-extrabold tracking-tight text-[#1E1B4B] sakura-text-main leading-[1.45] sm:leading-[1.35] animate-slide-up-2">
                  ប្រព័ន្ធ Top-up ហ្គេមស្វ័យប្រវត្តិ{' '}
                  <span className="block mt-1 bg-clip-text text-transparent bg-gradient-to-r from-[#7C3AED] via-[#9333EA] to-[#DB2777]">
                    សម្រាប់តំណាងចែកចាយ (Reseller)
                  </span>
                </h1>

                {/* Subtitle */}
                <p className="khmer-leading text-[#475569] sakura-text-muted text-sm sm:text-base max-w-2xl mx-auto lg:mx-0 leading-[1.8] animate-slide-up-3">
                  SakuraAPI ផ្ដល់ជូនដំណោះស្រាយ API ល្បឿនលឿន និងស្តុកហ្គេមកំពូលៗ (Mobile Legends, Free Fire, PUBG...) ដោយស្វ័យប្រវត្តិតាមរយៈ Google OAuth 100% ដំណើរការ 24/7 គ្មានការរអាក់រអួល។
                </p>

                {/* Primary & Secondary CTAs (min 44px mobile tap targets) */}
                <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-3.5 animate-slide-up-4">
                  <Link
                    href="/register"
                    className="min-h-[48px] px-7 py-3.5 rounded-full bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#D946EF] hover:from-[#6D28D9] hover:to-[#C026D3] text-white font-extrabold text-sm transition-all duration-300 shadow-[0_10px_28px_rgba(124,58,237,0.32)] hover:shadow-[0_14px_34px_rgba(124,58,237,0.42)] hover:-translate-y-0.5 flex items-center justify-center gap-2 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#7C3AED]/30"
                  >
                    <span>ចុះឈ្មោះជា Reseller</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  <Link
                    href="/docs"
                    className="glass-card sakura-card min-h-[48px] px-7 py-3.5 !rounded-full text-[#1E1B4B] sakura-text-main hover:border-[#A78BFA] hover:bg-white/85 font-extrabold text-sm transition-all flex items-center justify-center gap-2 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#7C3AED]/20"
                  >
                    <Code2 className="w-4 h-4 text-[#7C3AED]" />
                    <span>ពិនិត្យមើល API Docs</span>
                  </Link>
                </div>

                {/* Quick Trust Highlights */}
                <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-xs font-semibold text-[#64748B] sakura-text-muted animate-slide-up-5">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                    <span>ABA PayWay KHQR Auto-Fund</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                    <span>Instant Auto-Refund 100%</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                    <span>SHA-256 Bearer Security</span>
                  </span>
                </div>
              </div>

              {/* Right Column: Decorative Floating Glass Mockup */}
              <div className="lg:col-span-5 relative animate-slide-up-3">
                {/* Soft Decorative Glow Behind Mockup */}
                <div
                  className="absolute -inset-3 rounded-[32px] bg-gradient-to-tr from-[#7C3AED]/20 via-[#C084FC]/15 to-[#FCE7F3]/40 blur-2xl pointer-events-none"
                  aria-hidden="true"
                />

                <div className="glass-card sakura-card relative p-5 sm:p-6 space-y-4 ring-1 ring-purple-200/60">
                  {/* Mockup Top Bar */}
                  <div className="flex items-center justify-between pb-3 border-b border-purple-100 sakura-divider">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                      <span className="ml-1.5 font-mono text-[11px] font-bold text-[#64748B] sakura-text-muted">
                        POST /api/v1/orders
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#10B981] font-num text-[11px] font-extrabold border border-emerald-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-ping" />
                      <span>200 OK • 1.8s</span>
                    </span>
                  </div>

                  {/* Live Order Dispatch Card Inside Mockup */}
                  <div className="sakura-subcard p-3.5 rounded-2xl bg-[#FAF8FF]/90 border border-[#EDE9FE] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#7C3AED] to-[#A78BFA] text-white flex items-center justify-center shadow-md shadow-purple-500/20 shrink-0">
                        <Gamepad2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main truncate">
                          Mobile Legends • 86 Diamonds
                        </div>
                        <div className="font-mono text-[11px] text-[#64748B] sakura-text-muted truncate">
                          UID: 1473883595 (14309)
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-num text-sm font-extrabold text-[#7C3AED]">$1.15</div>
                      <div className="text-[10px] font-bold text-[#10B981]">SUCCESS</div>
                    </div>
                  </div>

                  {/* Mini JSON Response Preview */}
                  <div className="rounded-2xl bg-[#1E1B4B] p-4 font-mono text-[11px] text-purple-100 leading-relaxed overflow-x-auto border border-purple-300/20 shadow-inner">
                    <div className="text-purple-300/70 mb-1">// Auto-Dispatched Response</div>
                    <div>{`{`}</div>
                    <div className="pl-3">
                      <span className="text-[#C4B5FD]">&quot;status&quot;</span>:{' '}
                      <span className="text-emerald-300">&quot;SUCCESS&quot;</span>,
                    </div>
                    <div className="pl-3">
                      <span className="text-[#C4B5FD]">&quot;order_id&quot;</span>:{' '}
                      <span className="text-amber-200">&quot;SK-20261109-8849&quot;</span>,
                    </div>
                    <div className="pl-3">
                      <span className="text-[#C4B5FD]">&quot;player_name&quot;</span>:{' '}
                      <span className="text-sky-300">&quot;SakuraMaster99&quot;</span>,
                    </div>
                    <div className="pl-3">
                      <span className="text-[#C4B5FD]">&quot;webhook_sent&quot;</span>:{' '}
                      <span className="text-emerald-300">true</span>
                    </div>
                    <div>{`}`}</div>
                  </div>

                  {/* Bottom Status Strip */}
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#64748B] sakura-text-muted pt-1">
                    <span className="inline-flex items-center gap-1.5 text-[#7C3AED]">
                      <Webhook className="w-3.5 h-3.5" />
                      <span>Webhook Callback Active</span>
                    </span>
                    <span className="font-num">HMAC-SHA256</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Stats Ribbon (2x2 on Mobile, 4 in a Row on Desktop) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 animate-slide-up-5">
              <div className="glass-card glass-card-hover sakura-card p-4 sm:p-5 text-center ring-1 ring-purple-200/50">
                <div className="font-num text-2xl sm:text-3xl font-extrabold text-[#1E1B4B] sakura-text-main">
                  99.98%
                </div>
                <div className="khmer-leading text-xs font-semibold text-[#64748B] sakura-text-muted mt-1">
                  ស្ថិរភាពប្រព័ន្ធ (Uptime)
                </div>
              </div>

              <div className="glass-card glass-card-hover sakura-card p-4 sm:p-5 text-center ring-1 ring-purple-200/50">
                <div className="font-num text-2xl sm:text-3xl font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-[#7C3AED] to-[#DB2777]">
                  &lt; 3.0s
                </div>
                <div className="khmer-leading text-xs font-semibold text-[#64748B] sakura-text-muted mt-1">
                  ល្បឿនបញ្ចូលស្វ័យប្រវត្តិ
                </div>
              </div>

              <div className="glass-card glass-card-hover sakura-card p-4 sm:p-5 text-center ring-1 ring-purple-200/50">
                <div className="font-num text-2xl sm:text-3xl font-extrabold text-[#4F46E5]">
                  50+
                </div>
                <div className="khmer-leading text-xs font-semibold text-[#64748B] sakura-text-muted mt-1">
                  ហ្គេម &amp; សេវាកម្មកំពូល
                </div>
              </div>

              <div className="glass-card glass-card-hover sakura-card p-4 sm:p-5 text-center ring-1 ring-purple-200/50">
                <div className="font-num text-2xl sm:text-3xl font-extrabold text-[#10B981]">
                  24/7
                </div>
                <div className="khmer-leading text-xs font-semibold text-[#64748B] sakura-text-muted mt-1">
                  សេវាកម្មស្វ័យប្រវត្តិ
                </div>
              </div>
            </div>
          </section>

          {/* 4. "Why choose SakuraAPI?" — Multi-Span BENTO GRID */}
          <section className="space-y-8">
            <div className="text-center max-w-2xl mx-auto space-y-2.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EDE9FE] text-[#7C3AED] text-[11px] font-extrabold uppercase tracking-wider">
                <Sparkles className="w-3 h-3" />
                <span>Enterprise Reseller Infrastructure</span>
              </div>
              <h2 className="khmer-leading text-2xl sm:text-4xl font-extrabold text-[#1E1B4B] sakura-text-main">
                ហេតុអ្វីត្រូវជ្រើសរើស SakuraAPI?
              </h2>
              <p className="khmer-leading text-xs sm:text-sm text-[#64748B] sakura-text-muted">
                ប្រព័ន្ធដែលរចនាឡើងយ៉ាងម៉ត់ចត់ដើម្បីផ្ដល់ទំនុកចិត្តខ្ពស់បំផុតដល់ម្ចាស់អាជីវកម្ម Top-up
              </p>
            </div>

            {/* Bento Grid: 1 col on mobile, 2 cols on tablet, 12-col asymmetric spans on desktop */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">
              {/* Bento Card 1 (Large Featured Card — lg:col-span-7 lg:row-span-2): Instant Top-up < 3s */}
              <div className="glass-card glass-card-hover sakura-card lg:col-span-7 lg:row-span-2 p-6 sm:p-8 flex flex-col justify-between ring-1 ring-purple-200/60 bg-gradient-to-br from-white/80 via-purple-50/40 to-pink-50/40">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#7C3AED] to-[#A78BFA] text-white flex items-center justify-center shadow-lg shadow-purple-500/25">
                      <Zap className="w-6 h-6" />
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#FEF3C7] text-[#D97706] border border-amber-200/80 font-num text-xs font-extrabold">
                      ⚡ Avg Latency 1.8s
                    </span>
                  </div>

                  <h3 className="khmer-leading text-xl sm:text-2xl font-extrabold text-[#1E1B4B] sakura-text-main">
                    ល្បឿនបញ្ចូលស្វ័យប្រវត្តិ (&lt; 3s)
                  </h3>

                  <p className="khmer-leading text-xs sm:text-sm text-[#475569] sakura-text-muted leading-[1.8]">
                    ប្រព័ន្ធបញ្ចូល Diamond និង UC ដោយផ្ទាល់តាមរយៈ API ក្នុងរយៈពេលតែប៉ុន្មានវិនាទីប៉ុណ្ណោះ គ្មានការរង់ចាំដោយដៃ។ គាំទ្រការហៅ API ក្នុងកម្រិតខ្ពស់ (High Concurrency) សម្រាប់ហាងធំៗ និង Telegram Mini Apps។
                  </p>
                </div>

                {/* Mini Pipeline Illustration inside Featured Bento Card */}
                <div className="mt-6 pt-5 border-t border-purple-200/60 sakura-divider">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sakura-subcard p-3.5 rounded-2xl bg-white/85 border border-[#EDE9FE] space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-extrabold text-[#7C3AED]">
                        <span>STEP 01</span>
                        <Globe className="w-3.5 h-3.5" />
                      </div>
                      <div className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main">
                        Check Player ID
                      </div>
                      <div className="text-[11px] text-[#64748B] sakura-text-muted">
                        ផ្ទៀងផ្ទាត់ឈ្មោះតួអង្គភ្លាមៗ
                      </div>
                    </div>

                    <div className="sakura-subcard p-3.5 rounded-2xl bg-white/85 border border-[#EDE9FE] space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-extrabold text-[#9333EA]">
                        <span>STEP 02</span>
                        <Activity className="w-3.5 h-3.5" />
                      </div>
                      <div className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main">
                        Instant Dispatch
                      </div>
                      <div className="text-[11px] text-[#64748B] sakura-text-muted">
                        បញ្ជូនពេជ្រចូលហ្គេម &lt; 3s
                      </div>
                    </div>

                    <div className="sakura-subcard p-3.5 rounded-2xl bg-white/85 border border-[#EDE9FE] space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-extrabold text-[#10B981]">
                        <span>STEP 03</span>
                        <Webhook className="w-3.5 h-3.5" />
                      </div>
                      <div className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main">
                        Webhook Push
                      </div>
                      <div className="text-[11px] text-[#64748B] sakura-text-muted">
                        ផ្ដល់ដំណឹងទៅ Bot ស្វ័យប្រវត្តិ
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bento Card 2 (Medium Card — lg:col-span-5): Auto-Refund 100% Safe */}
              <div className="glass-card glass-card-hover sakura-card lg:col-span-5 p-6 space-y-3.5 ring-1 ring-purple-200/60">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-2xl bg-[#DCFCE7] text-[#10B981] border border-emerald-200/80 flex items-center justify-center">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#10B981] text-[11px] font-extrabold">
                    100% Zero-Loss Guarantee
                  </span>
                </div>
                <h3 className="khmer-leading text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                  ប្រព័ន្ធ Auto-Refund សុវត្ថិភាព 100%
                </h3>
                <p className="khmer-leading text-xs sm:text-sm text-[#475569] sakura-text-muted leading-[1.75]">
                  ប្រសិនបើ Player ID មិនត្រឹមត្រូវ ឬមានបញ្ហាបច្ចេកទេស ប្រព័ន្ធនឹងបង្វិលប្រាក់ត្រឡប់មកក្នុងកាបូប Reseller វិញភ្លាមៗដោយស្វ័យប្រវត្តិ។
                </p>
              </div>

              {/* Bento Card 3 (Medium Card — lg:col-span-5): Easy REST API & Webhooks */}
              <div className="glass-card glass-card-hover sakura-card lg:col-span-5 p-6 space-y-3.5 ring-1 ring-purple-200/60">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-2xl bg-[#E0E7FF] text-[#4F46E5] border border-indigo-200/80 flex items-center justify-center">
                    <Code2 className="w-5 h-5" />
                  </div>
                  <div className="flex items-center gap-1 font-mono text-[10px] font-bold text-[#7C3AED]">
                    <span className="px-2 py-0.5 rounded-md bg-[#EDE9FE]">cURL</span>
                    <span className="px-2 py-0.5 rounded-md bg-[#EDE9FE]">Node.js</span>
                    <span className="px-2 py-0.5 rounded-md bg-[#EDE9FE]">PHP</span>
                  </div>
                </div>
                <h3 className="khmer-leading text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                  API ងាយស្រួលភ្ជាប់ (REST &amp; Webhooks)
                </h3>
                <p className="khmer-leading text-xs sm:text-sm text-[#475569] sakura-text-muted leading-[1.75]">
                  ងាយស្រួលសមាហរណកម្មទៅកាន់ Website, Discord Bot ឬ Telegram Bot របស់អ្នកជាមួយ Code Sample ពេញលេញ និង HMAC-SHA256 Webhook។
                </p>
              </div>

              {/* Bento Card 4 (Medium Card — lg:col-span-4): Google OAuth & ABA KHQR */}
              <div className="glass-card glass-card-hover sakura-card lg:col-span-4 p-6 space-y-3 ring-1 ring-purple-200/60">
                <div className="w-11 h-11 rounded-2xl bg-[#EDE9FE] text-[#7C3AED] border border-purple-200/80 flex items-center justify-center">
                  <Wallet className="w-5 h-5" />
                </div>
                <h3 className="khmer-leading text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                  Google OAuth &amp; ABA KHQR
                </h3>
                <p className="khmer-leading text-xs sm:text-sm text-[#475569] sakura-text-muted leading-[1.75]">
                  ចូលប្រើប្រាស់រហ័សតាម Google OAuth 100% និងបញ្ចូលទឹកប្រាក់ស្វ័យប្រវត្តិតាមរយៈ PayWay ABA KHQR គ្រប់ធនាគារ។
                </p>
              </div>

              {/* Bento Card 5 (Medium Card — lg:col-span-5): 24/7 Support & Telegram */}
              <div className="glass-card glass-card-hover sakura-card lg:col-span-5 p-6 space-y-3 ring-1 ring-purple-200/60">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-2xl bg-[#FCE7F3] text-[#DB2777] border border-pink-200/80 flex items-center justify-center">
                    <Headphones className="w-5 h-5" />
                  </div>
                  <a
                    href="https://t.me/roun_meow"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#EDE9FE] hover:bg-[#DDD6FE] text-[#7C3AED] text-xs font-extrabold transition"
                  >
                    <Send className="w-3 h-3" />
                    <span>@roun_meow</span>
                  </a>
                </div>
                <h3 className="khmer-leading text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                  ជំនួយការ &amp; Telegram Support 24/7
                </h3>
                <p className="khmer-leading text-xs sm:text-sm text-[#475569] sakura-text-muted leading-[1.75]">
                  ភ្ជាប់ជាមួយ Telegram ផ្ទាល់ខ្លួន ទទួលបានដំណឹងពីប្រតិបត្តិការ និងការគាំទ្របច្ចេកទេសយ៉ាងឆាប់រហ័សគ្រប់ពេលវេលា។
                </p>
              </div>

              {/* Bento Card 6 (Small Stat/Security Card — lg:col-span-3): SHA-256 & Rate Limit */}
              <div className="glass-card glass-card-hover sakura-card lg:col-span-3 p-6 flex flex-col justify-between ring-1 ring-purple-200/60 bg-gradient-to-br from-[#F3E8FF]/70 to-white/80">
                <div className="w-11 h-11 rounded-2xl bg-white text-[#7C3AED] border border-purple-200/80 flex items-center justify-center shadow-sm">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="mt-4 space-y-1">
                  <div className="font-num text-2xl font-extrabold text-[#7C3AED]">
                    100 req/m
                  </div>
                  <h3 className="text-sm font-extrabold text-[#1E1B4B] sakura-text-main">
                    SHA-256 Security
                  </h3>
                  <p className="khmer-leading text-xs text-[#64748B] sakura-text-muted">
                    ការពារកូនសោ API និងប្រតិបត្តិការកម្រិតធនាគារ
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 5A. Interactive API Preview Code Bento Card */}
          <section className="glass-card sakura-card p-6 sm:p-8 lg:p-10 space-y-6 ring-1 ring-purple-200/60">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#7C3AED] uppercase tracking-wider">
                  <Terminal className="w-4 h-4" />
                  <span>គំរូកូដសមាហរណកម្ម (API Integration Preview)</span>
                </div>
                <h2 className="khmer-leading text-xl sm:text-2xl font-extrabold text-[#1E1B4B] sakura-text-main">
                  ភ្ជាប់ជាមួយប្រព័ន្ធរបស់អ្នកក្នុងរយៈពេល ៥ នាទី
                </h2>
              </div>

              <button
                type="button"
                onClick={copyToClipboard}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#EDE9FE] hover:bg-[#DDD6FE] border border-[#C4B5FD]/60 text-xs font-extrabold text-[#7C3AED] transition flex items-center gap-2 self-start md:self-auto active:scale-95"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-[#10B981]" />
                    <span className="text-[#10B981]">បានចម្លងរួចរាល់!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>ចម្លង cURL Command</span>
                  </>
                )}
              </button>
            </div>

            <div className="bg-[#1E1B4B] border border-purple-300/30 rounded-2xl p-4 sm:p-5 overflow-x-auto font-mono text-xs sm:text-sm text-purple-100 leading-relaxed shadow-inner">
              <pre>{sampleCurl}</pre>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
              <div className="sakura-subcard p-3.5 rounded-2xl bg-[#FAF8FF]/90 border border-[#EDE9FE] flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                <span className="khmer-leading text-xs font-bold text-[#1E1B4B] sakura-text-main">
                  គាំទ្រ JSON Schema ស្តង់ដារ
                </span>
              </div>

              <div className="sakura-subcard p-3.5 rounded-2xl bg-[#FAF8FF]/90 border border-[#EDE9FE] flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                <span className="khmer-leading text-xs font-bold text-[#1E1B4B] sakura-text-main">
                  ពិនិត្យ Player ID ដោយស្វ័យប្រវត្តិ
                </span>
              </div>

              <div className="sakura-subcard p-3.5 rounded-2xl bg-[#FAF8FF]/90 border border-[#EDE9FE] flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                <span className="khmer-leading text-xs font-bold text-[#1E1B4B] sakura-text-main">
                  មាន Swagger Docs ពេញលេញ
                </span>
              </div>
            </div>
          </section>

          {/* 5B. 3 Steps To Start ("How It Works") */}
          <section className="space-y-8">
            <div className="text-center max-w-xl mx-auto space-y-2">
              <h2 className="khmer-leading text-2xl sm:text-3xl font-extrabold text-[#1E1B4B] sakura-text-main">
                របៀបចាប់ផ្តើមលក់សេវាកម្ម Top-up
              </h2>
              <p className="khmer-leading text-xs sm:text-sm text-[#64748B] sakura-text-muted">
                ដំណើរការងាយស្រួល ៣ ជំហាន ដើម្បីក្លាយជាដៃគូចែកចាយផ្លូវការ
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="glass-card glass-card-hover sakura-card p-6 space-y-3.5 ring-1 ring-purple-200/60">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#7C3AED] to-[#A78BFA] text-white font-num font-extrabold text-sm flex items-center justify-center shadow-md shadow-purple-500/20">
                  01
                </div>
                <h3 className="khmer-leading text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                  ចុះឈ្មោះតាម Google
                </h3>
                <p className="khmer-leading text-xs sm:text-sm text-[#475569] sakura-text-muted leading-[1.75]">
                  ចុចតែមួយ Click តាមរយៈគណនី Google ផ្ទាល់ខ្លួន មិនចាំបាច់បំពេញលេខសម្ងាត់ ឬរង់ចាំការអនុម័តឡើយ។
                </p>
              </div>

              <div className="glass-card glass-card-hover sakura-card p-6 space-y-3.5 ring-1 ring-purple-200/60">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#C084FC] text-white font-num font-extrabold text-sm flex items-center justify-center shadow-md shadow-purple-500/20">
                  02
                </div>
                <h3 className="khmer-leading text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                  បញ្ចូលសមតុល្យ (Fund Wallet)
                </h3>
                <p className="khmer-leading text-xs sm:text-sm text-[#475569] sakura-text-muted leading-[1.75]">
                  បញ្ចូលទឹកប្រាក់តាមរយៈគណនីធនាគារ (ABA / Bakong KHQR) ឬទំនាក់ទំនង Admin ដើម្បីបញ្ចូលលុយទៅក្នុងកាបូប។
                </p>
              </div>

              <div className="glass-card glass-card-hover sakura-card p-6 space-y-3.5 ring-1 ring-purple-200/60">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#9333EA] to-[#DB2777] text-white font-num font-extrabold text-sm flex items-center justify-center shadow-md shadow-purple-500/20">
                  03
                </div>
                <h3 className="khmer-leading text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main">
                  ទាញយក API Key &amp; ចាប់ផ្តើម
                </h3>
                <p className="khmer-leading text-xs sm:text-sm text-[#475569] sakura-text-muted leading-[1.75]">
                  បង្កើត Production API Key សម្រាប់ភ្ជាប់ប្រព័ន្ធលក់ដោយស្វ័យប្រវត្តិ ឬកុម្ម៉ង់ផ្ទាល់លើ Reseller Dashboard។
                </p>
              </div>
            </div>
          </section>

          {/* 5C. Final Call To Action Glass Banner */}
          <section className="glass-card sakura-card p-8 sm:p-12 bg-gradient-to-r from-[#EDE9FE]/90 via-white/85 to-[#FCE7F3]/85 ring-1 ring-[#C4B5FD]/60 text-center space-y-5 relative overflow-hidden">
            <div className="relative z-10 max-w-xl mx-auto space-y-3.5">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/90 border border-purple-200 text-[#7C3AED] text-xs font-extrabold shadow-sm">
                <Clock className="w-3.5 h-3.5" />
                <span>ចាប់ផ្ដើមដោយឥតគិតថ្លៃ • Instant Activation</span>
              </div>

              <h2 className="khmer-leading text-2xl sm:text-3xl font-extrabold text-[#1E1B4B] sakura-text-main">
                ត្រៀមខ្លួនពង្រីកអាជីវកម្ម Top-up របស់អ្នកហើយឬនៅ?
              </h2>

              <p className="khmer-leading text-xs sm:text-sm text-[#475569] sakura-text-muted leading-[1.75]">
                ចូលរួមជាមួយបណ្តាញតំណាងចែកចាយ SakuraAPI ថ្ងៃនេះ ដើម្បីទទួលបានតម្លៃដើម និងប្រព័ន្ធស្វ័យប្រវត្តិ។
              </p>

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3.5">
                <Link
                  href="/register"
                  className="min-h-[48px] px-7 py-3.5 rounded-full bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#D946EF] hover:from-[#6D28D9] hover:to-[#C026D3] text-white font-extrabold text-sm transition-all shadow-[0_10px_28px_rgba(124,58,237,0.3)] flex items-center justify-center gap-2 active:scale-95"
                >
                  <span>ចុះឈ្មោះជា Reseller ឥឡូវនេះ</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <Link
                  href="/categories"
                  className="min-h-[48px] px-6 py-3.5 rounded-full bg-white/90 hover:bg-white border border-purple-200 text-[#1E1B4B] font-extrabold text-sm transition flex items-center justify-center gap-2 shadow-sm active:scale-95"
                >
                  <Gamepad2 className="w-4 h-4 text-[#7C3AED]" />
                  <span>មើលបញ្ជីហ្គេម (Catalog)</span>
                </Link>
              </div>
            </div>
          </section>
        </main>
      </div>

      {/* Enterprise Footer */}
      <Footer />
    </div>
  );
}
