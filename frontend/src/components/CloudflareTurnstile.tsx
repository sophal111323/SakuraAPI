'use client';

import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import { ShieldCheck, Loader2, AlertCircle } from 'lucide-react';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement | string,
        params: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          size?: 'normal' | 'flexible' | 'compact';
          action?: string;
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: (errorCode: string) => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
      getResponse: (widgetId?: string) => string | undefined;
    };
    onloadTurnstileCallback?: () => void;
  }
}

export interface CloudflareTurnstileRef {
  reset: () => void;
  getResponse: () => string | undefined;
}

interface CloudflareTurnstileProps {
  siteKey?: string;
  onVerify: (token: string) => void;
  onExpire?: () => void;
  onError?: (error: string) => void;
  theme?: 'dark' | 'light' | 'auto';
  action?: string;
}

// Default Cloudflare Turnstile Site Key
const DEFAULT_SITE_KEY = '0x4AAAAAAF2CQJp_vTTrYyYx';

const CloudflareTurnstile = forwardRef<CloudflareTurnstileRef, CloudflareTurnstileProps>(
  ({ siteKey, onVerify, onExpire, onError, theme = 'dark', action = 'admin-login' }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const widgetIdRef = useRef<string | null>(null);
    const [isLoaded, setIsLoaded] = useState(false);
    const [isVerified, setIsVerified] = useState(false);
    const [hasError, setHasError] = useState(false);

    const activeSiteKey =
      siteKey ||
      process.env.NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY ||
      DEFAULT_SITE_KEY;

    useImperativeHandle(ref, () => ({
      reset: () => {
        if (widgetIdRef.current && window.turnstile) {
          try {
            window.turnstile.reset(widgetIdRef.current);
            setIsVerified(false);
            setHasError(false);
          } catch {}
        }
      },
      getResponse: () => {
        if (widgetIdRef.current && window.turnstile) {
          try {
            return window.turnstile.getResponse(widgetIdRef.current);
          } catch {}
        }
        return undefined;
      },
    }));

    useEffect(() => {
      let isMounted = true;

      const renderWidget = () => {
        if (!containerRef.current || !window.turnstile || widgetIdRef.current) return;

        try {
          // Clear any previous children
          containerRef.current.innerHTML = '';

          const id = window.turnstile.render(containerRef.current, {
            sitekey: activeSiteKey,
            theme,
            size: 'normal',
            action,
            callback: (token: string) => {
              if (!isMounted) return;
              setIsVerified(true);
              setHasError(false);
              onVerify(token);
            },
            'expired-callback': () => {
              if (!isMounted) return;
              setIsVerified(false);
              onExpire?.();
            },
            'error-callback': (code: string) => {
              if (!isMounted) return;
              setHasError(true);
              setIsVerified(false);
              onError?.(code);
            },
          });

          widgetIdRef.current = id;
          if (isMounted) setIsLoaded(true);
        } catch (e) {
          console.error('[Turnstile] Render error:', e);
          if (isMounted) setHasError(true);
        }
      };

      // Check if script is already present
      const scriptId = 'cf-turnstile-script';
      let script = document.getElementById(scriptId) as HTMLScriptElement | null;

      if (!script) {
        script = document.createElement('script');
        script.id = scriptId;
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;

        script.onload = () => {
          if (isMounted) renderWidget();
        };

        script.onerror = () => {
          if (isMounted) {
            setHasError(true);
            onError?.('Failed to load Cloudflare Turnstile script');
          }
        };

        document.head.appendChild(script);
      } else {
        if (window.turnstile) {
          renderWidget();
        } else {
          script.addEventListener('load', renderWidget);
        }
      }

      return () => {
        isMounted = false;
        if (widgetIdRef.current && window.turnstile) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {}
          widgetIdRef.current = null;
        }
      };
    }, [activeSiteKey, theme, action]);

    const isLight = theme === 'light';

    return (
      <div className="w-full flex flex-col items-center justify-center space-y-2 max-w-full overflow-hidden">
        {/* Turnstile Container (reserves ~65px height with zero layout jump, scaled safely on 360px screens) */}
        <div
          ref={containerRef}
          className="min-h-[65px] max-w-full flex items-center justify-center transition-all duration-300 max-[375px]:scale-[0.92] origin-center"
        />

        {/* Status indicator below widget */}
        {!isLoaded && !hasError && (
          <div
            className={`flex items-center gap-2 text-[11px] font-semibold ${
              isLight ? 'text-[#64748B]' : 'text-zinc-400'
            }`}
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7C3AED]" />
            <span>កំពុងដំណើរការ Cloudflare Turnstile...</span>
          </div>
        )}

        {isVerified && (
          <div
            className={`flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full border animate-fade-in ${
              isLight
                ? 'bg-[#DCFCE7]/90 text-[#10B981] border-emerald-200 shadow-xs'
                : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Verified &bull; Cloudflare Turnstile Passed</span>
          </div>
        )}

        {hasError && (
          <div
            className={`flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold px-3 py-1.5 rounded-xl border ${
              isLight
                ? 'bg-red-50/95 text-red-700 border-red-200'
                : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>ការផ្ទៀងផ្ទាត់ Turnstile បរាជ័យ (Turnstile failed)</span>
            <button
              type="button"
              onClick={() => {
                setHasError(false);
                if (widgetIdRef.current && window.turnstile) {
                  try {
                    window.turnstile.reset(widgetIdRef.current);
                  } catch {}
                }
              }}
              className="px-2 py-0.5 rounded-lg bg-white text-[#7C3AED] border border-purple-200 font-extrabold hover:bg-purple-50 transition"
            >
              ព្យាយាមម្តងទៀត (Retry)
            </button>
          </div>
        )}
      </div>
    );
  }
);

CloudflareTurnstile.displayName = 'CloudflareTurnstile';

export default CloudflareTurnstile;

