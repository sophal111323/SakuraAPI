'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ShieldAlert,
  ShieldCheck,
  Lock,
  Mail,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Key,
  ArrowLeft,
  Gauge,
} from 'lucide-react';
import CloudflareTurnstile, { CloudflareTurnstileRef } from '@/components/CloudflareTurnstile';
import { useAuth } from '@/context/AuthContext';

const MAX_ATTEMPTS = 5;
const LOCKOUT_DURATION_SEC = 300; // 5 minutes

// Soft Pastel-Pink SVG Sakura Petal (Respects prefers-reduced-motion via CSS)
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
        fill="url(#adminSakuraPetalGrad)"
      />
      <defs>
        <linearGradient
          id="adminSakuraPetalGrad"
          x1="6"
          y1="2"
          x2="18"
          y2="22"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#F9A8D4" stopOpacity="0.58" />
          <stop offset="1" stopColor="#C4B5FD" stopOpacity="0.42" />
        </linearGradient>
      </defs>
    </svg>
  );
}

const SAKURA_PETALS = [
  { left: '9%', delay: '0s', duration: '16s', size: 'w-4 h-4' },
  { left: '26%', delay: '-5s', duration: '19s', size: 'w-3.5 h-3.5' },
  { left: '48%', delay: '-10s', duration: '17s', size: 'w-4 h-4' },
  { left: '72%', delay: '-3s', duration: '20s', size: 'w-3.5 h-3.5' },
  { left: '89%', delay: '-8s', duration: '18s', size: 'w-3 h-3' },
];

