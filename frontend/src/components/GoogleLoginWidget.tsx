'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Loader2, AlertCircle, ShieldCheck, CheckCircle2 } from 'lucide-react';

interface GoogleLoginWidgetProps {
  buttonText?: string;
  isRegister?: boolean;
}

// Google Official Multi-Color 'G' Logo
function GoogleIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
        fill="#EA4335"
      />
    </svg>
  );
}

export default function GoogleLoginWidget({
  buttonText = 'ចូលគណនីតាមរយៈ Google',
  isRegister = false,
}: GoogleLoginWidgetProps) {
  const router = useRouter();
  const { googleAuth } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfigNotice, setShowConfigNotice] = useState(false);
  const [demoEmail, setDemoEmail] = useState('');
  const [demoName, setDemoName] = useState('');
  const [isDemoOpen, setIsDemoOpen] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  const GOOGLE_CLIENT_ID =
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

  // 1. Handle incoming Google OAuth2 redirect authorization code
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const authError = params.get('error');

    if (authError) {
      setError(`Google OAuth Error: ${authError}`);
      const cleanUrl = `${window.location.origin}${window.location.pathname}`;
      window.history.replaceState({}, document.title, cleanUrl);
      return;
    }

    if (code) {
      setLoading(true);
      setError(null);

      const cleanUrl = `${window.location.origin}${window.location.pathname}`;
      window.history.replaceState({}, document.title, cleanUrl);

      googleAuth({ code, redirectUri: cleanUrl })
        .then((res) => {
          if (res.success) {
            router.push('/dashboard');
          } else {
            setError(res.error || 'ការផ្ទៀងផ្ទាត់គណនី Google បរាជ័យ សូមព្យាយាមម្តងទៀត');
          }
        })
        .catch((err) => {
          setError(err.message || 'មានបញ្ហាតភ្ជាប់ទៅកាន់ប្រព័ន្ធ Google Auth');
        })
        .finally(() => {
          setLoading(false);
        });
    }
  }, [googleAuth, router]);

  // 2. Load Google Identity Services (GIS) library for 1-click popup if CLIENT_ID is present
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || typeof window === 'undefined') return;

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if ((window as any).google?.accounts?.id) {
        (window as any).google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: async (response: any) => {
            if (response.credential) {
              setLoading(true);
              setError(null);
              const res = await googleAuth({ credential: response.credential });
              setLoading(false);
              if (res.success) {
                router.push('/dashboard');
              } else {
                setError(res.error || 'ការផ្ទៀងផ្ទាត់គណនី Google បរាជ័យ');
              }
            }
          },
        });
      }
    };
    document.body.appendChild(script);

    return () => {
      document.body.removeChild(script);
    };
  }, [GOOGLE_CLIENT_ID, googleAuth, router]);

  const handleGoogleClick = () => {
    setError(null);

    // If GOOGLE_CLIENT_ID is not configured yet, show notice with quick demo option
    if (!GOOGLE_CLIENT_ID) {
      setShowConfigNotice(true);
      return;
    }

    setLoading(true);
    if (typeof window !== 'undefined') {
      const redirectUri = `${window.location.origin}${window.location.pathname}`;
      const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(
        GOOGLE_CLIENT_ID
      )}&redirect_uri=${encodeURIComponent(
        redirectUri
      )}&response_type=code&scope=${encodeURIComponent(
        'openid email profile'
      )}&access_type=offline&prompt=select_account`;

      window.location.href = authUrl;
    }
  };

  const handleMockGoogleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demoEmail) {
      setError('សូមបញ្ចូលអ៊ីមែល Google');
      return;
    }
    setLoading(true);
    setError(null);

    // Create a mock Google ID token payload for local testing
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64');
    const payload = Buffer.from(
      JSON.stringify({
        sub: `google_${Date.now()}`,
        email: demoEmail.toLowerCase().trim(),
        name: demoName.trim() || demoEmail.split('@')[0],
        picture: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(demoEmail)}`,
        email_verified: true,
      })
    ).toString('base64');
    const mockToken = `${header}.${payload}.signature`;

    const res = await googleAuth({ credential: mockToken });
    setLoading(false);
    if (res.success) {
      router.push('/dashboard');
    } else {
      setError(res.error || 'ការចូលគណនីសាកល្បងបានបរាជ័យ');
    }
  };

  return (
    <div className="w-full flex flex-col items-center justify-center space-y-4">
      {/* Friendly Error Message Area */}
      {error && (
        <div
          role="alert"
          className="w-full p-3.5 rounded-2xl bg-red-50/95 border border-red-200 text-red-700 text-xs font-semibold flex items-start gap-2.5 animate-slide-up-1 shadow-sm"
        >
          <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
          <span className="khmer-leading">{error}</span>
        </div>
      )}

      {/* White "Sign in / Register with Google" Button (52px tall, full width, Official Google G Logo) */}
      <button
        type="button"
        onClick={handleGoogleClick}
        disabled={loading}
        aria-label={buttonText}
        className="group relative w-full min-h-[52px] py-3.5 px-6 rounded-2xl bg-white hover:bg-[#FAF8FF] active:bg-[#F3E8FF]/60 text-[#1E1B4B] font-extrabold text-sm sm:text-base transition-all duration-200 shadow-[0_8px_28px_rgba(124,58,237,0.14)] hover:shadow-[0_12px_34px_rgba(124,58,237,0.22)] hover:-translate-y-0.5 flex items-center justify-center gap-3 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed overflow-hidden border border-[#C4B5FD]/80 ring-1 ring-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#7C3AED]/30"
      >
        {/* Subtle Purple Shimmer on Hover */}
        <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-purple-500/[0.06] to-transparent pointer-events-none" />

        {loading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin text-[#7C3AED] shrink-0" />
            <span className="khmer-leading font-bold text-[#7C3AED] text-xs sm:text-sm">
              កំពុងផ្ទៀងផ្ទាត់ជាមួយ Google...
            </span>
          </>
        ) : (
          <>
            <div className="w-7 h-7 rounded-full bg-white border border-purple-100 flex items-center justify-center shrink-0 shadow-sm">
              <GoogleIcon className="w-5 h-5" />
            </div>
            <span className="khmer-leading font-extrabold tracking-wide text-[#1E1B4B]">
              {buttonText}
            </span>
          </>
        )}
      </button>

      {/* Google Configuration Notice (if GOOGLE_CLIENT_ID is not configured in .env.local) */}
      {showConfigNotice && !GOOGLE_CLIENT_ID && (
        <div className="w-full p-4 rounded-2xl bg-[#F3E8FF]/80 border border-purple-200 text-xs text-[#1E1B4B] space-y-3 animate-slide-up-1">
          <div className="flex items-center gap-2 text-[#7C3AED] font-extrabold">
            <AlertCircle className="w-4 h-4 text-[#7C3AED] shrink-0" />
            <span>ព័ត៌មានបន្ថែម៖ ត្រូវការ Google Client ID</span>
          </div>
          <p className="khmer-leading text-[11px] text-[#475569]">
            ដើម្បីបើកផ្ទាំង Google OAuth ផ្លូវការ សូមបញ្ចូល{' '}
            <code className="px-1.5 py-0.5 rounded bg-white text-[#7C3AED] font-mono text-[10px] border border-purple-200">
              NEXT_PUBLIC_GOOGLE_CLIENT_ID
            </code>{' '}
            នៅក្នុងឯកសារ <code className="text-[#1E1B4B] font-bold">frontend/.env.local</code>។
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setIsDemoOpen(!isDemoOpen)}
              className="text-xs text-[#7C3AED] hover:text-[#6D28D9] underline font-bold"
            >
              {isDemoOpen
                ? '▲ បិទការសាកល្បង'
                : '▶ ឬចុចត្រង់នេះ ដើម្បីសាកល្បង Login ជាមួយ Google Email ឥឡូវនេះ (Test Mode)'}
            </button>
          </div>

          {isDemoOpen && (
            <form
              onSubmit={handleMockGoogleLogin}
              className="pt-2 space-y-2 border-t border-purple-200"
            >
              <input
                type="email"
                placeholder="ឧ. yourname@gmail.com"
                value={demoEmail}
                onChange={(e) => setDemoEmail(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-purple-200 text-xs text-[#1E1B4B] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/40"
              />
              <input
                type="text"
                placeholder="ឈ្មោះរបស់អ្នក (ឧ. Sophal Topup)"
                value={demoName}
                onChange={(e) => setDemoName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-purple-200 text-xs text-[#1E1B4B] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/40"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#C084FC] hover:opacity-95 text-white font-extrabold text-xs transition shadow-md shadow-purple-500/20"
              >
                {loading ? 'កំពុងដំណើរការ...' : 'ចូលគណនីភ្លាមៗ (Test Google Sign-In)'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* 4. Google OAuth 2.0 Security Note (Shield Icon + Helper Text) */}
      <div className="w-full p-3.5 rounded-2xl bg-[#FAF8FF]/90 border border-[#EDE9FE] space-y-1 text-center">
        <p className="khmer-leading text-xs text-[#1E1B4B] sakura-text-main font-extrabold flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
          <span>ផ្ទៀងផ្ទាត់ដោយផ្ទាល់តាម Google OAuth 2.0 (Google Identity)</span>
        </p>
        <p className="khmer-leading text-[11px] text-[#64748B] sakura-text-muted max-w-xs mx-auto">
          សុវត្ថិភាពខ្ពស់ មិនចាំបាច់បំពេញលេខសម្ងាត់ ចុចតែមួយ Click ចូលប្រើ Dashboard បានភ្លាម។
        </p>
      </div>
    </div>
  );
}

