'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import {
  LayoutDashboard,
  Gamepad2,
  Receipt,
  History,
  Key,
  BookOpen,
  LogOut,
  Wallet,
  Menu,
  X,
  ShieldCheck,
  Users,
  Coins,
  Activity,
  ChevronRight,
  Plus,
  Bell,
  Sun,
  Moon,
  BarChart3,
  CheckCircle2,
  Clock,
  XCircle,
  Sparkles,
  CheckCheck,
  ChevronDown,
  Store,
  Settings,
  Gem,
} from 'lucide-react';

export interface NavNotificationItem {
  id: string;
  orderNumber: string;
  game: string;
  product: string;
  amount: string;
  status: string;
  createdAt: string;
}

interface NavigationProps {
  pageTitle?: string;
  pendingCount?: number;
  notifications?: NavNotificationItem[];
  activeMobileTab?: 'overview' | 'topup' | 'orders' | 'funding' | 'analytics';
  onMobileTabChange?: (tab: 'overview' | 'topup' | 'orders' | 'funding' | 'analytics') => void;
}

export default function Navigation({
  pageTitle,
  pendingCount: propPendingCount,
  notifications: propNotifications,
  activeMobileTab,
  onMobileTabChange,
}: NavigationProps = {}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, reseller, token, logout, loading } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [readIds, setReadIds] = useState<string[]>([]);
  const [fetchedNotifications, setFetchedNotifications] = useState<NavNotificationItem[]>([]);
  const [fetchedPendingCount, setFetchedPendingCount] = useState<number>(0);
  const [hashTab, setHashTab] = useState<string>('');
  const [mounted, setMounted] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const isAdmin = user?.role === 'ADMIN';
  const isAdminSidebarRoute =
    Boolean(pathname?.startsWith('/admin')) &&
    !pathname?.startsWith('/admin/sakuraapi030511');
  const apiUrlBase = process.env.NEXT_PUBLIC_API_URL || 'https://sakuraapi.lol/api/v1';

  // Initialize theme & read notification IDs from localStorage
  useEffect(() => {
    setMounted(true);
    if (typeof window === 'undefined') return;
    const savedTheme = localStorage.getItem('sakura_theme') as 'light' | 'dark' | null;
    const initialTheme = savedTheme === 'dark' ? 'dark' : 'light';
    setTheme(initialTheme);
    document.documentElement.setAttribute('data-theme', initialTheme);

    try {
      const savedRead = localStorage.getItem('sakura_read_notifs');
      if (savedRead) {
        setReadIds(JSON.parse(savedRead));
      }
    } catch {
      // Ignore parse error
    }

    const updateHash = () => {
      setHashTab(window.location.hash);
    };
    const handleThemeSync = (e: Event) => {
      const detail = (e as CustomEvent<'light' | 'dark'>).detail;
      if (detail === 'light' || detail === 'dark') {
        setTheme(detail);
      } else {
        const stored = localStorage.getItem('sakura_theme') as 'light' | 'dark' | null;
        setTheme(stored === 'dark' ? 'dark' : 'light');
      }
    };
    updateHash();
    window.addEventListener('hashchange', updateHash);
    window.addEventListener('sakura-theme-change', handleThemeSync);
    return () => {
      window.removeEventListener('hashchange', updateHash);
      window.removeEventListener('sakura-theme-change', handleThemeSync);
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isAdminSidebarRoute) {
      document.documentElement.setAttribute('data-admin-sidebar', 'true');
    } else {
      document.documentElement.removeAttribute('data-admin-sidebar');
    }
    return () => {
      document.documentElement.removeAttribute('data-admin-sidebar');
    };
  }, [isAdminSidebarRoute]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch notifications & pending count if not provided via props (for non-dashboard pages)
  useEffect(() => {
    if (propNotifications !== undefined && propPendingCount !== undefined) return;
    if (!user || isAdmin) return;

    const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);
    if (!authToken) return;

    let cancelled = false;
    const loadSummary = async () => {
      try {
        const res = await fetch(`${apiUrlBase}/reseller/dashboard?days=7`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok || cancelled) return;
        const json = await res.json();
        const payload = json.data || json;
        if (!cancelled) {
          setFetchedNotifications(payload?.recentOrders || []);
          setFetchedPendingCount(payload?.metrics?.pendingOrders || 0);
        }
      } catch {
        // Ignore background fetch error
      }
    };

    loadSummary();
    return () => {
      cancelled = true;
    };
  }, [user, isAdmin, token, propNotifications, propPendingCount, apiUrlBase]);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('sakura_theme', next);
      document.documentElement.setAttribute('data-theme', next);
      window.dispatchEvent(new CustomEvent('sakura-theme-change', { detail: next }));
    }
  };

  const notifications = propNotifications !== undefined ? propNotifications : fetchedNotifications;
  const pendingCount = propPendingCount !== undefined ? propPendingCount : fetchedPendingCount;

  const unreadCount = notifications.filter(
    (n) => !readIds.includes(`${n.id}_${n.status}`),
  ).length;

  const markAllAsRead = () => {
    const allKeys = notifications.map((n) => `${n.id}_${n.status}`);
    const merged = Array.from(new Set([...readIds, ...allKeys])).slice(-100);
    setReadIds(merged);
    if (typeof window !== 'undefined') {
      localStorage.setItem('sakura_read_notifs', JSON.stringify(merged));
    }
  };

  const markOneAsRead = (n: NavNotificationItem) => {
    const key = `${n.id}_${n.status}`;
    if (readIds.includes(key)) return;
    const merged = [...readIds, key].slice(-100);
    setReadIds(merged);
    if (typeof window !== 'undefined') {
      localStorage.setItem('sakura_read_notifs', JSON.stringify(merged));
    }
  };

  // Compute dynamic Page Title if not explicitly passed
  const resolvedPageTitle = React.useMemo(() => {
    if (pageTitle) return pageTitle;
    if (pathname === '/dashboard') return 'ផ្ទាំងគ្រប់គ្រង (Dashboard)';
    if (pathname.startsWith('/categories')) return 'បញ្ចូលហ្គេម (Top-up)';
    if (pathname.startsWith('/orders')) return 'ប្រវត្តិបញ្ជាទិញ (Orders)';
    if (pathname.startsWith('/funding')) return 'បញ្ចូលប្រាក់ (Funding)';
    if (pathname.startsWith('/settings')) return 'ការកំណត់ (Settings)';
    if (pathname.startsWith('/docs')) return 'ឯកសារ API (API Docs)';
    if (pathname.startsWith('/admin')) return 'ផ្ទាំងគ្រប់គ្រង Admin';
    return 'SakuraAPI Platform';
  }, [pageTitle, pathname]);

  const guestNavItems = [
    { label: 'Overview', href: '/', icon: LayoutDashboard, exact: true },
    { label: 'Categories', href: '/categories', icon: Gamepad2 },
    { label: 'API Docs', href: '/docs', icon: BookOpen },
  ];

  const resellerNavItems = [
    { label: 'Overview', href: '/dashboard', icon: LayoutDashboard, exact: true },
    { label: 'Top-up', href: '/categories', icon: Gamepad2 },
    { label: 'Orders', href: '/orders', icon: Receipt, badge: pendingCount },
    { label: 'Funding', href: '/funding', icon: Wallet },
    { label: 'Settings', href: '/settings', icon: Settings },
    { label: 'API Docs', href: '/docs', icon: BookOpen },
  ];

  const adminNavItems = [
    { label: 'Dashboard', href: '/admin', icon: ShieldCheck, exact: true },
    { label: 'Orders', href: '/admin/orders', icon: Receipt },
    { label: 'Transactions', href: '/admin/transactions', icon: History },
    { label: 'Games', href: '/admin/games', icon: Gamepad2 },
    { label: 'Products', href: '/admin/products', icon: Gem },
    { label: 'Resellers', href: '/admin/resellers', icon: Users },
    { label: 'Balance Adjust', href: '/admin/balance', icon: Coins },
    { label: 'API Logs', href: '/admin/logs', icon: Activity },
    { label: 'Reseller View', href: '/dashboard', icon: LayoutDashboard },
  ];

  const navItems = isAdmin ? adminNavItems : user ? resellerNavItems : guestNavItems;

  const isActive = (item: { href: string; exact?: boolean }) => {
    if (item.exact) return pathname === item.href;
    return pathname.startsWith(item.href);
  };

  // Determine active mobile bottom nav tab
  const currentMobileTab = React.useMemo(() => {
    if (activeMobileTab) return activeMobileTab;
    if (pathname === '/dashboard' && hashTab === '#analytics') return 'analytics';
    if (pathname === '/dashboard') return 'overview';
    if (pathname.startsWith('/categories')) return 'topup';
    if (pathname.startsWith('/orders')) return 'orders';
    if (pathname.startsWith('/funding')) return 'funding';
    return 'overview';
  }, [activeMobileTab, pathname, hashTab]);

  const handleBottomNavClick = (
    tab: 'overview' | 'topup' | 'orders' | 'funding' | 'analytics',
    href: string,
  ) => {
    if (onMobileTabChange && (tab === 'overview' || tab === 'analytics') && pathname === '/dashboard') {
      onMobileTabChange(tab);
      return;
    }
    router.push(href);
  };

  const apiOrigin = apiUrlBase.replace(/\/api\/v1\/?$/, '');
  const avatarSrc = React.useMemo(() => {
    if (!user || user.avatarRemoved) return null;
    if (user.avatarUrl) {
      if (
        user.avatarUrl.startsWith('http://') ||
        user.avatarUrl.startsWith('https://') ||
        user.avatarUrl.startsWith('blob:') ||
        user.avatarUrl.startsWith('data:')
      ) {
        return user.avatarUrl;
      }
      if (user.avatarUrl.startsWith('/api/v1/')) {
        return `${apiOrigin}${user.avatarUrl}`;
      }
      return `${apiUrlBase}${user.avatarUrl.startsWith('/') ? '' : '/'}${user.avatarUrl}`;
    }
    if (user.telegram) {
      return `${apiUrlBase}/avatar/${user.telegram.replace(/^@/, '')}`;
    }
    return null;
  }, [user, apiOrigin, apiUrlBase]);

  const userDisplayHandle = React.useMemo(() => {
    if (!user) return '';
    if (user.username) {
      return user.username.startsWith('@') ? user.username : `@${user.username}`;
    }
    if (user.telegram) {
      return user.telegram.startsWith('@') ? user.telegram : `@${user.telegram}`;
    }
    if (user.email) {
      return `@${user.email.split('@')[0]}`;
    }
    return '';
  }, [user]);

  const headerElement = (
    <header
      style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 990 }}
      className="sakura-header fixed top-0 inset-x-0 z-[990] bg-white/92 backdrop-blur-xl border-b border-[#EDE9FE] shadow-[0_4px_24px_-6px_rgba(124,58,237,0.06)] transition-all"
    >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-[68px] gap-2">
            {/* Left: Logo, Page Title & Desktop Navigation */}
            <div className="flex items-center gap-2.5 sm:gap-3 lg:gap-5 min-w-0 shrink-0">
              <Link
                href={user ? '/dashboard' : '/'}
                className="flex items-center gap-2 group shrink-0 focus:outline-none"
              >
                <img
                  src="/logo.png"
                  alt="SakuraAPI"
                  className="h-7 sm:h-9 w-auto object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                />
                {isAdmin && (
                  <span className="text-[9px] sm:text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-[#EDE9FE] text-[#7C3AED] border border-[#C4B5FD] shrink-0">
                    ADMIN
                  </span>
                )}
              </Link>

              {/* Dynamic Page Title Pill */}
              <div className="hidden sm:flex xl:flex items-center gap-2 pl-3 border-l border-[#EDE9FE] sakura-divider min-w-0">
                <span className="text-xs sm:text-sm font-extrabold text-[#1E1B4B] sakura-text-main truncate max-w-[180px] xl:max-w-[220px]">
                  {resolvedPageTitle}
                </span>
              </div>

              {/* Desktop Navigation Bar */}
              <nav className="hidden lg:flex items-center gap-1 bg-[#F8F7FF] sakura-subcard p-1 rounded-2xl border border-[#EDE9FE]">
                {navItems.map((item: any) => {
                  const Icon = item.icon;
                  const active = isActive(item);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 ${
                        active
                          ? 'bg-white sakura-card text-[#7C3AED] shadow-[0_2px_10px_rgba(124,58,237,0.1)] border border-[#EDE9FE]'
                          : 'text-[#85839A] sakura-text-muted hover:text-[#1E1B4B] hover:bg-white/60'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#7C3AED]' : 'text-[#85839A]'}`} />
                      <span>{item.label}</span>
                      {item.badge > 0 && (
                        <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[#F59E0B] text-white leading-tight">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>
            </div>

            {/* Right: Balance, Theme Toggle, Notification Bell, User Profile Dropdown & Hamburger */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {!loading && (
                <>
                  {user ? (
                    <div className="flex items-center gap-1 sm:gap-2">
                      {/* Compact Balance Card */}
                      {reseller && (() => {
                        const balNum = parseFloat(reseller.balance || '0');
                        const isLow = balNum < 1.0;
                        return (
                          <Link
                            href="/funding"
                            title="បញ្ចូលប្រាក់ KHQR (Top-up Balance)"
                            className={`sakura-subcard group flex items-center gap-1.5 pl-1.5 pr-2.5 sm:pr-3 py-1 sm:py-1.5 rounded-full sm:rounded-2xl transition-all whitespace-nowrap border ${
                              isLow
                                ? 'bg-rose-50/80 border-rose-300 text-rose-600 animate-pulse shadow-[0_0_12px_rgba(244,63,94,0.25)]'
                                : 'bg-[#F8F7FF] hover:bg-[#F3F0FF] border-[#EDE9FE] hover:border-[#DDD6FE] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_8px_rgba(124,58,237,0.04)]'
                            }`}
                          >
                            <div className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full sm:rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs ${
                              isLow
                                ? 'bg-gradient-to-br from-rose-500 to-red-600 shadow-rose-500/20'
                                : 'bg-gradient-to-br from-[#7C3AED] to-[#A78BFA] shadow-[#7C3AED]/20'
                            }`}>
                              <Wallet className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                            </div>
                            <div className="flex items-baseline gap-1">
                              <span className={`font-num text-xs sm:text-sm font-black tracking-tight ${
                                isLow ? 'text-rose-600' : 'text-[#10B981]'
                              }`}>
                                ${balNum.toFixed(2)}
                              </span>
                              <span className={`hidden md:inline text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                                isLow
                                  ? 'text-rose-600 bg-rose-100'
                                  : 'text-[#10B981] bg-emerald-50 border border-emerald-200/60'
                              }`}>
                                {reseller.currency || 'USD'}
                              </span>
                            </div>
                          </Link>
                        );
                      })()}

                      {/* Light / Dark Mode Toggle Button: hidden on small mobile to avoid crowding; accessible in drawer and profile dropdown */}
                      <button
                        type="button"
                        onClick={toggleTheme}
                        title={theme === 'light' ? 'ប្តូរទៅ Dark Mode' : 'ប្តូរទៅ Light Mode'}
                        aria-label="Toggle Light/Dark Mode"
                        className="sakura-subcard hidden sm:flex w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-[#F8F7FF] hover:bg-[#EDE9FE]/70 border border-[#EDE9FE] items-center justify-center text-[#1E1B4B] sakura-text-main transition-all active:scale-95"
                      >
                        {theme === 'light' ? (
                          <Moon className="w-4 h-4 text-[#7C3AED]" />
                        ) : (
                          <Sun className="w-4 h-4 text-[#F59E0B]" />
                        )}
                      </button>

                      {/* Notification Bell Dropdown */}
                      <div className="relative" ref={notifRef}>
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen((prev) => !prev);
                            setProfileMenuOpen(false);
                          }}
                          title="ការជូនដំណឹង (Notifications)"
                          aria-label="Notifications"
                          className={`sakura-subcard relative w-8 h-8 sm:w-10 sm:h-10 rounded-full sm:rounded-2xl border flex items-center justify-center transition-all active:scale-95 ${
                            notifOpen
                              ? 'bg-[#7C3AED] text-white border-[#7C3AED] shadow-[0_4px_12px_rgba(124,58,237,0.3)]'
                              : 'bg-[#F8F7FF] hover:bg-[#EDE9FE]/70 text-[#1E1B4B] sakura-text-main border-[#EDE9FE]'
                          }`}
                        >
                          <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#7C3AED]" />
                          {(unreadCount > 0 || pendingCount > 0) && (
                            <span className="font-num absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-black flex items-center justify-center ring-2 ring-white shadow-xs">
                              {unreadCount > 0 ? (unreadCount > 9 ? '9+' : unreadCount) : pendingCount}
                            </span>
                          )}
                        </button>

                        {notifOpen && (
                          <div className="sakura-card absolute right-0 mt-2.5 w-80 sm:w-96 rounded-[22px] bg-white border border-[#EDE9FE] shadow-[0_20px_50px_-12px_rgba(30,27,75,0.18)] overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                            <div className="px-4 py-3.5 border-b border-[#EDE9FE] sakura-divider flex items-center justify-between bg-[#F8F7FF]/70 sakura-subcard">
                              <div className="flex items-center gap-2">
                                <Bell className="w-4 h-4 text-[#7C3AED]" />
                                <span className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main">
                                  ការជូនដំណឹង (Notifications)
                                </span>
                                {unreadCount > 0 && (
                                  <span className="font-num text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F5F3FF] text-[#7C3AED] border border-[#DDD6FE]">
                                    {unreadCount} ថ្មី
                                  </span>
                                )}
                              </div>
                              {notifications.length > 0 && (
                                <button
                                  type="button"
                                  onClick={markAllAsRead}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7C3AED] hover:text-[#6D28D9] transition"
                                >
                                  <CheckCheck className="w-3.5 h-3.5" />
                                  <span>អានទាំងអស់</span>
                                </button>
                              )}
                            </div>

                            <div className="max-h-80 overflow-y-auto divide-y divide-[#EDE9FE] sakura-divider">
                              {notifications.length > 0 ? (
                                notifications.slice(0, 6).map((n) => {
                                  const isUnread = !readIds.includes(`${n.id}_${n.status}`);
                                  return (
                                    <Link
                                      key={`${n.id}_${n.status}`}
                                      href="/orders"
                                      onClick={() => {
                                        markOneAsRead(n);
                                        setNotifOpen(false);
                                      }}
                                      className={`flex items-start gap-3 p-3.5 hover:bg-[#F8F7FF] transition-colors ${
                                        isUnread ? 'bg-[#F5F3FF]/50' : ''
                                      }`}
                                    >
                                      <div
                                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                                          n.status === 'SUCCESS'
                                            ? 'bg-emerald-50 text-[#10B981] border border-emerald-200/70'
                                            : n.status === 'PENDING' || n.status === 'PROCESSING'
                                            ? 'bg-amber-50 text-[#F59E0B] border border-amber-200/70'
                                            : 'bg-red-50 text-[#EF4444] border border-red-200/70'
                                        }`}
                                      >
                                        {n.status === 'SUCCESS' ? (
                                          <CheckCircle2 className="w-4 h-4" />
                                        ) : n.status === 'PENDING' || n.status === 'PROCESSING' ? (
                                          <Clock className="w-4 h-4 animate-pulse" />
                                        ) : (
                                          <XCircle className="w-4 h-4" />
                                        )}
                                      </div>

                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main truncate">
                                            {n.game} • {n.product}
                                          </span>
                                          <span className="font-num text-xs font-extrabold text-[#7C3AED] shrink-0">
                                            ${parseFloat(n.amount || '0').toFixed(2)}
                                          </span>
                                        </div>
                                        <div className="mt-1 flex items-center justify-between text-[11px] text-[#85839A] sakura-text-muted">
                                          <span className="font-num truncate">{n.orderNumber}</span>
                                          <span className="font-num shrink-0">
                                            {new Date(n.createdAt).toLocaleTimeString([], {
                                              hour: '2-digit',
                                              minute: '2-digit',
                                            })}
                                          </span>
                                        </div>
                                      </div>

                                      {isUnread && (
                                        <span className="w-2 h-2 rounded-full bg-[#7C3AED] shrink-0 mt-2" />
                                      )}
                                    </Link>
                                  );
                                })
                              ) : (
                                <div className="py-10 px-4 text-center space-y-1.5">
                                  <Bell className="w-6 h-6 text-[#A78BFA] mx-auto" />
                                  <p className="text-xs font-bold text-[#1E1B4B] sakura-text-main">
                                    មិនមានការជូនដំណឹងថ្មីទេ
                                  </p>
                                  <p className="text-[11px] text-[#85839A] sakura-text-muted">
                                    រាល់ស្ថានភាពបញ្ជាទិញនឹងបង្ហាញនៅទីនេះ
                                  </p>
                                </div>
                              )}
                            </div>

                            <div className="p-2.5 border-t border-[#EDE9FE] sakura-divider bg-[#F8F7FF]/50 sakura-subcard text-center">
                              <Link
                                href="/orders"
                                onClick={() => setNotifOpen(false)}
                                className="inline-flex items-center justify-center gap-1 text-xs font-bold text-[#7C3AED] hover:text-[#6D28D9]"
                              >
                                <span>មើលប្រវត្តិបញ្ជាទិញទាំងអស់</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </Link>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Interactive User Avatar / Profile Menu */}
                      <div className="relative" ref={profileRef}>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen((prev) => !prev);
                            setNotifOpen(false);
                          }}
                          className="sakura-card flex items-center gap-1.5 p-0.5 sm:pl-1.5 sm:pr-2.5 sm:py-1.5 rounded-full sm:rounded-2xl bg-white border border-[#EDE9FE] hover:border-[#DDD6FE] shadow-xs text-xs transition-all active:scale-95"
                          aria-label="User Profile Menu"
                        >
                          <div className="w-7 h-7 sm:w-7 sm:h-7 rounded-full sm:rounded-xl bg-gradient-to-tr from-[#7C3AED] to-[#C084FC] p-[1.5px] shrink-0 overflow-hidden shadow-xs">
                            <div className="w-full h-full bg-[#F8F7FF] rounded-full sm:rounded-[10px] flex items-center justify-center text-[10px] font-bold text-[#7C3AED] overflow-hidden">
                              {avatarSrc ? (
                                <img
                                  key={avatarSrc}
                                  src={avatarSrc}
                                  alt=""
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    (e.target as HTMLElement).style.display = 'none';
                                  }}
                                />
                              ) : (
                                (user.displayName || user.name || 'S').slice(0, 1).toUpperCase()
                              )}
                            </div>
                          </div>
                          <span className="hidden md:inline text-[#1E1B4B] sakura-text-main font-bold max-w-[110px] truncate">
                            {user.displayName || user.name}
                          </span>
                          <ChevronDown className="w-3.5 h-3.5 text-[#85839A] hidden sm:inline" />
                        </button>

                        {profileMenuOpen && (
                          <div className="sakura-card absolute right-0 mt-2.5 w-64 max-w-[calc(100vw-24px)] rounded-[22px] bg-white border border-[#EDE9FE] shadow-[0_20px_50px_-12px_rgba(30,27,75,0.18)] overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                            <div className="p-4 border-b border-[#EDE9FE] sakura-divider bg-[#F8F7FF]/70 sakura-subcard">
                              <div className="flex items-center gap-2.5">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#7C3AED] to-[#C084FC] p-[2px] shrink-0">
                                  <div className="w-full h-full bg-white rounded-[10px] flex items-center justify-center text-sm font-extrabold text-[#7C3AED] overflow-hidden">
                                    {avatarSrc ? (
                                      <img
                                        key={avatarSrc}
                                        src={avatarSrc}
                                        alt=""
                                        className="w-full h-full object-cover"
                                        onError={(e) => {
                                          (e.target as HTMLElement).style.display = 'none';
                                        }}
                                      />
                                    ) : (
                                      (user.displayName || user.name || 'S').slice(0, 1).toUpperCase()
                                    )}
                                  </div>
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main truncate">
                                    {user.displayName || user.name}
                                  </p>
                                  <p className="font-num text-[11px] text-[#85839A] sakura-text-muted truncate">
                                    {userDisplayHandle || user.email}
                                  </p>
                                </div>
                              </div>

                              {reseller && (
                                <div className="mt-3 pt-2.5 border-t border-[#EDE9FE] sakura-divider flex items-center justify-between text-xs">
                                  <span className="text-[#85839A] sakura-text-muted font-medium inline-flex items-center gap-1">
                                    <Store className="w-3.5 h-3.5 text-[#7C3AED]" />
                                    <span className="truncate max-w-[110px]">
                                      {reseller.companyName || 'Reseller Store'}
                                    </span>
                                  </span>
                                  <span className="font-num font-extrabold text-[#7C3AED]">
                                    ${parseFloat(reseller.balance).toFixed(2)}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="p-2 space-y-1">
                              <Link
                                href="/dashboard"
                                onClick={() => setProfileMenuOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#1E1B4B] sakura-text-main hover:bg-[#F5F3FF] hover:text-[#7C3AED] transition"
                              >
                                <LayoutDashboard className="w-4 h-4 text-[#7C3AED]" />
                                <span>ផ្ទាំងគ្រប់គ្រង (Dashboard)</span>
                              </Link>
                              <Link
                                href="/categories"
                                onClick={() => setProfileMenuOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#1E1B4B] sakura-text-main hover:bg-[#F5F3FF] hover:text-[#7C3AED] transition"
                              >
                                <Gamepad2 className="w-4 h-4 text-[#A78BFA]" />
                                <span>បញ្ចូលហ្គេម (Top-up Catalog)</span>
                              </Link>
                              <Link
                                href="/funding"
                                onClick={() => setProfileMenuOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#1E1B4B] sakura-text-main hover:bg-[#F5F3FF] hover:text-[#7C3AED] transition"
                              >
                                <Wallet className="w-4 h-4 text-[#10B981]" />
                                <span>បញ្ចូលប្រាក់ KHQR (Funding)</span>
                              </Link>
                              <Link
                                href="/settings"
                                onClick={() => setProfileMenuOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#1E1B4B] sakura-text-main hover:bg-[#F5F3FF] hover:text-[#7C3AED] transition"
                              >
                                <Settings className="w-4 h-4 text-[#7C3AED]" />
                                <span>ការកំណត់ & API (Settings)</span>
                              </Link>
                              <Link
                                href="/settings#api-config"
                                onClick={() => setProfileMenuOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#1E1B4B] sakura-text-main hover:bg-[#F5F3FF] hover:text-[#7C3AED] transition"
                              >
                                <Key className="w-4 h-4 text-[#3B82F6]" />
                                <span>គ្រប់គ្រង API Key & Webhook</span>
                              </Link>

                              <button
                                type="button"
                                onClick={() => {
                                  toggleTheme();
                                }}
                                className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-[#1E1B4B] sakura-text-main hover:bg-[#F5F3FF] hover:text-[#7C3AED] transition"
                              >
                                <div className="flex items-center gap-2.5">
                                  {theme === 'light' ? (
                                    <Moon className="w-4 h-4 text-[#7C3AED]" />
                                  ) : (
                                    <Sun className="w-4 h-4 text-[#F59E0B]" />
                                  )}
                                  <span>{theme === 'light' ? 'ប្តូរទៅ Dark Mode' : 'ប្តូរទៅ Light Mode'}</span>
                                </div>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EDE9FE] text-[#7C3AED]">
                                  {theme === 'light' ? 'Dark' : 'Light'}
                                </span>
                              </button>
                            </div>

                            <div className="p-2 border-t border-[#EDE9FE] sakura-divider">
                              <button
                                type="button"
                                onClick={() => {
                                  setProfileMenuOpen(false);
                                  logout();
                                }}
                                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#EF4444] hover:bg-red-50 transition"
                              >
                                <LogOut className="w-4 h-4" />
                                <span>ចាកចេញពីគណនី (Sign Out)</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Link
                        href="/login"
                        className="px-3.5 py-2 rounded-2xl bg-[#F8F7FF] hover:bg-[#EDE9FE]/70 border border-[#EDE9FE] text-[#1E1B4B] text-xs font-semibold whitespace-nowrap transition-all"
                      >
                        Sign In
                      </Link>
                      <Link
                        href="/register"
                        className="hidden sm:inline-flex px-4 py-2 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] hover:from-[#6D28D9] hover:to-[#8B5CF6] text-white text-xs font-semibold whitespace-nowrap transition-all shadow-[0_4px_14px_rgba(124,58,237,0.3)]"
                      >
                        Register
                      </Link>
                    </div>
                  )}
                </>
              )}

              {/* Mobile Hamburger Menu Button */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className={`lg:hidden w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl flex items-center justify-center border transition-all duration-200 active:scale-95 shrink-0 ${
                  mobileMenuOpen
                    ? 'bg-[#7C3AED] text-white border-[#7C3AED] shadow-[0_4px_12px_rgba(124,58,237,0.3)]'
                    : 'sakura-subcard bg-[#F8F7FF] hover:bg-[#EDE9FE]/60 text-[#1E1B4B] sakura-text-main border-[#EDE9FE] shadow-xs'
                }`}
                aria-label="Toggle Menu"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Mobile Menu Drawer */}
          {mobileMenuOpen && (
            <div className="lg:hidden py-4 border-t border-[#EDE9FE] sakura-divider space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
              {!user ? (
                <div className="grid grid-cols-2 gap-2.5 pb-3 border-b border-[#EDE9FE]">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-2.5 px-3 rounded-2xl bg-[#F8F7FF] border border-[#EDE9FE] text-center text-xs font-semibold text-[#1E1B4B] hover:bg-[#EDE9FE]/60 transition"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-2.5 px-3 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] text-center text-xs font-semibold text-white transition shadow-[0_4px_14px_rgba(124,58,237,0.28)]"
                  >
                    Register
                  </Link>
                </div>
              ) : (
                <div className="sakura-subcard flex items-center justify-between p-3 rounded-2xl bg-[#F8F7FF] border border-[#EDE9FE]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#7C3AED] to-[#C084FC] p-[1.5px] shrink-0 overflow-hidden">
                      <div className="w-full h-full bg-white rounded-[10px] flex items-center justify-center text-xs font-bold text-[#7C3AED] overflow-hidden">
                        {avatarSrc ? (
                          <img
                            src={avatarSrc}
                            alt=""
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        ) : user.name ? (
                          user.name.slice(0, 1).toUpperCase()
                        ) : (
                          'S'
                        )}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[#1E1B4B] sakura-text-main text-xs font-bold truncate">
                          {user.displayName || user.name}
                        </span>
                        <span
                          className={`text-[9px] uppercase font-bold px-2 py-0.5 rounded-full ${
                            user.role === 'ADMIN'
                              ? 'bg-[#EDE9FE] text-[#7C3AED] border border-[#C4B5FD]'
                              : 'bg-white text-[#7C3AED] border border-[#EDE9FE]'
                          }`}
                        >
                          {user.role}
                        </span>
                      </div>
                      <p className="font-num text-[11px] text-[#85839A] sakura-text-muted truncate">
                        {userDisplayHandle || user.email || 'Reseller Account'}
                      </p>
                    </div>
                  </div>
                  {reseller && (
                    <Link
                      href="/funding"
                      onClick={() => setMobileMenuOpen(false)}
                      className="sakura-card flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#EDE9FE] text-xs font-extrabold text-[#7C3AED] shadow-sm shrink-0"
                    >
                      <Wallet className="w-3.5 h-3.5 text-[#7C3AED]" />
                      <span className="font-num">${parseFloat(reseller.balance).toFixed(2)}</span>
                      <Plus className="w-3 h-3 text-[#A78BFA]" />
                    </Link>
                  )}
                </div>
              )}

              {/* Mobile Drawer Theme Switcher */}
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-[#F8F7FF] sakura-subcard border border-[#EDE9FE]">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-xl flex items-center justify-center bg-white border border-[#EDE9FE]">
                    {theme === 'light' ? (
                      <Moon className="w-3.5 h-3.5 text-[#7C3AED]" />
                    ) : (
                      <Sun className="w-3.5 h-3.5 text-[#F59E0B]" />
                    )}
                  </div>
                  <span className="text-xs font-bold text-[#1E1B4B] sakura-text-main">
                    {theme === 'light' ? 'ប្តូរទៅ Dark Mode' : 'ប្តូរទៅ Light Mode'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="px-3 py-1 rounded-xl text-xs font-bold bg-[#EDE9FE] text-[#7C3AED] hover:bg-[#DDD6FE] transition"
                >
                  {theme === 'light' ? 'បើក Dark' : 'បើក Light'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {navItems.map((item: any) => {
                  const Icon = item.icon;
                  const active = isActive(item);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition-all ${
                        active
                          ? 'bg-[#F5F3FF] text-[#7C3AED] border border-[#DDD6FE] shadow-[0_2px_10px_rgba(124,58,237,0.08)]'
                          : 'text-[#1E1B4B] sakura-text-main hover:bg-[#F8F7FF] border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-7 h-7 rounded-xl flex items-center justify-center ${
                            active
                              ? 'bg-[#7C3AED] text-white shadow-sm shadow-[#7C3AED]/25'
                              : 'sakura-subcard bg-[#F8F7FF] text-[#85839A] border border-[#EDE9FE]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <span>{item.label}</span>
                        {item.badge > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B] text-white">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <ChevronRight className={`w-3.5 h-3.5 ${active ? 'text-[#7C3AED]' : 'text-[#85839A]/50'}`} />
                    </Link>
                  );
                })}
              </div>

              {user && (
                <div className="pt-2 border-t border-[#EDE9FE] sakura-divider">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-red-50 hover:bg-red-100/80 border border-red-200/80 text-[#EF4444] text-xs font-semibold transition active:scale-[0.99]"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out (ចាកចេញ)</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>
  );

  const bottomNavElement =
    user && !isAdmin ? (
      <nav
        aria-label="Bottom Navigation"
        style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 999 }}
        className="sakura-bottom-nav fixed bottom-0 inset-x-0 z-[999] bg-white/96 backdrop-blur-xl border-t border-[#EDE9FE] shadow-[0_-8px_30px_-6px_rgba(124,58,237,0.12)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 items-center h-[68px] max-w-lg mx-auto px-2">
          {/* 1. Overview */}
          <button
            type="button"
            onClick={() => handleBottomNavClick('overview', '/dashboard')}
            className={`relative flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl transition-all ${
              currentMobileTab === 'overview'
                ? 'text-[#7C3AED]'
                : 'text-[#85839A] hover:text-[#1E1B4B]'
            }`}
          >
            {currentMobileTab === 'overview' && (
              <span className="absolute top-0.5 w-7 h-1 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#C084FC]" />
            )}
            <div
              className={`w-10 h-8 rounded-full flex items-center justify-center transition-all ${
                currentMobileTab === 'overview' ? 'bg-[#F5F3FF]' : ''
              }`}
            >
              <LayoutDashboard className="w-[18px] h-[18px]" />
            </div>
            <span className="text-[11px] font-extrabold leading-none">Overview</span>
          </button>

          {/* 2. Top-up */}
          <button
            type="button"
            onClick={() => handleBottomNavClick('topup', '/categories')}
            className={`relative flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl transition-all ${
              currentMobileTab === 'topup'
                ? 'text-[#7C3AED]'
                : 'text-[#85839A] hover:text-[#1E1B4B]'
            }`}
          >
            {currentMobileTab === 'topup' && (
              <span className="absolute top-0.5 w-7 h-1 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#C084FC]" />
            )}
            <div
              className={`w-10 h-8 rounded-full flex items-center justify-center transition-all ${
                currentMobileTab === 'topup' ? 'bg-[#F5F3FF]' : ''
              }`}
            >
              <Gamepad2 className="w-[18px] h-[18px]" />
            </div>
            <span className="text-[11px] font-extrabold leading-none">Top-up</span>
          </button>

          {/* 3. Orders (with Pending Badge) */}
          <button
            type="button"
            onClick={() => handleBottomNavClick('orders', '/orders')}
            className={`relative flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl transition-all ${
              currentMobileTab === 'orders'
                ? 'text-[#7C3AED]'
                : 'text-[#85839A] hover:text-[#1E1B4B]'
            }`}
          >
            {currentMobileTab === 'orders' && (
              <span className="absolute top-0.5 w-7 h-1 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#C084FC]" />
            )}
            <div
              className={`relative w-10 h-8 rounded-full flex items-center justify-center transition-all ${
                currentMobileTab === 'orders' ? 'bg-[#F5F3FF]' : ''
              }`}
            >
              <Receipt className="w-[18px] h-[18px]" />
              {pendingCount > 0 && (
                <span className="font-num absolute -top-0.5 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#F59E0B] text-white text-[9px] font-extrabold flex items-center justify-center ring-2 ring-white">
                  {pendingCount > 99 ? '99+' : pendingCount}
                </span>
              )}
            </div>
            <span className="text-[11px] font-extrabold leading-none">Orders</span>
          </button>

          {/* 4. Funding */}
          <button
            type="button"
            onClick={() => handleBottomNavClick('funding', '/funding')}
            className={`relative flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl transition-all ${
              currentMobileTab === 'funding'
                ? 'text-[#7C3AED]'
                : 'text-[#85839A] hover:text-[#1E1B4B]'
            }`}
          >
            {currentMobileTab === 'funding' && (
              <span className="absolute top-0.5 w-7 h-1 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#C084FC]" />
            )}
            <div
              className={`w-10 h-8 rounded-full flex items-center justify-center transition-all ${
                currentMobileTab === 'funding' ? 'bg-[#F5F3FF]' : ''
              }`}
            >
              <Wallet className="w-[18px] h-[18px]" />
            </div>
            <span className="text-[11px] font-extrabold leading-none">Funding</span>
          </button>

          {/* 5. Analytics */}
          <button
            type="button"
            onClick={() => handleBottomNavClick('analytics', '/dashboard#analytics')}
            className={`relative flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl transition-all ${
              currentMobileTab === 'analytics'
                ? 'text-[#7C3AED]'
                : 'text-[#85839A] hover:text-[#1E1B4B]'
            }`}
          >
            {currentMobileTab === 'analytics' && (
              <span className="absolute top-0.5 w-7 h-1 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#C084FC]" />
            )}
            <div
              className={`w-10 h-8 rounded-full flex items-center justify-center transition-all ${
                currentMobileTab === 'analytics' ? 'bg-[#F5F3FF]' : ''
              }`}
            >
              <BarChart3 className="w-[18px] h-[18px]" />
            </div>
            <span className="text-[11px] font-extrabold leading-none">Analytics</span>
          </button>
        </div>
      </nav>
    ) : null;

  const adminSidebarElement = isAdminSidebarRoute ? (
    <>
      {/* Desktop Left Vertical Sidebar (matching theziessstore.store/admin style) */}
      <aside
        aria-label="Admin Sidebar Navigation"
        className="sakura-admin-sidebar hidden lg:flex fixed inset-y-0 left-0 z-[990] w-[260px] flex-col justify-between p-4 bg-[#FAF8FF]/92 backdrop-blur-2xl border-r border-[#EDE9FE] shadow-[4px_0_32px_rgba(124,58,237,0.06)]"
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Top Brand Card */}
          <Link
            href="/admin"
            className="sakura-admin-sidebar-card flex items-center gap-3 p-3 rounded-2xl bg-white border border-[#EDE9FE] shadow-[0_4px_16px_rgba(124,58,237,0.06)] hover:border-[#C4B5FD] transition group shrink-0"
          >
            <img
              src="/logo.png"
              alt="SakuraAPI"
              className="h-8 w-auto object-contain shrink-0 transition-transform duration-200 group-hover:scale-105"
            />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[#1E1B4B] sakura-text-main leading-tight truncate">
                Sakura<span className="text-[#7C3AED]">API</span>
              </div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#85839A]">
                ADMIN PANEL
              </div>
            </div>
          </Link>

          {/* Vertical Navigation Links */}
          <nav className="flex-1 overflow-y-auto py-4 space-y-1.5 pr-0.5">
            {adminNavItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl text-[13px] transition-all duration-200 ${
                    active
                      ? 'sakura-admin-sidebar-card bg-white text-[#1E1B4B] sakura-text-main font-bold shadow-[0_4px_16px_rgba(124,58,237,0.10)] border border-[#EDE9FE]'
                      : 'text-[#64748B] sakura-text-muted hover:text-[#1E1B4B] hover:bg-white/70 font-medium border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#7C3AED]' : 'text-[#94A3B8]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {active && (
                    <span className="w-2 h-2 rounded-full bg-[#7C3AED] shadow-[0_0_8px_rgba(124,58,237,0.5)] shrink-0" />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Signed-in User Card */}
        <div className="sakura-admin-sidebar-card p-3.5 rounded-2xl bg-white border border-[#EDE9FE] shadow-[0_4px_16px_rgba(124,58,237,0.06)] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#85839A]">
              SIGNED IN AS
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle Theme"
              className="w-7 h-7 rounded-lg bg-[#F8F7FF] border border-[#EDE9FE] flex items-center justify-center text-[#85839A] hover:text-[#7C3AED] transition cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          <div className="text-xs font-bold text-[#1E1B4B] sakura-text-main truncate">
            {user?.email || userDisplayHandle || 'Admin'}
          </div>
          <div className="pt-2 border-t border-[#EDE9FE] sakura-divider">
            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center justify-between text-xs font-bold text-rose-600 hover:text-rose-700 transition cursor-pointer"
            >
              <span>ចាកចេញ</span>
              <span>→</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header (< lg) */}
      <header className="sakura-header lg:hidden fixed top-0 inset-x-0 z-[990] bg-white/92 backdrop-blur-xl border-b border-[#EDE9FE] shadow-[0_4px_24px_-6px_rgba(124,58,237,0.06)]">
        <div className="px-3 flex items-center justify-between h-14 gap-2">
          <Link href="/admin" className="flex items-center gap-2 min-w-0">
            <img src="/logo.png" alt="SakuraAPI" className="h-7 w-auto object-contain shrink-0" />
            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-[#EDE9FE] text-[#7C3AED] border border-[#C4B5FD] shrink-0">
              ADMIN
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle Theme"
              className="w-9 h-9 rounded-xl bg-[#F8F7FF] border border-[#EDE9FE] flex items-center justify-center text-[#85839A]"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Admin Menu"
              className="w-9 h-9 rounded-xl bg-[#F8F7FF] border border-[#EDE9FE] flex items-center justify-center text-[#1E1B4B]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="px-3 pb-4 pt-2 border-t border-[#EDE9FE] bg-white/98 space-y-2 max-h-[80vh] overflow-y-auto">
            {adminNavItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs transition ${
                    active
                      ? 'bg-[#F5F3FF] text-[#7C3AED] font-bold border border-[#EDE9FE]'
                      : 'text-[#64748B] font-medium hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </span>
                  {active && <span className="w-2 h-2 rounded-full bg-[#7C3AED]" />}
                </Link>
              );
            })}
            <div className="pt-2 border-t border-[#EDE9FE] flex items-center justify-between px-2">
              <span className="text-[11px] font-semibold text-[#64748B] truncate">
                {user?.email || 'Admin'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                }}
                className="text-xs font-bold text-rose-600"
              >
                ចាកចេញ →
              </button>
            </div>
          </div>
        )}
      </header>
    </>
  ) : null;

  return (
    <>
      {/* Spacer for fixed top header (hidden on desktop when Admin Sidebar is active) */}
      <div
        className={`h-14 sm:h-[68px] w-full shrink-0 ${isAdminSidebarRoute ? 'lg:hidden' : ''}`}
        aria-hidden="true"
      />
      {mounted && typeof document !== 'undefined' ? (
        <>
          {createPortal(isAdminSidebarRoute ? adminSidebarElement : headerElement, document.body)}
          {bottomNavElement && createPortal(bottomNavElement, document.body)}
        </>
      ) : (
        <>
          {isAdminSidebarRoute ? adminSidebarElement : headerElement}
          {bottomNavElement}
        </>
      )}
    </>
  );
}