export default function SecretAdminLoginPage() {
  const router = useRouter();
  const { login, verifyAdmin2fa, resendAdmin2fa, user } = useAuth();

  // Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Cloudflare Turnstile State
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstileRef = useRef<CloudflareTurnstileRef>(null);

  // Rate Limit & Lockout State
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutRemaining, setLockoutRemaining] = useState(0);

  // 2FA State
  const [step2FA, setStep2FA] = useState(false);
  const [tempToken, setTempToken] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [adminTelegramId, setAdminTelegramId] = useState('7301310227');
  const [timeLeft, setTimeLeft] = useState(300); // 5 minutes in seconds
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);

  // Initialize Rate Limit state from localStorage
  useEffect(() => {
    try {
      const storedLockout = localStorage.getItem('sakura_admin_lockout_until');
      if (storedLockout) {
        const lockoutUntil = parseInt(storedLockout, 10);
        const diff = Math.ceil((lockoutUntil - Date.now()) / 1000);
        if (diff > 0) {
          setLockoutRemaining(diff);
          setFailedAttempts(MAX_ATTEMPTS);
        } else {
          localStorage.removeItem('sakura_admin_lockout_until');
          localStorage.removeItem('sakura_admin_failed_attempts');
        }
      } else {
        const storedAttempts = localStorage.getItem('sakura_admin_failed_attempts');
        if (storedAttempts) {
          setFailedAttempts(parseInt(storedAttempts, 10) || 0);
        }
      }
    } catch {}
  }, []);

  // Lockout Countdown Timer
  useEffect(() => {
    if (lockoutRemaining <= 0) return;

    const timer = setInterval(() => {
      setLockoutRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          try {
            localStorage.removeItem('sakura_admin_lockout_until');
            localStorage.removeItem('sakura_admin_failed_attempts');
          } catch {}
          setFailedAttempts(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [lockoutRemaining]);

  // Trigger Lockout
  const triggerLockout = (seconds = LOCKOUT_DURATION_SEC) => {
    setLockoutRemaining(seconds);
    setFailedAttempts(MAX_ATTEMPTS);
    try {
      localStorage.setItem('sakura_admin_lockout_until', (Date.now() + seconds * 1000).toString());
      localStorage.setItem('sakura_admin_failed_attempts', MAX_ATTEMPTS.toString());
    } catch {}
  };

  const recordFailedAttempt = (customMsg?: string) => {
    const next = failedAttempts + 1;
    setFailedAttempts(next);
    try {
      localStorage.setItem('sakura_admin_failed_attempts', next.toString());
    } catch {}

    if (next >= MAX_ATTEMPTS) {
      triggerLockout(LOCKOUT_DURATION_SEC);
      setErrorMessage(
        '🚨 Rate Limit Triggered: ការប៉ុនប៉ងខុសលើសកំណត់ 5 ដង! ប្រព័ន្ធបានចាក់សោសុវត្ថិភាព 5 នាទី។',
      );
    } else {
      const remaining = MAX_ATTEMPTS - next;
      setErrorMessage(
        (customMsg || 'ការចូលគណនីបានបរាជ័យ (Invalid credentials)') +
          ` (នៅសល់ ${remaining} លើក មុនពេលជាប់សោសុវត្ថិភាព)`,
      );
    }
  };

  // Redirect if already logged in as Admin
  useEffect(() => {
    if (user && user.role === 'ADMIN') {
      router.push('/admin');
    }
  }, [user, router]);

  // 5-minute Countdown Timer for 2FA OTP
  useEffect(() => {
    if (!step2FA) return;
    if (timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [step2FA, timeLeft]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutRemaining > 0 || submitting) return;

    if (!turnstileToken) {
      setErrorMessage(
        'សូមរង់ចាំ Cloudflare Turnstile បញ្ជាក់សុវត្ថិភាពជាមនុស្សសិន (Verifying)...',
      );
      return;
    }

    setErrorMessage(null);
    setSubmitting(true);

    try {
      const res = await login(email.trim(), password, turnstileToken);

      if (res.requires2FA) {
        setTempToken(res.tempToken || '');
        setAdminTelegramId(res.adminTelegramId || '7301310227');
        setTimeLeft(res.expiresIn || 300);
        setStep2FA(true);
        setSubmitting(false);
        return;
      }

      if (res.success) {
        try {
          localStorage.removeItem('sakura_admin_lockout_until');
          localStorage.removeItem('sakura_admin_failed_attempts');
        } catch {}
        router.push('/admin');
      } else {
        turnstileRef.current?.reset();
        setTurnstileToken('');
        const msg = res.error || 'Email ឬ Password មិនត្រឹមត្រូវ (Invalid credentials)';
        if (msg.toLowerCase().includes('rate limit') || msg.toLowerCase().includes('too many')) {
          triggerLockout(LOCKOUT_DURATION_SEC);
          setErrorMessage('🚨 Rate Limit Triggered: ការប៉ុនប៉ងខុសលើសកំណត់! សូមរង់ចាំ 5 នាទី។');
        } else {
          recordFailedAttempt(msg);
        }
      }
    } catch (err: any) {
      turnstileRef.current?.reset();
      setTurnstileToken('');
      const msg = err.message || '';
      if (
        msg.toLowerCase().includes('rate limit') ||
        msg.toLowerCase().includes('too many') ||
        msg.includes('429')
      ) {
        triggerLockout(LOCKOUT_DURATION_SEC);
        setErrorMessage('🚨 Rate Limit Triggered: ការប៉ុនប៉ងខុសលើសកំណត់! សូមរង់ចាំ 5 នាទី។');
      } else {
        recordFailedAttempt(msg || 'មានបញ្ហាក្នុងការតភ្ជាប់ (Connection error)');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutRemaining > 0 || submitting) return;

    if (!twoFactorCode.trim()) {
      setErrorMessage('សូមបញ្ចូលលេខកូដ 2FA (6 ខ្ទង់) ឬ 256-Character Secret Key');
      return;
    }

    setErrorMessage(null);
    setSubmitting(true);

    try {
      const res = await verifyAdmin2fa(tempToken, twoFactorCode.trim());
      if (res.success) {
        try {
          localStorage.removeItem('sakura_admin_lockout_until');
          localStorage.removeItem('sakura_admin_failed_attempts');
        } catch {}
        router.push('/admin');
      } else {
        const msg = res.error || 'លេខកូដ 2FA ឬ Secret Key មិនត្រឹមត្រូវឡើយ';
        if (msg.toLowerCase().includes('rate limit') || msg.toLowerCase().includes('too many')) {
          triggerLockout(LOCKOUT_DURATION_SEC);
          setErrorMessage('🚨 Rate Limit Triggered: ការប៉ុនប៉ង 2FA ខុសលើសកំណត់! សូមរង់ចាំ 5 នាទី។');
        } else {
          recordFailedAttempt(msg);
        }
      }
    } catch (err: any) {
      const msg = err.message || '';
      if (
        msg.toLowerCase().includes('rate limit') ||
        msg.toLowerCase().includes('too many') ||
        msg.includes('429')
      ) {
        triggerLockout(LOCKOUT_DURATION_SEC);
        setErrorMessage('🚨 Rate Limit Triggered: ការប៉ុនប៉ង 2FA ខុសលើសកំណត់! សូមរង់ចាំ 5 នាទី។');
      } else {
        recordFailedAttempt(msg || 'មានបញ្ហាក្នុងការផ្ទៀងផ្ទាត់ 2FA');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend2FA = async () => {
    if (resending || timeLeft > 270 || lockoutRemaining > 0) return; // 30s cooldown
    setResending(true);
    setErrorMessage(null);
    setResendSuccess(false);

    try {
      const res = await resendAdmin2fa(tempToken);
      if (res.success) {
        setTimeLeft(300);
        setResendSuccess(true);
        setTimeout(() => setResendSuccess(false), 4000);
      } else {
        setErrorMessage(res.error || 'បរាជ័យក្នុងការផ្ញើកូដឡើងវិញ');
      }
    } catch {
      setErrorMessage('មានបញ្ហាក្នុងការផ្ញើកូដឡើងវិញ');
    } finally {
      setResending(false);
    }
  };

  // Compute remaining attempts and status styling for the Rate Limit Bento Card
  const remainingAttempts = lockoutRemaining > 0 ? 0 : Math.max(0, MAX_ATTEMPTS - failedAttempts);
  const progressPercentage = (remainingAttempts / MAX_ATTEMPTS) * 100;

  const rateLimitTone =
    remainingAttempts === 0
      ? {
          pillClass: 'bg-red-50 text-[#EF4444] border-red-200',
          barClass: 'bg-[#EF4444]',
          iconClass: 'bg-red-50 text-[#EF4444] border-red-200/80',
        }
      : remainingAttempts <= 2
      ? {
          pillClass: 'bg-amber-50 text-[#D97706] border-amber-200',
          barClass: 'bg-[#F59E0B]',
          iconClass: 'bg-amber-50 text-[#D97706] border-amber-200/80',
        }
      : {
          pillClass: 'bg-[#DCFCE7] text-[#10B981] border-emerald-200',
          barClass: 'bg-[#10B981]',
          iconClass: 'bg-[#DCFCE7] text-[#10B981] border-emerald-200/80',
        };

  const isStep1FormReady =
    email.trim().length > 0 &&
    password.length > 0 &&
    Boolean(turnstileToken) &&
    lockoutRemaining === 0 &&
    !submitting;

  return (
    <div className="sakura-page-bg min-h-screen bg-gradient-to-br from-[#FAF8FF] via-[#F4F0FF] to-[#FAF8FF] text-[#1E1B4B] flex flex-col justify-between relative overflow-x-hidden selection:bg-[#7C3AED]/20 selection:text-[#7C3AED] px-3.5 sm:px-6 lg:px-8 py-6 sm:py-10">
      {/* Explicit robots meta tag for restricted internal page */}
      <meta name="robots" content="noindex, nofollow" />

      {/* Soft Ambient Pastel Gradient Mesh Blobs & Drifting Sakura Petals */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        <div className="animate-blob-float absolute -top-28 -left-24 w-[440px] h-[440px] rounded-full bg-[#EDE9FE]/90 blur-[115px]" />
        <div
          className="animate-blob-float absolute top-[20%] -right-24 w-[400px] h-[400px] rounded-full bg-[#FCE7F3]/80 blur-[120px]"
          style={{ animationDelay: '-4s' }}
        />
        <div
          className="animate-blob-float absolute bottom-8 left-[14%] w-[430px] h-[430px] rounded-full bg-[#E0E7FF]/75 blur-[120px]"
          style={{ animationDelay: '-7s' }}
        />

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
      <header className="w-full max-w-lg mx-auto relative z-10 flex items-center justify-between pb-3">
        <Link
          href="/"
          aria-label="ត្រឡប់ទៅទំព័រដើម SakuraAPI"
          className="glass-card sakura-card min-h-[44px] px-4 py-2 !rounded-full inline-flex items-center gap-2 text-xs font-extrabold text-[#1E1B4B] sakura-text-main hover:border-[#A78BFA] transition active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#7C3AED]/25"
        >
          <ArrowLeft className="w-4 h-4 text-[#7C3AED]" />
          <span>ទំព័រដើម (Home)</span>
        </Link>

        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#EDE9FE]/90 border border-[#C4B5FD]/80 text-[11px] font-extrabold text-[#7C3AED]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#7C3AED]" />
          <span>Internal Gateway</span>
        </span>
      </header>

      {/* Main Centered Bento Container */}
      <main className="w-full max-w-lg mx-auto my-auto relative z-10 py-2 sm:py-4 space-y-4 sm:space-y-5">
        {/* BENTO ITEM 1: Brand & Restricted Portal Header Card */}
        <section
          aria-labelledby="admin-access-heading"
          className="glass-card sakura-card p-5 sm:p-6 flex flex-col sm:flex-row items-center text-center sm:text-left gap-4 sm:gap-5 ring-1 ring-purple-200/70 animate-slide-up-1"
        >
          {/* Logo Rounded Square with Gradient Border & Soft Glow */}
          <Link
            href="/"
            aria-label="SakuraAPI Home"
            className="group relative shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#7C3AED]/30 rounded-3xl"
          >
            <div className="w-20 h-20 sm:w-22 sm:h-22 rounded-3xl p-1 bg-gradient-to-tr from-[#7C3AED] via-[#A78BFA] to-[#EC4899] shadow-[0_10px_28px_rgba(124,58,237,0.28)] transition-transform duration-300 group-hover:scale-[1.03]">
              <div className="w-full h-full rounded-[20px] bg-white/95 flex items-center justify-center p-2">
                <img
                  src="/logo.png"
                  alt="SakuraAPI Logo"
                  className="w-full h-full object-contain drop-shadow-[0_2px_8px_rgba(124,58,237,0.22)]"
                />
              </div>
            </div>
          </Link>

          <div className="space-y-1.5 min-w-0">
            {/* Soft Purple Glass Pill with Shield Icon */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EDE9FE]/90 border border-[#C4B5FD] text-[#7C3AED] text-[11px] font-extrabold uppercase tracking-wider shadow-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
              <span>ADMIN PORTAL &bull; RESTRICTED</span>
            </div>

            <h1
              id="admin-access-heading"
              className="khmer-leading text-xl sm:text-2xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight"
            >
              {step2FA ? 'ផ្ទៀងផ្ទាត់ 2FA & Secret Key' : 'SakuraAPI Admin Access'}
            </h1>

            <p className="khmer-leading text-xs sm:text-sm text-[#64748B] sakura-text-muted leading-[1.7]">
              {step2FA
                ? `លេខកូដសុវត្ថិភាពត្រូវបានបញ្ជូនទៅកាន់ Telegram Bot (ID: ${adminTelegramId})`
                : 'ផ្ទាំងគ្រប់គ្រងប្រព័ន្ធផ្ទៃក្នុង (Internal Administration Control)'}
            </p>
          </div>
        </section>

        {/* BENTO ITEM 2: Main Focal Login Glass Card */}
        <section
          aria-label="Administrator Authentication"
          className="glass-card sakura-card p-5 sm:p-7 bg-white/82 backdrop-blur-2xl ring-1 ring-[#C4B5FD]/80 shadow-[0_16px_48px_rgba(124,58,237,0.14)] flex flex-col justify-between space-y-5 animate-slide-up-2"
        >
            {/* ========================================================= */}
            {/* STEP 2: 2FA & ROTATING 256-CHAR SECRET KEY */}
            {/* ========================================================= */}
            {step2FA ? (
              <div className="space-y-4">
                {/* 2FA Header Info Subcard */}
                <div className="sakura-subcard p-4 rounded-2xl bg-[#F8F7FF] border border-[#DDD6FE] flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#EDE9FE] border border-[#C4B5FD] flex items-center justify-center shrink-0 text-[#7C3AED]">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="font-extrabold text-[#1E1B4B] sakura-text-main">
                      Admin 2FA Verification Active
                    </div>
                    <p className="khmer-leading text-[#64748B] sakura-text-muted text-[11px] leading-[1.7]">
                      យើងបានផ្ញើ <strong className="text-[#7C3AED]">លេខកូដ 6 ខ្ទង់</strong> និង{' '}
                      <strong className="text-[#9333EA]">Secret Key 256 តួអក្សរ</strong> ទៅកាន់ Telegram Bot របស់អ្នក (Admin ID:{' '}
                      <code className="font-num text-[#10B981] font-bold">{adminTelegramId}</code>)។
                    </p>
                  </div>
                </div>

                {/* Countdown Timer Bar */}
                <div className="sakura-subcard flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[#FAF8FF] border border-[#EDE9FE] text-xs">
                  <div className="flex items-center gap-2 text-[#64748B] sakura-text-muted font-semibold">
                    <Clock className="w-4 h-4 text-[#7C3AED]" />
                    <span className="khmer-leading">សុពលភាពនៅសល់:</span>
                  </div>
                  <div
                    className={`font-num font-extrabold text-sm ${
                      timeLeft < 60 ? 'text-[#EF4444] animate-pulse' : 'text-[#10B981]'
                    }`}
                  >
                    {formatTime(timeLeft)}
                  </div>
                </div>

                {/* Inline Error Alert */}
                {errorMessage && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="p-3.5 rounded-2xl bg-red-50/95 border border-red-200 text-red-700 text-xs font-bold flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-[#EF4444] mt-0.5" />
                    <span className="khmer-leading">{errorMessage}</span>
                  </div>
                )}

                {/* Resend Success Alert */}
                {resendSuccess && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="p-3.5 rounded-2xl bg-emerald-50/95 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-[#10B981]" />
                    <span className="khmer-leading">
                      កូដ 2FA ថ្មី និង 256-Char Secret Key ត្រូវបានផ្ញើរួចរាល់!
                    </span>
                  </div>
                )}

                {/* 2FA Verification Form */}
                <form onSubmit={handleVerify2FA} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="admin-2fa-code"
                      className="khmer-leading block text-xs font-extrabold text-[#1E1B4B] sakura-text-main"
                    >
                      បញ្ចូលលេខកូដ 2FA (6 ខ្ទង់) ឬ 256-Character Secret Key:
                    </label>
                    <div className="relative">
                      <Key className="w-4 h-4 text-[#7C3AED] absolute left-3.5 top-3.5 pointer-events-none" />
                      <textarea
                        id="admin-2fa-code"
                        rows={2}
                        required
                        autoFocus
                        disabled={timeLeft === 0 || submitting || lockoutRemaining > 0}
                        value={twoFactorCode}
                        onChange={(e) => setTwoFactorCode(e.target.value)}
                        placeholder="e.g. 123456 ឬ paste 256-char secret key..."
                        className="sakura-subcard w-full pl-10 pr-4 py-3 rounded-2xl bg-white/90 border border-[#DDD6FE] text-xs sm:text-sm font-mono font-bold text-[#1E1B4B] sakura-text-main placeholder:text-[#64748B]/70 focus:outline-none focus:ring-2 focus:ring-[#7C3AED] focus:border-[#7C3AED] disabled:opacity-50 transition"
                      />
                    </div>
                    <p className="khmer-leading text-[11px] text-[#64748B] sakura-text-muted leading-[1.65]">
                      អ្នកអាចបញ្ចូលលេខកូដ 6 ខ្ទង់ ឬ paste 256-character secret key ពី Telegram Bot។
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || timeLeft === 0 || lockoutRemaining > 0 || !twoFactorCode.trim()}
                    className="btn-gradient w-full h-[54px] px-6 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#7C3AED]/30"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : lockoutRemaining > 0 ? (
                      <Lock className="w-4 h-4" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    <span className="khmer-leading">
                      {lockoutRemaining > 0
                        ? `ជាប់សោសុវត្ថិភាព (${formatTime(lockoutRemaining)})`
                        : 'ផ្ទៀងផ្ទាត់ & ចូល Admin Panel'}
                    </span>
                  </button>
                </form>

                {/* Resend & Back Controls */}
                <div className="pt-3 border-t border-purple-100/90 sakura-divider flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setStep2FA(false);
                      setErrorMessage(null);
                    }}
                    className="min-h-[44px] px-2 text-[#64748B] hover:text-[#1E1B4B] font-bold inline-flex items-center gap-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] rounded-lg"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span className="khmer-leading">ត្រឡប់ក្រោយ</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResend2FA}
                    disabled={resending || timeLeft > 270 || lockoutRemaining > 0}
                    className="min-h-[44px] px-2 text-[#7C3AED] hover:text-[#6D28D9] font-extrabold inline-flex items-center gap-1.5 transition disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] rounded-lg"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                    <span className="khmer-leading">
                      {resending ? 'កំពុងផ្ញើ...' : 'ផ្ញើកូដម្តងទៀត'}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              /* ========================================================= */
              /* STEP 1: ADMIN EMAIL & PASSWORD */
              /* ========================================================= */
              <form onSubmit={handleAdminLogin} className="space-y-4" noValidate>
                {/* Inline Friendly Error Message (with aria-live for accessibility) */}
                {errorMessage && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="p-3.5 rounded-2xl bg-red-50/95 border border-red-200 text-red-700 text-xs font-bold flex items-start gap-2.5 animate-in fade-in duration-150"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-[#EF4444] mt-0.5" />
                    <div className="space-y-1">
                      <span className="khmer-leading block">{errorMessage}</span>
                      {lockoutRemaining > 0 && (
                        <span className="font-num text-[11px] font-extrabold text-[#EF4444] block">
                          សូមរង់ចាំ: {formatTime(lockoutRemaining)} (Lockout Countdown)
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* 1. Email Field */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-email-input"
                    className="khmer-leading block text-xs font-extrabold text-[#1E1B4B] sakura-text-main"
                  >
                    Email គណនី Admin <span className="text-[#7C3AED]">*</span>
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 text-[#7C3AED] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="admin-email-input"
                      type="email"
                      name="username"
                      autoComplete="username"
                      required
                      disabled={submitting || lockoutRemaining > 0}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@example.com"
                      className="sakura-subcard w-full h-[50px] pl-10 pr-4 rounded-2xl bg-white/90 border border-[#DDD6FE] text-xs sm:text-sm font-semibold text-[#1E1B4B] sakura-text-main placeholder:text-[#64748B]/75 focus:outline-none focus:ring-2 focus:ring-[#7C3AED] focus:border-[#7C3AED] disabled:opacity-50 transition"
                    />
                  </div>
                </div>

                {/* 2. Password Field with Show/Hide Toggle */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-password-input"
                    className="khmer-leading block text-xs font-extrabold text-[#1E1B4B] sakura-text-main"
                  >
                    Password សម្ងាត់ <span className="text-[#7C3AED]">*</span>
                  </label>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 text-[#7C3AED] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="admin-password-input"
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      autoComplete="current-password"
                      required
                      disabled={submitting || lockoutRemaining > 0}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••••••"
                      className="sakura-subcard w-full h-[50px] pl-10 pr-12 rounded-2xl bg-white/90 border border-[#DDD6FE] text-xs sm:text-sm font-mono font-semibold text-[#1E1B4B] sakura-text-main placeholder:text-[#64748B]/75 focus:outline-none focus:ring-2 focus:ring-[#7C3AED] focus:border-[#7C3AED] disabled:opacity-50 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="min-w-[44px] min-h-[44px] absolute right-1 top-1/2 -translate-y-1/2 rounded-xl flex items-center justify-center text-[#64748B] hover:text-[#7C3AED] hover:bg-purple-50/70 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* 3. Centered Cloudflare Turnstile Area (No excess vertical gap, ~65px reserved height) */}
                <div className="sakura-subcard px-3 py-2.5 rounded-2xl bg-[#FAF8FF]/95 border border-[#EDE9FE]">
                  <CloudflareTurnstile
                    ref={turnstileRef}
                    onVerify={(token) => {
                      setTurnstileToken(token);
                      setErrorMessage(null);
                    }}
                    onExpire={() => setTurnstileToken('')}
                    theme="light"
                    action="admin-login"
                  />
                </div>

                {/* 4. Full-Width Pill-Shaped Gradient Button (54px tall) */}
                <button
                  type="submit"
                  disabled={!isStep1FormReady}
                  className="btn-gradient w-full h-[54px] px-6 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#7C3AED]/30"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span className="khmer-leading">កំពុងផ្ទៀងផ្ទាត់... (Verifying...)</span>
                    </>
                  ) : lockoutRemaining > 0 ? (
                    <>
                      <Lock className="w-4 h-4" />
                      <span className="khmer-leading">
                        ជាប់សោសុវត្ថិភាព ({formatTime(lockoutRemaining)})
                      </span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span className="khmer-leading">បន្តទៅកាន់ការផ្ទៀងផ្ទាត់ 2FA</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {/* 5. Small Security Gateway Footer Inside Login Card */}
            <div className="pt-3.5 border-t border-purple-100/90 sakura-divider text-center space-y-0.5">
              <p className="text-[11px] font-semibold text-[#64748B] sakura-text-muted">
                SakuraAPI Internal Secure Gateway &bull; Rate Limit Protected (5 req/min)
              </p>
              <p className="khmer-leading text-[10px] text-[#64748B]/85 sakura-text-muted">
                sakuraapi.lol &copy; 2026. រក្សាសិទ្ធិគ្រប់យ៉ាង
              </p>
            </div>
        </section>
      </main>

      {/* Bottom Spacer */}
      <div className="h-2" aria-hidden="true" />
    </div>
  );
}
