'use client';

import React from 'react';
import Link from 'next/link';
import { Code2 } from 'lucide-react';

export interface PaymentMethodBadge {
  name: string;
  src: string;
  fallbackSrc?: string;
  alt: string;
  bgClass: string;
}

// Easy-to-extend array of supported payment method badges
export const PAYMENT_METHODS: PaymentMethodBadge[] = [
  {
    name: 'KHQR',
    src: '/images/payments/khqr.svg',
    fallbackSrc: '/images/payments/khqr.png',
    alt: 'KHQR',
    bgClass: 'bg-[#E1232E]',
  },
  {
    name: 'ABA',
    src: '/images/payments/aba.svg',
    fallbackSrc: '/images/payments/aba.png',
    alt: 'ABA',
    bgClass: 'bg-[#005A7C]',
  },
];

export default function Footer() {
  return (
    <footer className="sakura-footer border-t border-[#EDE9FE] sakura-divider mt-16 pt-9 pb-24 sm:py-14 relative z-10 overflow-hidden">
      {/* Subtle Pastel Gradient Line at Top Edge */}
      <div
        className="absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#C4B5FD]/70 to-transparent pointer-events-none"
        aria-hidden="true"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-7">
        {/* Top Part: Brand Logo & Quick Navigation Links */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
          <div className="space-y-1 text-center sm:text-left">
            <Link
              href="/"
              className="inline-block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] rounded-lg"
            >
              <img
                src="/logo.png"
                alt="SakuraAPI"
                width={140}
                height={40}
                className="h-9 sm:h-10 w-auto object-contain mx-auto sm:mx-0"
              />
            </Link>
            <p className="text-[11px] text-[#64748B] sakura-text-muted font-medium">
              Automated Game Top-up Reseller Platform
            </p>
          </div>

          <nav
            aria-label="Footer Quick Navigation"
            className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-semibold text-[#64748B] sakura-text-muted"
          >
            <Link
              href="/categories"
              className="khmer-leading hover:text-[#7C3AED] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] rounded px-1"
            >
              ហ្គេម &amp; តម្លៃ
            </Link>
            <Link
              href="/docs"
              className="khmer-leading hover:text-[#7C3AED] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] rounded px-1"
            >
              ឯកសារ API
            </Link>
            <Link
              href="/login"
              className="khmer-leading hover:text-[#7C3AED] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] rounded px-1"
            >
              ចូលគណនី
            </Link>
            <Link
              href="/register"
              className="khmer-leading hover:text-[#7C3AED] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] rounded px-1"
            >
              ចុះឈ្មោះ Reseller
            </Link>
          </nav>
        </div>

        {/* 1. Soft Lavender 1px Divider Line */}
        <div className="border-t border-[#EDE9FE] sakura-divider" />

        {/* Centered Footer Stack (Items 2 to 6 in strict order) */}
        <div className="flex flex-col items-center justify-center text-center space-y-3.5">
          {/* 2. Payment Row: Label "ទូទាត់តាមរយៈ:" + KHQR and ABA Badges */}
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <span className="khmer-leading text-xs sm:text-sm font-bold text-[#1E1B4B] sakura-text-main">
              ទូទាត់តាមរយៈ:
            </span>

            <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-3.5">
              {PAYMENT_METHODS.map((pm) => (
                <div
                  key={pm.name}
                  title={pm.alt}
                  className={`h-9 sm:h-[42px] w-[64px] sm:w-[76px] rounded-[11px] overflow-hidden shadow-[0_4px_14px_rgba(30,27,75,0.12)] border border-white/20 transition-transform duration-200 hover:-translate-y-0.5 flex items-center justify-center shrink-0 select-none ${pm.bgClass}`}
                >
                  <img
                    src={pm.src}
                    alt={pm.alt}
                    width={76}
                    height={42}
                    loading="lazy"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (pm.fallbackSrc && !img.src.endsWith(pm.fallbackSrc)) {
                        img.src = pm.fallbackSrc;
                      }
                    }}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 3. Developer Credit: Code Icon "</>" + "Developed by SakuraAPI" linking to https://t.me/thephal */}
          <div>
            <a
              href="https://t.me/thephal"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Developed by SakuraAPI (opens Telegram)"
              className="min-h-[44px] px-3.5 py-1.5 rounded-xl inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-[#64748B] sakura-text-muted hover:text-[#1E1B4B] transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2"
            >
              <Code2
                className="w-4 h-4 text-[#7C3AED] transition-transform duration-200 group-hover:scale-110 shrink-0"
                aria-hidden="true"
              />
              <span>
                Developed by{' '}
                <strong className="font-extrabold text-[#7C3AED] group-hover:text-[#6D28D9] group-hover:underline underline-offset-4 transition-colors">
                  SakuraAPI
                </strong>
              </span>
            </a>
          </div>

          {/* 4. Copyright & 5. Small Muted Tagline */}
          <div className="space-y-1 pt-0.5">
            <p className="text-xs font-medium text-[#64748B] sakura-text-muted">
              &copy; 2026 SakuraAPI. All rights reserved.
            </p>
            <p className="text-[11px] text-[#64748B]/80 sakura-text-muted">
              Enterprise High-Throughput Game Distribution System
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
