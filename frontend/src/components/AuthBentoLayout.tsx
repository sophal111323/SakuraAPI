'use client';

import React from 'react';
import Link from 'next/link';
import GoogleLoginWidget from '@/components/GoogleLoginWidget';
import CloudflareTurnstile from '@/components/CloudflareTurnstile';
import Footer from '@/components/Footer';
import {
  Zap,
  KeyRound,
  ShieldCheck,
  Headphones,
  Sparkles,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react';

export interface AuthFeatureItem {
  icon: 'zap' | 'key' | 'shield' | 'headphones';
  title: string;
  description: string;
}

export interface AuthBentoLayoutProps {
  mode: 'login' | 'register';
  badgeText: string;
  title: string;
  subtitle: string;
  googleButtonText: string;
  turnstileAction: string;
  switchPromptText: string;
  switchLinkText: string;
  switchLinkHref: string;
  features: AuthFeatureItem[];
}

// Soft Pastel-Pink SVG Sakura Petal
function SakuraPetalSvg({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M12 2C7.5 6.5 5 11.5 7 16.5C8.5 20 11 21.5 12 22C13 21.5 15.5 20 17 16.5C19 11.5 16.5 6.5 12 2ZM12 5.5C11.2 4.2 9.8 3.5 9.8 3.5C9.8 3.5 11.3 4.8 12 6.8C12.7 4.8 14.2 3.5 14.2 3.5C14.2 3.5 12.8 4.2 12 5.5Z"
        fill="url(#sakuraPetalGrad)"
      />
      <defs>
        <linearGradient id="sakuraPetalGrad" x1="6" y1="2" x2="18" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F9A8D4" stopOpacity="0.65" />
          <stop offset="1" stopColor="#C4B5FD" stopOpacity="0.45" />
        </linearGradient>
      </defs>
    </svg>
  );
}

const FEATURE_ICON_MAP = {
  zap: {
    Icon: Zap,
    chipClass: 'bg-[#FEF3C7] text-[#D97706] border-amber-200/80',
  },
  key: {
    Icon: KeyRound,
    chipClass: 'bg-[#DCFCE7] text-[#10B981] border-emerald-200/80',
  },
  shield: {
    Icon: ShieldCheck,
    chipClass: 'bg-[#E0E7FF] text-[#4F46E5] border-indigo-200/80',
  },
  headphones: {
    Icon: Headphones,
    chipClass: 'bg-[#EDE9FE] text-[#7C3AED] border-purple-200/80',
  },
};

const SAKURA_PETALS = [
  { left: '8%', delay: '0s', duration: '15s', size: 'w-4 h-4' },
  { left: '22%', delay: '-4s', duration: '18s', size: 'w-3.5 h-3.5' },
  { left: '41%', delay: '-9s', duration: '16s', size: 'w-5 h-5' },
  { left: '63%', delay: '-2s', duration: '19s', size: 'w-3.5 h-3.5' },
  { left: '79%', delay: '-7s', duration: '17s', size: 'w-4 h-4' },
  { left: '91%', delay: '-12s', duration: '20s', size: 'w-3 h-3' },
];

export default function AuthBentoLayout({
  mode,
  badgeText,
  title,
  subtitle,
  googleButtonText,
  turnstileAction,
  switchPromptText,
  switchLinkText,
  switchLinkHref,
  features,
}: AuthBentoLayoutProps) {
  return (
    <div className="sakura-page-bg min-h-screen bg-gradient-to-br from-[#FAF8FF] via-[#F4F0FF] to-[#FAF8FF] text-[#1E1B4B] flex flex-col justify-between relative overflow-x-hidden selection:bg-[#7C3AED]/20 selection:text-[#7C3AED] px-3.5 sm:px-6 lg:px-8 py-6 sm:py-10">
      {/* Ambient Pastel Gradient Mesh Blobs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        <div className="animate-blob-float absolute -top-28 -left-24 w-[440px] h-[440px] rounded-full bg-[#EDE9FE]/90 blur-[110px]" />
        <div
          className="animate-blob-float absolute top-[18%] -right-24 w-[400px] h-[400px] rounded-full bg-[#FCE7F3]/80 blur-[115px]"
          style={{ animationDelay: '-4s' }}
        />
        <div
          className="animate-blob-float absolute bottom-8 left-[12%] w-[420px] h-[420px] rounded-full bg-[#E0E7FF]/75 blur-[120px]"
          style={{ animationDelay: '-7s' }}
        />

        {/* Gentle Drifting Sakura Petals (Disabled under prefers-reduced-motion) */}
        {SAKURA_PETALS.map((petal, idx) => (
          <div
            key={idx}
            className="animate-sakura-petal absolute -top-8 pointer-events-none"
            style={{
              left: petal.left,
              animationDelay: petal.delay,
              animationDuration: petal.duration,
            }}
          >
            <SakuraPetalSvg className={petal.size} />
          </div>
        ))}
      </div>

      {/* Top Back-to-Home Navigation Bar */}
      <header className="w-full max-w-5xl mx-auto relative z-10 flex items-center justify-between pb-4">
        <Link
          href="/"
          aria-label="ត្រឡប់ទៅទំព័រដើម SakuraAPI"
          className="glass-card sakura-card min-h-[44px] px-4 py-2 !rounded-full inline-flex items-center gap-2 text-xs font-extrabold text-[#1E1B4B] sakura-text-main hover:border-[#A78BFA] transition active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#7C3AED]/25"
        >
          <ArrowLeft className="w-4 h-4 text-[#7C3AED]" />
          <span>ទំព័រដើម (Home)</span>
        </Link>

        <Link
          href="/docs"
          className="min-h-[44px] px-4 py-2 rounded-full text-xs font-extrabold text-[#7C3AED] hover:bg-[#EDE9FE]/70 inline-flex items-center gap-1.5 transition"
        >
          <span>ឯកសារ API Docs</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </header>

      {/* Main Centered Split Bento Container */}
      <main className="w-full max-w-5xl mx-auto my-auto relative z-10 py-2 sm:py-4">
        {/*
          Responsive Bento Grid Order:
          - Mobile (< md): 1. Brand Header Card -> 2. Auth Card FIRST -> 3. 2x2 Feature Cards
          - Tablet (md to < lg): 1. Brand Header Card -> 2. Auth Card full-width -> 3. 2x2 Feature Cards
          - Desktop (lg+): Left Column (lg:col-span-7: Brand Header + 2x2 Feature Cards) | Right Column (lg:col-span-5: Focal Auth Glass Card)
        */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 lg:gap-7 items-stretch">
          {/* BENTO ITEM 1: Large Brand & Page Header Card (Left Top on Desktop, First on Mobile/Tablet) */}
          <section
            aria-labelledby="auth-page-heading"
            className="glass-card sakura-card order-1 lg:col-start-1 lg:col-span-7 lg:row-start-1 p-5 sm:p-7 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center sm:items-start lg:items-start xl:items-center text-center sm:text-left gap-4 sm:gap-5 ring-1 ring-purple-200/60 animate-slide-up-1"
          >
            {/* Logo Rounded Square with Gradient Border & Soft Glow */}
            <Link
              href="/"
              aria-label="SakuraAPI Home"
              className="group relative shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#7C3AED]/30 rounded-3xl"
            >
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl p-1 bg-gradient-to-tr from-[#7C3AED] via-[#A78BFA] to-[#EC4899] shadow-[0_10px_28px_rgba(124,58,237,0.28)] transition-transform duration-300 group-hover:scale-[1.03]">
                <div className="w-full h-full rounded-[20px] bg-white/95 flex items-center justify-center p-2">
                  <img
                    src="/logo.png"
                    alt="SakuraAPI Logo"
                    className="w-full h-full object-contain drop-shadow-[0_2px_8px_rgba(124,58,237,0.25)]"
                  />
                </div>
              </div>
            </Link>

            <div className="space-y-2 min-w-0">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EDE9FE] border border-[#C4B5FD]/80 text-[#7C3AED] text-xs font-extrabold">
                <Sparkles className="w-3.5 h-3.5 text-[#7C3AED] animate-pulse shrink-0" />
                <span>{badgeText}</span>
              </div>

              <h1
                id="auth-page-heading"
                className="khmer-leading text-2xl sm:text-3xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight"
              >
                {title}
              </h1>

              <p className="khmer-leading text-xs sm:text-sm text-[#475569] sakura-text-muted leading-[1.75]">
                {subtitle}
              </p>
            </div>
          </section>

          {/* BENTO ITEM 2: Main Focal Auth Glass Card (Right Column on Desktop, Second on Mobile/Tablet so user never scrolls to sign in) */}
          <section
            aria-label={mode === 'register' ? 'Reseller Registration' : 'Reseller Sign In'}
            className="glass-card sakura-card order-2 lg:col-start-8 lg:col-span-5 lg:row-start-1 lg:row-span-2 p-5 sm:p-7 bg-white/80 backdrop-blur-2xl ring-1 ring-[#C4B5FD]/70 shadow-[0_16px_48px_rgba(124,58,237,0.14)] flex flex-col justify-between space-y-5 animate-slide-up-2"
          >
            <div className="space-y-4">
              {/* Top Pill Header inside Auth Card */}
              <div className="flex items-center justify-between border-b border-purple-100/90 sakura-divider pb-3.5">
                <div>
                  <h2 className="khmer-leading text-sm sm:text-base font-extrabold text-[#1E1B4B] sakura-text-main">
                    {mode === 'register'
                      ? 'បង្កើតគណនី Reseller ផ្លូវការ'
                      : 'ផ្ទៀងផ្ទាត់ការចូលគណនី'}
                  </h2>
                  <p className="text-[11px] text-[#64748B] sakura-text-muted">
                    One-Click Google OAuth 2.0 Gateway
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#EDE9FE] text-[#7C3AED] text-[10px] font-extrabold uppercase tracking-wider">
                  OAuth 2.0
                </span>
              </div>

              {/* 1 & 2. Centered Cloudflare Turnstile Widget + Green Verified Status Pill */}
              <div className="sakura-subcard p-3 rounded-2xl bg-[#FAF8FF]/95 border border-[#EDE9FE]">
                <CloudflareTurnstile
                  theme="light"
                  action={turnstileAction}
                  onVerify={() => {}}
                />
              </div>

              {/* 3 & 4. White "Sign in / Register with Google" Button (52px tall) + Google OAuth 2.0 Security Note */}
              <GoogleLoginWidget
                buttonText={googleButtonText}
                isRegister={mode === 'register'}
              />
            </div>

            {/* 5. Divider & Switch Link between Login and Register */}
            <div className="pt-4 border-t border-purple-100/90 sakura-divider text-center text-xs text-[#64748B] sakura-text-muted">
              <span className="khmer-leading">{switchPromptText}</span>{' '}
              <Link
                href={switchLinkHref}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-0.5 font-extrabold text-[#7C3AED] hover:text-[#6D28D9] underline-offset-4 hover:underline transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] rounded px-1"
              >
                <span className="khmer-leading">{switchLinkText}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </section>

          {/* BENTO ITEM 3: Four Feature Bento Cards (2x2 Grid on Mobile, Tablet & Desktop Left Bottom) */}
          <section
            aria-label="អត្ថប្រយោជន៍គណនី Reseller"
            className="order-3 lg:col-start-1 lg:col-span-7 lg:row-start-2 grid grid-cols-2 gap-3 sm:gap-4 animate-slide-up-3"
          >
            {features.map((feat, idx) => {
              const { Icon, chipClass } = FEATURE_ICON_MAP[feat.icon];
              return (
                <div
                  key={idx}
                  className="glass-card glass-card-hover sakura-card p-4 sm:p-5 space-y-2.5 ring-1 ring-purple-200/50 flex flex-col justify-between"
                >
                  <div
                    className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${chipClass}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="khmer-leading text-xs sm:text-sm font-extrabold text-[#1E1B4B] sakura-text-main">
                      {feat.title}
                    </h3>
                    <p className="khmer-leading text-[11px] sm:text-xs text-[#64748B] sakura-text-muted leading-[1.65]">
                      {feat.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      </main>

      {/* Reusable Site Footer */}
      <div className="-mx-3.5 sm:-mx-6 lg:-mx-8 -mb-6 sm:-mb-10">
        <Footer />
      </div>
    </div>
  );
}
