'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import EditProfileModal from '@/components/EditProfileModal';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ShoppingBag,
  DollarSign,
  CheckCircle2,
  Clock,
  Sun,
  Moon,
  KeyRound,
  Webhook,
  Eye,
  EyeOff,
  Copy,
  Check,
  RefreshCw,
  Send,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
  BookOpen,
  Lock,
  X,
  Camera,
  Pencil,
  Bell,
  MessageSquare,
  ExternalLink,
  Trash2,
  Timer,
  CheckCircle,
  XCircle,
  AlertCircle,
  Radio,
} from 'lucide-react';

interface TelegramStatus {
  connected: boolean;
  telegramUsername: string | null;
  telegramId: string | null;
  telegramChatId: string | null;
  linkedAt: string | null;
  botUsername: string;
  botUrl: string;
}

interface NotificationPreferences {
  orders: boolean;
  balance: boolean;
  api: boolean;
  commission: boolean;
  system: boolean;
}

interface NotificationHistoryItem {
  id: string;
  category: 'ORDERS' | 'BALANCE' | 'API' | 'COMMISSION' | 'SYSTEM';
  title: string;
  message: string;
  status: 'PENDING' | 'SENT' | 'FAILED';
  attempts: number;
  lastError: string | null;
  sentAt: string | null;
  createdAt: string;
}

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  environment: 'LIVE' | 'TEST';
  status: 'ACTIVE' | 'REVOKED';
  rateLimitPerMinute: number;
  lastUsedAt: string | null;
  createdAt: string;
}

interface DashboardMetrics {
  balance: string;
  currency: string;
  totalSpent: string;
  todaySpent: string;
  totalOrders: number;
  todayOrders: number;
  successfulOrders: number;
  pendingOrders: number;
  failedOrders: number;
}

export default function SettingsPage() {
  const { user, reseller, token, loading, refreshProfile, updateLocalProfile } = useAuth();
  const router = useRouter();

  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [storedFullKey, setStoredFullKey] = useState<string>('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [copiedToast, setCopiedToast] = useState<string | null>(null);

  // Edit Profile Modal & Quick Avatar File Picker state
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [quickSelectedFile, setQuickSelectedFile] = useState<File | null>(null);
  const avatarQuickInputRef = useRef<HTMLInputElement | null>(null);

  // Rotate / Generate Key Confirmation Modal
  const [confirmRotateOpen, setConfirmRotateOpen] = useState(false);
  const [generatingKey, setGeneratingKey] = useState(false);

  // Theme state synced with Navigation & localStorage
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  // Webhook state
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [showWebhookSecret, setShowWebhookSecret] = useState(false);
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [regeneratingSecret, setRegeneratingSecret] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Telegram Alerts State
  const [telegramStatus, setTelegramStatus] = useState<TelegramStatus | null>(null);
  const [loadingTelegram, setLoadingTelegram] = useState(false);
  const [connectCode, setConnectCode] = useState<string | null>(null);
  const [codeExpiresAt, setCodeExpiresAt] = useState<number | null>(null);
  const [codeCountdown, setCodeCountdown] = useState<number>(0);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [disconnectingTelegram, setDisconnectingTelegram] = useState(false);
  const [confirmDisconnectOpen, setConfirmDisconnectOpen] = useState(false);

  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>({
    orders: true,
    balance: true,
    api: true,
    commission: true,
    system: true,
  });
  const [updatingPrefs, setUpdatingPrefs] = useState<string | null>(null);
  const [sendingTestNotif, setSendingTestNotif] = useState(false);

  const [notifHistory, setNotifHistory] = useState<NotificationHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://sakuraapi.lol/api/v1';

  // Verification Code Expiration Countdown
  useEffect(() => {
    if (!codeExpiresAt) {
      setCodeCountdown(0);
      return;
    }

    const updateTimer = () => {
      const remainingMs = codeExpiresAt - Date.now();
      if (remainingMs <= 0) {
        setCodeCountdown(0);
        setConnectCode(null);
        setCodeExpiresAt(null);
      } else {
        setCodeCountdown(Math.floor(remainingMs / 1000));
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [codeExpiresAt]);

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  // Sync theme with localStorage & custom event
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = localStorage.getItem('sakura_theme') as 'light' | 'dark' | null;
    setTheme(saved === 'dark' ? 'dark' : 'light');

    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent<'light' | 'dark'>).detail;
      if (detail === 'light' || detail === 'dark') {
        setTheme(detail);
      } else {
        const current = localStorage.getItem('sakura_theme') as 'light' | 'dark' | null;
        setTheme(current === 'dark' ? 'dark' : 'light');
      }
    };
    window.addEventListener('sakura-theme-change', handleSync);
    return () => window.removeEventListener('sakura-theme-change', handleSync);
  }, []);

  const switchTheme = (nextTheme: 'light' | 'dark') => {
    setTheme(nextTheme);
    if (typeof window !== 'undefined') {
      localStorage.setItem('sakura_theme', nextTheme);
      document.documentElement.setAttribute('data-theme', nextTheme);
      window.dispatchEvent(new CustomEvent('sakura-theme-change', { detail: nextTheme }));
    }
  };

  // Load saved full API key from localStorage for this user
  useEffect(() => {
    if (!user || typeof window === 'undefined') return;
    const savedKey = localStorage.getItem(`sakura_full_api_key_${user.id}`) || '';
    setStoredFullKey(savedKey);
  }, [user]);

  const fetchSettingsData = useCallback(async () => {
    const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);
    if (!authToken) return;

    try {
      const [dashRes, keysRes, webhookRes] = await Promise.all([
        fetch(`${apiUrl}/reseller/dashboard?days=7`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${apiUrl}/api-keys`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${apiUrl}/reseller/webhook`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ]);

      if (dashRes.ok) {
        const dashJson = await dashRes.json();
        const dashData = dashJson.data || dashJson;
        if (dashData?.metrics) {
          setMetrics(dashData.metrics);
        }
      }

      if (keysRes.ok) {
        const keysJson = await keysRes.json();
        const keysList: ApiKeyItem[] = Array.isArray(keysJson)
          ? keysJson
          : keysJson.data || [];
        setKeys(keysList);
      }

      if (webhookRes.ok) {
        const whJson = await webhookRes.json();
        const whData = whJson.data || whJson;
        setWebhookUrl(whData.webhook_url || '');
        setWebhookSecret(whData.webhook_secret || '');
      }

      // Also refresh Telegram status & preferences
      await fetchTelegramData();
    } catch {
      // Ignore background fetch error
    }
  }, [apiUrl, token]);

  const fetchTelegramData = useCallback(async () => {
    const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);
    if (!authToken) return;

    setLoadingTelegram(true);
    setLoadingHistory(true);
    try {
      const [statusRes, prefsRes, histRes] = await Promise.all([
        fetch(`${apiUrl}/telegram/status`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${apiUrl}/notifications/preferences`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${apiUrl}/notifications/history?limit=10`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ]);

      if (statusRes.ok) {
        const sData = await statusRes.json();
        setTelegramStatus(sData.data || sData);
      }
      if (prefsRes.ok) {
        const pData = await prefsRes.json();
        const prefs = pData.data || pData;
        setNotifPrefs({
          orders: prefs.orders ?? true,
          balance: prefs.balance ?? true,
          api: prefs.api ?? true,
          commission: prefs.commission ?? true,
          system: prefs.system ?? true,
        });
      }
      if (histRes.ok) {
        const hData = await histRes.json();
        const payload = hData.data || hData;
        setNotifHistory(Array.isArray(payload) ? payload : payload.data || []);
      }
    } catch (err: any) {
      console.error('Failed to load Telegram data:', err);
    } finally {
      setLoadingTelegram(false);
      setLoadingHistory(false);
    }
  }, [apiUrl, token]);

  const handleGenerateCode = async () => {
    setGeneratingCode(true);
    const authToken = token || localStorage.getItem('sakura_token');
    try {
      const res = await fetch(`${apiUrl}/telegram/connect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'បរាជ័យក្នុងការបង្កើតលេខកូដ');
      }
      const payload = data.data || data;
      setConnectCode(payload.code);
      const expMs = new Date(payload.expiresAt).getTime();
      setCodeExpiresAt(expMs);
      navigator.clipboard.writeText(payload.code);
      triggerToast('Copied Code!');
      showBanner('success', `លេខកូដផ្ទៀងផ្ទាត់ត្រូវបានបង្កើត: ${payload.code} (សុពលភាព 5 នាទី)`);
    } catch (err: any) {
      showBanner('error', err.message || 'មានបញ្ហាក្នុងការបង្កើតលេខកូដ Telegram');
    } finally {
      setGeneratingCode(false);
    }
  };

  const handleDisconnectTelegram = async () => {
    setDisconnectingTelegram(true);
    const authToken = token || localStorage.getItem('sakura_token');
    try {
      const res = await fetch(`${apiUrl}/telegram/disconnect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'បរាជ័យក្នុងការផ្ដាច់តេឡេក្រាម');
      }
      setConfirmDisconnectOpen(false);
      setConnectCode(null);
      setCodeExpiresAt(null);
      await fetchTelegramData();
      showBanner('success', 'បានផ្ដាច់គណនី Telegram ដោយជោគជ័យ!');
    } catch (err: any) {
      showBanner('error', err.message || 'មានបញ្ហាក្នុងការផ្ដាច់ Telegram');
    } finally {
      setDisconnectingTelegram(false);
    }
  };

  const handleTogglePreference = async (cat: keyof NotificationPreferences) => {
    const nextVal = !notifPrefs[cat];
    setUpdatingPrefs(cat);
    // Optimistic update
    setNotifPrefs((prev) => ({ ...prev, [cat]: nextVal }));

    const authToken = token || localStorage.getItem('sakura_token');
    try {
      const res = await fetch(`${apiUrl}/notifications/preferences`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ [cat]: nextVal }),
      });
      const data = await res.json();
      if (!res.ok) {
        // Revert on error
        setNotifPrefs((prev) => ({ ...prev, [cat]: !nextVal }));
        throw new Error(data.message || 'បរាជ័យក្នុងការរក្សាទុក');
      }
      triggerToast('Preferences Saved!');
    } catch (err: any) {
      showBanner('error', err.message || 'មានបញ្ហាក្នុងការរក្សាទុកជម្រើសដំណឹង');
    } finally {
      setUpdatingPrefs(null);
    }
  };

  const handleSendTestNotification = async () => {
    setSendingTestNotif(true);
    const authToken = token || localStorage.getItem('sakura_token');
    try {
      const res = await fetch(`${apiUrl}/notifications/test`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'បរាជ័យក្នុងការផ្ញើដំណឹងសាកល្បង');
      }
      showBanner('success', 'បានបញ្ជូនដំណឹងសាកល្បងទៅកាន់ Telegram! សូមពិនិត្យមើលសារក្នុង Bot។');
      triggerToast('Test Notification Sent!');
      setTimeout(() => {
        fetchTelegramData();
      }, 2500);
    } catch (err: any) {
      showBanner('error', err.message || 'មិនអាចផ្ញើដំណឹងសាកល្បងបានទេ');
    } finally {
      setSendingTestNotif(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchSettingsData();
    }
  }, [user, fetchSettingsData]);

  const triggerToast = (label: string) => {
    setCopiedToast(label);
    setTimeout(() => {
      setCopiedToast(null);
    }, 2200);
  };

  const showBanner = (type: 'success' | 'error', text: string) => {
    setFeedbackBanner({ type, text });
    setTimeout(() => {
      setFeedbackBanner(null);
    }, 5000);
  };

  const activeKeys = keys.filter((k) => k.status === 'ACTIVE');
  const primaryActiveKey = activeKeys[0] || null;

  // Compute displayed API Key value
  const actualKeyString =
    storedFullKey && primaryActiveKey && storedFullKey.startsWith(primaryActiveKey.keyPrefix)
      ? storedFullKey
      : storedFullKey || (primaryActiveKey ? `${primaryActiveKey.keyPrefix}••••••••••••••••••••••••` : '');

  const displayedApiKey = !primaryActiveKey && !storedFullKey
    ? 'មិនទាន់មាន API Key (No active API key)'
    : showApiKey
    ? actualKeyString
    : primaryActiveKey
    ? `${primaryActiveKey.keyPrefix}••••••••••••••••••••••••`
    : 'sk_live_••••••••••••••••••••••••';

  const handleCopyApiKey = () => {
    if (!primaryActiveKey && !storedFullKey) {
      showBanner('error', 'សូមចុចបង្កើត API Key ថ្មីជាមុនសិន!');
      return;
    }
    const textToCopy = storedFullKey || primaryActiveKey?.keyPrefix || '';
    navigator.clipboard.writeText(textToCopy);
    triggerToast('Copied!');
  };

  const handleGenerateNewApiKey = async () => {
    setGeneratingKey(true);
    const authToken = token || localStorage.getItem('sakura_token');
    try {
      // Revoke existing active keys so rotating invalidates previous keys cleanly
      for (const oldKey of activeKeys) {
        await fetch(`${apiUrl}/api-keys/${oldKey.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      }

      const res = await fetch(`${apiUrl}/api-keys`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: 'Primary Reseller API Key',
          environment: 'LIVE',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'ការបង្កើត API Key បរាជ័យ');
      }

      const result = data.data || data;
      if (result.fullKey && user) {
        localStorage.setItem(`sakura_full_api_key_${user.id}`, result.fullKey);
        setStoredFullKey(result.fullKey);
        setShowApiKey(true);
        navigator.clipboard.writeText(result.fullKey);
        triggerToast('Copied New API Key!');
      }

      setConfirmRotateOpen(false);
      await fetchSettingsData();
      showBanner('success', 'បង្កើត API Key ថ្មីដោយជោគជ័យ! កូនសោត្រូវបានចម្លងទុក។');
    } catch (err: any) {
      showBanner('error', err.message || 'មានបញ្ហាក្នុងការបង្កើត API Key');
    } finally {
      setGeneratingKey(false);
    }
  };

  const handleSaveWebhook = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingWebhook(true);
    const authToken = token || localStorage.getItem('sakura_token');
    try {
      const res = await fetch(`${apiUrl}/reseller/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ webhookUrl: webhookUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'រក្សាទុក Webhook បរាជ័យ');
      }
      const payload = data.data || data;
      setWebhookUrl(payload.webhook_url || '');
      if (payload.webhook_secret) {
        setWebhookSecret(payload.webhook_secret);
      }
      showBanner('success', payload.message || 'រក្សាទុក Webhook Callback URL ដោយជោគជ័យ!');
    } catch (err: any) {
      showBanner('error', err.message || 'មានបញ្ហាក្នុងការរក្សាទុក Webhook URL');
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleRegenerateWebhookSecret = async () => {
    setRegeneratingSecret(true);
    const authToken = token || localStorage.getItem('sakura_token');
    try {
      const res = await fetch(`${apiUrl}/reseller/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          webhookUrl: webhookUrl.trim(),
          regenerateSecret: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'បង្កើត Secret ថ្មីបរាជ័យ');
      }
      const payload = data.data || data;
      if (payload.webhook_secret) {
        setWebhookSecret(payload.webhook_secret);
        setShowWebhookSecret(true);
      }
      showBanner('success', 'បង្កើត Webhook Signing Secret (HMAC-SHA256) ថ្មីដោយជោគជ័យ!');
    } catch (err: any) {
      showBanner('error', err.message || 'មានបញ្ហាក្នុងការបង្កើត Secret ថ្មី');
    } finally {
      setRegeneratingSecret(false);
    }
  };

  const handleTestWebhook = async () => {
    setTestingWebhook(true);
    const authToken = token || localStorage.getItem('sakura_token');
    try {
      const res = await fetch(`${apiUrl}/reseller/webhook/test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
      });
      const data = await res.json();
      const payload = data.data || data;
      if (!res.ok || payload.success === false) {
        throw new Error(payload.message || data.message || 'ការសាកល្បង Webhook បរាជ័យ');
      }
      showBanner('success', payload.message || 'បញ្ជូន Test Ping ទៅកាន់ Webhook URL ជោគជ័យ!');
    } catch (err: any) {
      showBanner('error', err.message || 'បរាជ័យក្នុងការតភ្ជាប់ទៅកាន់ Webhook URL');
    } finally {
      setTestingWebhook(false);
    }
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#FAF8FF] flex items-center justify-center">
        <div className="w-9 h-9 rounded-full border-2 border-[#7C3AED] border-t-transparent animate-spin" />
      </div>
    );
  }

  const apiOrigin = apiUrl.replace(/\/api\/v1\/?$/, '');
  const avatarSrc = user.avatarRemoved
    ? null
    : user.avatarUrl
    ? user.avatarUrl.startsWith('http://') ||
      user.avatarUrl.startsWith('https://') ||
      user.avatarUrl.startsWith('blob:') ||
      user.avatarUrl.startsWith('data:')
      ? user.avatarUrl
      : user.avatarUrl.startsWith('/api/v1/')
      ? `${apiOrigin}${user.avatarUrl}`
      : `${apiUrl}${user.avatarUrl.startsWith('/') ? '' : '/'}${user.avatarUrl}`
    : user.telegram
    ? `${apiUrl}/avatar/${user.telegram.replace(/^@/, '')}`
    : null;

  const rawHandle = user.username
    ? user.username.startsWith('@')
      ? user.username
      : `@${user.username}`
    : user.telegram
    ? user.telegram.startsWith('@')
      ? user.telegram
      : `@${user.telegram}`
    : user.email
    ? `@${user.email.split('@')[0]}`
    : `@${(user.displayName || user.name).toLowerCase().replace(/\s+/g, '')}`;

  const displayedName = user.displayName || user.name;

  const liveBalance = parseFloat(metrics?.balance || reseller?.balance || '0').toFixed(2);
  const totalOrders = metrics?.totalOrders ?? 0;
  const todayOrders = metrics?.todayOrders ?? 0;
  const totalSpent = parseFloat(metrics?.totalSpent || '0').toFixed(2);
  const todaySpent = parseFloat(metrics?.todaySpent || '0').toFixed(2);
  const successOrders = metrics?.successfulOrders ?? 0;
  const pendingOrders = metrics?.pendingOrders ?? 0;

  return (
    <div className="min-h-screen bg-[#FAF8FF] text-[#1E1B4B] flex flex-col justify-between relative overflow-x-hidden selection:bg-purple-500/20 selection:text-[#7C3AED]">
      {/* Soft Ambient Pastel Mesh Gradient Canvas */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-24 -left-20 w-[420px] h-[420px] rounded-full bg-[#F3E8FF]/75 blur-[100px]" />
        <div className="absolute top-[25%] -right-24 w-[380px] h-[380px] rounded-full bg-[#FCE7F3]/65 blur-[110px]" />
        <div className="absolute bottom-10 left-[15%] w-[440px] h-[440px] rounded-full bg-[#EDE9FE]/75 blur-[115px]" />
      </div>

      {/* Global Floating Copy Toast */}
      {copiedToast && (
        <div className="fixed top-20 right-4 sm:right-8 z-[1000] flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#1E1B4B] text-white text-xs font-bold shadow-[0_10px_30px_rgba(124,58,237,0.3)] border border-purple-400/30 animate-in fade-in slide-in-from-top-2 duration-150">
          <Check className="w-4 h-4 text-[#10B981]" />
          <span>{copiedToast}</span>
        </div>
      )}

      <div>
        <Navigation pageTitle="ការកំណត់ (Settings)" pendingCount={pendingOrders} />

        <main className="relative z-10 max-w-4xl mx-auto px-3.5 sm:px-6 pt-5 sm:pt-7 pb-28 space-y-5">
          {/* A. Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                Settings (ការកំណត់)
              </h1>
              <p className="text-xs sm:text-sm text-[#64748B] sakura-text-muted mt-0.5">
                Your profile, appearance, account &amp; API configuration
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                fetchSettingsData();
                refreshProfile();
              }}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/60 shadow-[0_8px_30px_rgba(139,92,246,0.06)] text-xs font-bold text-[#7C3AED] hover:bg-purple-50/70 transition active:scale-95"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh (ទាញយកថ្មី)</span>
            </button>
          </div>

          {/* Feedback Notification Banner */}
          {feedbackBanner && (
            <div
              className={`p-3.5 rounded-2xl backdrop-blur-xl border flex items-center justify-between gap-3 text-xs font-bold shadow-[0_8px_30px_rgba(139,92,246,0.06)] animate-in fade-in duration-200 ${
                feedbackBanner.type === 'success'
                  ? 'bg-emerald-50/90 border-emerald-200 text-emerald-800'
                  : 'bg-red-50/90 border-red-200 text-red-700'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedbackBanner.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-[#EF4444] shrink-0" />
                )}
                <span>{feedbackBanner.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedbackBanner(null)}
                className="text-current opacity-70 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* B. User Profile Bento Card (Full-Width Glass Card) */}
          <div className="sakura-card p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {/* Hidden quick file picker triggered by clicking the avatar camera button */}
            <input
              ref={avatarQuickInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              aria-label="Upload new profile picture"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setQuickSelectedFile(file);
                  setEditProfileOpen(true);
                }
                e.target.value = '';
              }}
            />

            <div className="flex items-center gap-4 min-w-0">
              {/* Left: Large circular avatar (w-16 h-16) with interactive Camera button */}
              <div className="relative shrink-0">
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-purple-500 to-violet-600 p-0.5 shadow-[0_6px_20px_rgba(124,58,237,0.28)] border-2 border-white/90 overflow-hidden flex items-center justify-center">
                  {avatarSrc ? (
                    <img
                      key={avatarSrc}
                      src={avatarSrc}
                      alt={displayedName}
                      className="w-full h-full rounded-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <span className="font-num text-2xl font-extrabold text-white select-none">
                      {displayedName ? displayedName.slice(0, 1).toUpperCase() : 'T'}
                    </span>
                  )}
                </div>

                {/* Small Camera Button on Avatar -> Opens File Picker */}
                <button
                  type="button"
                  onClick={() => avatarQuickInputRef.current?.click()}
                  title="ប្តូររូបភាពតំណាង (Change Profile Picture)"
                  aria-label="Change profile picture"
                  className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] hover:from-[#7C3AED] hover:to-[#6D28D9] text-white border-2 border-white shadow-[0_4px_10px_rgba(124,58,237,0.35)] flex items-center justify-center transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Right: Display Name, Muted Handle & Reseller + Live Balance Badge Row */}
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main truncate">
                  {displayedName}
                </h2>
                <p className="font-num text-xs sm:text-sm text-[#64748B] sakura-text-muted truncate">
                  {rawHandle}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#EDE9FE] text-[#7C3AED] border border-purple-200/80">
                    <Sparkles className="w-3 h-3" />
                    <span>{user.role === 'ADMIN' ? 'Admin' : 'Reseller'}</span>
                  </span>
                  <span className="font-num text-sm sm:text-base font-extrabold text-[#10B981]">
                    ${liveBalance}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Action Buttons: Edit Profile (កែប្រែប្រវត្តិរូប) + Top-up KHQR */}
            <div className="flex flex-wrap items-center gap-2 sm:shrink-0 pt-1 sm:pt-0">
              <button
                type="button"
                onClick={() => setEditProfileOpen(true)}
                aria-label="Edit Profile (កែប្រែប្រវត្តិរូប)"
                className="flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white/90 hover:bg-purple-50/90 text-[#7C3AED] border border-purple-200/90 text-xs font-extrabold shadow-[0_4px_14px_rgba(139,92,246,0.08)] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Profile (កែប្រែប្រវត្តិរូប)</span>
              </button>

              <Link
                href="/funding"
                className="flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] hover:from-[#7C3AED] hover:to-[#6D28D9] text-white text-xs font-bold shadow-[0_4px_14px_rgba(124,58,237,0.28)] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
              >
                <span>+ Top-up KHQR</span>
              </Link>
            </div>
          </div>

          {/* C. 2x2 Account Stats Bento Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* Card 1: Total Orders */}
            <div className="sakura-card p-4 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex flex-col justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EDE9FE] text-[#7C3AED] flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-[#64748B] sakura-text-muted">
                  Total Orders
                </span>
              </div>
              <div className="mt-3">
                <div className="font-num text-xl sm:text-2xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                  {totalOrders.toLocaleString()}
                </div>
                <p className="font-num text-[11px] font-semibold text-[#64748B] sakura-text-muted mt-0.5">
                  {todayOrders} today
                </p>
              </div>
            </div>

            {/* Card 2: Total Spent */}
            <div className="sakura-card p-4 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex flex-col justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FCE7F3] text-[#9333EA] flex items-center justify-center shrink-0">
                  <DollarSign className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-[#64748B] sakura-text-muted">
                  Total Spent
                </span>
              </div>
              <div className="mt-3">
                <div className="font-num text-xl sm:text-2xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                  ${totalSpent}
                </div>
                <p className="font-num text-[11px] font-semibold text-[#64748B] sakura-text-muted mt-0.5">
                  ${todaySpent} today
                </p>
              </div>
            </div>

            {/* Card 3: Success */}
            <div className="sakura-card p-4 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex flex-col justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#DCFCE7] text-[#10B981] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-[#64748B] sakura-text-muted">
                  Success
                </span>
              </div>
              <div className="mt-3">
                <div className="font-num text-xl sm:text-2xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                  {successOrders.toLocaleString()}
                </div>
                <p className="text-[11px] font-semibold text-[#10B981] mt-0.5">
                  Completed
                </p>
              </div>
            </div>

            {/* Card 4: Pending */}
            <div className="sakura-card p-4 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex flex-col justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-[#64748B] sakura-text-muted">
                  Pending
                </span>
              </div>
              <div className="mt-3">
                <div className="font-num text-xl sm:text-2xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                  {pendingOrders.toLocaleString()}
                </div>
                <p className="text-[11px] font-semibold text-[#D97706] mt-0.5">
                  In progress
                </p>
              </div>
            </div>
          </div>

          {/* D. APPEARANCE Bento Section */}
          <section className="space-y-2.5 pt-1">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] sakura-text-muted px-1">
              APPEARANCE (រូបរាង)
            </h3>

            <div className="sakura-card p-4 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-extrabold text-[#1E1B4B] sakura-text-main">
                  Theme (ផ្ទៃពណ៌ប្រព័ន្ធ)
                </p>
                <p className="text-xs text-[#64748B] sakura-text-muted mt-0.5">
                  ជ្រើសរើសរវាងផ្ទៃភ្លឺ (Light) ឬ ផ្ទៃងងឹត (Dark)
                </p>
              </div>

              {/* Segmented Pill Toggle (Light | Dark) */}
              <div className="sakura-subcard inline-flex items-center p-1 rounded-xl bg-[#F3E8FF]/70 border border-purple-200/70 shrink-0">
                <button
                  type="button"
                  onClick={() => switchTheme('light')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    theme === 'light'
                      ? 'bg-gradient-to-r from-purple-500 to-violet-600 text-white shadow-sm'
                      : 'text-[#64748B] hover:text-[#1E1B4B]'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchTheme('dark')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    theme === 'dark'
                      ? 'bg-gradient-to-r from-purple-500 to-violet-600 text-white shadow-sm'
                      : 'text-[#64748B] hover:text-[#1E1B4B]'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark</span>
                </button>
              </div>
            </div>
          </section>

          {/* E. API KEY & WEBHOOK CALLBACK Bento Section (Merged from /api-access) */}
          <section id="api-config" className="space-y-3.5 pt-1 scroll-mt-24">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] sakura-text-muted">
                DEVELOPER API &amp; WEBHOOK (ការកំណត់ API និង Webhook)
              </h3>
              <Link
                href="/docs"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#7C3AED] hover:underline"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>មើលឯកសារ API Docs</span>
              </Link>
            </div>

            {/* Card 1: API Key Generator Bento Card */}
            <div className="sakura-card p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] space-y-4">
              {/* Top Row */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#EDE9FE] text-[#7C3AED] flex items-center justify-center shrink-0 mt-0.5">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm sm:text-base font-extrabold text-[#1E1B4B] sakura-text-main">
                      API Key (កូនសោ API)
                    </h4>
                    <p className="text-xs text-[#64748B] sakura-text-muted mt-0.5">
                      Use this secret key to authenticate API top-up requests
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                    primaryActiveKey
                      ? 'bg-[#DCFCE7] text-[#10B981] border border-emerald-200'
                      : 'bg-amber-50 text-[#D97706] border border-amber-200'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      primaryActiveKey ? 'bg-[#10B981]' : 'bg-[#D97706]'
                    }`}
                  />
                  <span>{primaryActiveKey ? 'Active' : 'No Key'}</span>
                </span>
              </div>

              {/* Middle Row: Frosted Glass Read-Only Input Field with Show/Hide & Copy */}
              <div className="space-y-1.5">
                <div className="sakura-subcard flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-purple-50/60 border border-purple-200/70">
                  <input
                    type="text"
                    readOnly
                    value={displayedApiKey}
                    aria-label="API Secret Key"
                    className="w-full bg-transparent font-mono text-xs sm:text-sm font-bold text-[#1E1B4B] sakura-text-main focus:outline-none truncate select-all"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowApiKey((prev) => !prev)}
                      title={showApiKey ? 'Hide API Key' : 'Show API Key'}
                      className="p-2 rounded-lg text-[#64748B] hover:text-[#7C3AED] hover:bg-white/80 transition"
                    >
                      {showApiKey ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyApiKey}
                      title="Copy API Key"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/90 hover:bg-white text-[#7C3AED] border border-purple-200/80 text-xs font-bold shadow-sm transition active:scale-95"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Copy</span>
                    </button>
                  </div>
                </div>

                {primaryActiveKey && !storedFullKey && (
                  <p className="text-[11px] text-[#64748B] sakura-text-muted px-1">
                    កូនសោចាស់ត្រូវបានរក្សាទុកជាទម្រង់ SHA-256។ ប្រសិនបើអ្នកភ្លេចកូនសោពេញ សូមចុចប៊ូតុង{' '}
                    <strong className="text-[#7C3AED]">បង្កើត API Key ថ្មី</strong> ខាងក្រោម។
                  </p>
                )}
              </div>

              {/* Bottom Row: Full-Width Soft Purple Gradient Button */}
              <button
                type="button"
                onClick={() => setConfirmRotateOpen(true)}
                disabled={generatingKey}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:from-purple-600 hover:to-violet-700 text-white text-xs sm:text-sm font-extrabold shadow-[0_6px_20px_rgba(124,58,237,0.25)] transition-all flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                <span>បង្កើត API Key ថ្មី (Generate New API Key)</span>
              </button>
            </div>

            {/* Card 2: Webhook Callback Bento Card */}
            <form
              onSubmit={handleSaveWebhook}
              className="sakura-card p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] space-y-4"
            >
              {/* Top Row */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#EDE9FE] text-[#7C3AED] flex items-center justify-center shrink-0 mt-0.5">
                    <Webhook className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm sm:text-base font-extrabold text-[#1E1B4B] sakura-text-main">
                      Webhook Callback URL
                    </h4>
                    <p className="text-xs text-[#64748B] sakura-text-muted mt-0.5">
                      Receive real-time POST notifications when order status changes (Success / Failed)
                    </p>
                  </div>
                </div>

                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#F3E8FF] text-[#7C3AED] border border-purple-200/70 shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>HMAC-SHA256</span>
                </span>
              </div>

              {/* Webhook Callback URL Input Field */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#1E1B4B] sakura-text-main">
                  Endpoint URL (HTTPS/HTTP)
                </label>
                <input
                  type="url"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://yourdomain.com/api/webhook/callback"
                  className="sakura-subcard w-full px-3.5 py-2.5 rounded-xl bg-purple-50/60 border border-purple-200/70 font-mono text-xs sm:text-sm text-[#1E1B4B] sakura-text-main placeholder:text-[#64748B]/60 focus:outline-none focus:ring-2 focus:ring-purple-400/50 transition"
                />
              </div>

              {/* Secondary Glass Sub-row: Webhook Signing Secret (HMAC-SHA256) */}
              <div className="sakura-subcard p-3.5 rounded-xl bg-[#F8F7FF]/90 border border-purple-200/60 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E1B4B] sakura-text-main">
                    <Lock className="w-3.5 h-3.5 text-[#7C3AED]" />
                    <span>Webhook Signing Secret (HMAC-SHA256)</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRegenerateWebhookSecret}
                    disabled={regeneratingSecret}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7C3AED] hover:text-[#6D28D9] transition disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${regeneratingSecret ? 'animate-spin' : ''}`}
                    />
                    <span>បង្កើត Secret ថ្មី</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/80 border border-purple-200/60">
                  <span className="font-mono text-xs text-[#1E1B4B] sakura-text-main truncate select-all">
                    {webhookSecret
                      ? showWebhookSecret
                        ? webhookSecret
                        : 'whsec_••••••••••••••••••••••••••••••••'
                      : 'នឹងបង្កើតដោយស្វ័យប្រវត្តិនៅពេលអ្នកចុច Save Webhook'}
                  </span>
                  {webhookSecret && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowWebhookSecret((prev) => !prev)}
                        className="p-1.5 rounded-md text-[#64748B] hover:text-[#7C3AED] transition"
                        title={showWebhookSecret ? 'Hide Secret' : 'Show Secret'}
                      >
                        {showWebhookSecret ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(webhookSecret);
                          triggerToast('Copied Webhook Secret!');
                        }}
                        className="p-1.5 rounded-md text-[#7C3AED] hover:bg-purple-50 transition"
                        title="Copy Secret"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Row: Two side-by-side buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={savingWebhook}
                  className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:from-purple-600 hover:to-violet-700 text-white text-xs sm:text-sm font-extrabold shadow-[0_6px_20px_rgba(124,58,237,0.22)] transition flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-60"
                >
                  {savingWebhook ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>រក្សាទុក (Save Webhook)</span>
                </button>

                <button
                  type="button"
                  onClick={handleTestWebhook}
                  disabled={testingWebhook || !webhookUrl.trim()}
                  className="sakura-subcard py-2.5 px-4 rounded-xl bg-[#F3E8FF]/90 hover:bg-[#EDE9FE] border border-purple-200/80 text-[#7C3AED] text-xs sm:text-sm font-extrabold transition flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50"
                >
                  {testingWebhook ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>សាកល្បង (Test Webhook)</span>
                </button>
              </div>
            </form>
          </section>

          {/* F. TELEGRAM ALERTS Bento Section */}
          <section id="telegram-alerts" className="space-y-3.5 pt-1 scroll-mt-24">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-[#7C3AED] animate-pulse" />
                <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] sakura-text-muted">
                  TELEGRAM ALERTS (ការភ្ជាប់តេឡេក្រាម &amp; ដំណឹងស្វ័យប្រវត្តិ)
                </h3>
              </div>
              <a
                href={telegramStatus?.botUrl || 'https://t.me/sakuraapi_kh_bot'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7C3AED] hover:underline"
              >
                <Send className="w-3.5 h-3.5" />
                <span>@{telegramStatus?.botUsername || 'sakuraapi_kh_bot'}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {/* Card 1: Telegram Connection Bento Card */}
            <div className="sakura-card p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] space-y-4">
              {/* Header Row */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#7C3AED] to-[#A78BFA] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-md shadow-purple-500/25">
                    <Send className="w-5 h-5 -rotate-12 translate-x-0.5" />
                  </div>
                  <div>
                    <h4 className="text-sm sm:text-base font-extrabold text-[#1E1B4B] sakura-text-main flex items-center gap-2">
                      <span>Telegram Bot Integration</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100/70 text-[#7C3AED] border border-purple-200/70">
                        Official Bot
                      </span>
                    </h4>
                    <p className="text-xs text-[#64748B] sakura-text-muted mt-0.5">
                      Receive personal real-time alerts for your orders, balance changes &amp; API events
                    </p>
                  </div>
                </div>

                {/* Connection Status Badge */}
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                    telegramStatus?.connected
                      ? 'bg-[#DCFCE7] text-[#10B981] border border-emerald-200'
                      : 'bg-slate-100 text-[#64748B] border border-slate-200'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      telegramStatus?.connected ? 'bg-[#10B981] animate-pulse' : 'bg-slate-400'
                    }`}
                  />
                  <span>
                    {telegramStatus?.connected ? 'Connected (បានភ្ជាប់)' : 'Disconnected (មិនទាន់ភ្ជាប់)'}
                  </span>
                </span>
              </div>

              {/* Connected State View */}
              {telegramStatus?.connected ? (
                <div className="space-y-3.5 pt-1">
                  {/* Account Metadata Subcard */}
                  <div className="sakura-subcard p-4 rounded-xl bg-gradient-to-r from-purple-50/80 via-white/70 to-purple-50/50 border border-purple-200/80 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                        Telegram Handle
                      </span>
                      <p className="font-mono text-sm font-extrabold text-[#1E1B4B] sakura-text-main mt-0.5 flex items-center gap-1">
                        <span>@{telegramStatus.telegramUsername || user?.telegram?.replace(/^@/, '') || 'User'}</span>
                      </p>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                        Telegram User ID
                      </span>
                      <p className="font-mono text-xs font-bold text-[#1E1B4B] sakura-text-main mt-1">
                        {telegramStatus.telegramId || '—'}
                      </p>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                        Private Chat ID
                      </span>
                      <p className="font-mono text-xs font-bold text-[#7C3AED] mt-1">
                        {telegramStatus.telegramChatId || '—'}
                      </p>
                    </div>
                  </div>

                  {/* Connected Actions */}
                  <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleSendTestNotification}
                      disabled={sendingTestNotif}
                      className="w-full sm:w-auto flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:from-purple-600 hover:to-violet-700 text-white text-xs sm:text-sm font-extrabold shadow-[0_6px_20px_rgba(124,58,237,0.22)] transition flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-60"
                    >
                      {sendingTestNotif ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Bell className="w-4 h-4" />
                      )}
                      <span>ផ្ញើដំណឹងសាកល្បង (Send Test Ping)</span>
                    </button>

                    <a
                      href={telegramStatus.botUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full sm:w-auto py-2.5 px-4 rounded-xl bg-purple-50 hover:bg-purple-100/80 border border-purple-200 text-[#7C3AED] text-xs sm:text-sm font-extrabold transition flex items-center justify-center gap-1.5 active:scale-[0.99]"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>បើក Bot ក្នុង Telegram</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => setConfirmDisconnectOpen(true)}
                      disabled={disconnectingTelegram}
                      className="w-full sm:w-auto py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100/80 border border-rose-200 text-[#E11D48] text-xs sm:text-sm font-extrabold transition flex items-center justify-center gap-1.5 active:scale-[0.99]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ផ្ដាច់ (Disconnect)</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Disconnected State / Connect Flow */
                <div className="space-y-4 pt-1">
                  {/* Instructions Banner */}
                  <div className="sakura-subcard p-3.5 sm:p-4 rounded-xl bg-gradient-to-br from-purple-50/70 to-indigo-50/40 border border-purple-200/80 space-y-2">
                    <p className="text-xs font-bold text-[#1E1B4B] sakura-text-main flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#7C3AED]" />
                      <span>ជំហានភ្ជាប់គណនី Telegram (Linking Instructions):</span>
                    </p>
                    <ol className="text-xs text-[#64748B] sakura-text-muted space-y-1.5 pl-4 list-decimal leading-relaxed">
                      <li>
                        ចុចប៊ូតុង <b>បង្កើតលេខកូដ (Generate Code)</b> ខាងក្រោម (សុពលភាព 5 នាទី)។
                      </li>
                      <li>
                        បើក Telegram Bot{' '}
                        <a
                          href="https://t.me/sakuraapi_kh_bot"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-[#7C3AED] underline"
                        >
                          @sakuraapi_kh_bot
                        </a>{' '}
                        រួចចុច <b>START</b>។
                      </li>
                      <li>
                        ផ្ញើលេខកូដ <b>VERIFY-XXXXXX</b> របស់អ្នកទៅកាន់ Bot។
                      </li>
                      <li>
                        គណនីរបស់អ្នកនឹងត្រូវបានភ្ជាប់ភ្លាមៗ ហើយទទួលដំណឹងផ្ទាល់ខ្លួនដោយសុវត្ថិភាព!
                      </li>
                    </ol>
                  </div>

                  {/* Active Code Box or Generate Button */}
                  {connectCode && codeCountdown > 0 ? (
                    <div className="sakura-subcard p-4 rounded-xl bg-purple-50/80 border-2 border-[#7C3AED]/40 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#7C3AED]">
                            Your Verification Code (លេខកូដផ្ទៀងផ្ទាត់)
                          </span>
                          <div className="flex items-center gap-3 mt-1">
                            <span className="font-mono text-xl sm:text-2xl font-black text-[#1E1B4B] sakura-text-main tracking-wider">
                              {connectCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(connectCode);
                                triggerToast('Copied Code!');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-bold transition shadow-sm"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy</span>
                            </button>
                          </div>
                        </div>

                        {/* Expiration Countdown Pill */}
                        <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-purple-200 self-start sm:self-center">
                          <Timer className="w-4 h-4 text-[#7C3AED] animate-spin" />
                          <div className="text-right">
                            <span className="text-[10px] text-[#64748B] block font-bold leading-tight">
                              សុពលភាពនៅសល់
                            </span>
                            <span className="font-mono text-xs font-black text-[#7C3AED]">
                              {Math.floor(codeCountdown / 60)}:
                              {(codeCountdown % 60).toString().padStart(2, '0')}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-center gap-2 pt-1 border-t border-purple-200/60">
                        <a
                          href={`https://t.me/sakuraapi_kh_bot?start=${connectCode}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full sm:w-auto flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:from-purple-600 hover:to-violet-700 text-white text-xs sm:text-sm font-extrabold shadow-md shadow-purple-500/20 transition flex items-center justify-center gap-2"
                        >
                          <Send className="w-4 h-4" />
                          <span>បើក @sakuraapi_kh_bot ផ្ញើកូដឥឡូវនេះ</span>
                        </a>

                        <button
                          type="button"
                          onClick={handleGenerateCode}
                          disabled={generatingCode}
                          className="w-full sm:w-auto py-2.5 px-4 rounded-xl bg-white hover:bg-purple-50 border border-purple-200 text-[#7C3AED] text-xs font-bold transition flex items-center justify-center gap-1.5"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${generatingCode ? 'animate-spin' : ''}`} />
                          <span>បង្កើតកូដថ្មី (New Code)</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row items-center gap-3">
                      <button
                        type="button"
                        onClick={handleGenerateCode}
                        disabled={generatingCode}
                        className="w-full sm:w-auto py-3 px-6 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:from-purple-600 hover:to-violet-700 text-white text-xs sm:text-sm font-extrabold shadow-[0_6px_20px_rgba(124,58,237,0.22)] transition flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-60"
                      >
                        {generatingCode ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                        <span>បង្កើតលេខកូដភ្ជាប់ Telegram (Generate Code)</span>
                      </button>

                      <p className="text-xs text-[#64748B] sakura-text-muted">
                        លេខកូដនីមួយៗមានសុពលភាព 5 នាទី និងប្រើប្រាស់បានតែម្ដងគត់។
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Card 2: 5 Notification Category Toggles Bento Card */}
            <div className="sakura-card p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#EDE9FE] text-[#7C3AED] flex items-center justify-center shrink-0 mt-0.5">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm sm:text-base font-extrabold text-[#1E1B4B] sakura-text-main">
                      Notification Preferences (កំណត់ប្រភេទដំណឹង)
                    </h4>
                    <p className="text-xs text-[#64748B] sakura-text-muted mt-0.5">
                      Independently choose which events send Telegram alerts to your connected chat
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={fetchTelegramData}
                  disabled={loadingTelegram}
                  className="p-2 rounded-xl bg-purple-50/70 hover:bg-purple-100 text-[#7C3AED] transition text-xs font-bold shrink-0"
                  title="Reload Preferences"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingTelegram ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {/* 5 Category Toggles Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {/* 1. Orders */}
                <div className="sakura-subcard p-3.5 rounded-xl bg-purple-50/40 border border-purple-200/60 flex items-center justify-between gap-3 hover:bg-purple-50/70 transition">
                  <div>
                    <h5 className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main flex items-center gap-1.5">
                      <span>🛍️ Orders (ការបញ្ជាទិញ)</span>
                    </h5>
                    <p className="text-[11px] text-[#64748B] sakura-text-muted mt-0.5 leading-relaxed">
                      Order Created, Processing, Successful, and Failed / Refund alerts
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('orders')}
                    disabled={updatingPrefs === 'orders'}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      notifPrefs.orders ? 'bg-[#7C3AED]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        notifPrefs.orders ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 2. Balance */}
                <div className="sakura-subcard p-3.5 rounded-xl bg-purple-50/40 border border-purple-200/60 flex items-center justify-between gap-3 hover:bg-purple-50/70 transition">
                  <div>
                    <h5 className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main flex items-center gap-1.5">
                      <span>💳 Balance (សមតុល្យ &amp; ប្រាក់)</span>
                    </h5>
                    <p className="text-[11px] text-[#64748B] sakura-text-muted mt-0.5 leading-relaxed">
                      KHQR Top-up, Admin adjustments, balance deductions &amp; refunds
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('balance')}
                    disabled={updatingPrefs === 'balance'}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      notifPrefs.balance ? 'bg-[#7C3AED]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        notifPrefs.balance ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 3. API */}
                <div className="sakura-subcard p-3.5 rounded-xl bg-purple-50/40 border border-purple-200/60 flex items-center justify-between gap-3 hover:bg-purple-50/70 transition">
                  <div>
                    <h5 className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main flex items-center gap-1.5">
                      <span>🔑 Developer API (កូនសោ &amp; API)</span>
                    </h5>
                    <p className="text-[11px] text-[#64748B] sakura-text-muted mt-0.5 leading-relaxed">
                      API key creation, revocation, and critical authentication warnings
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('api')}
                    disabled={updatingPrefs === 'api'}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      notifPrefs.api ? 'bg-[#7C3AED]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        notifPrefs.api ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 4. Commission */}
                <div className="sakura-subcard p-3.5 rounded-xl bg-purple-50/40 border border-purple-200/60 flex items-center justify-between gap-3 hover:bg-purple-50/70 transition">
                  <div>
                    <h5 className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main flex items-center gap-1.5">
                      <span>💰 Commission (កម្រៃជើងសារ)</span>
                    </h5>
                    <p className="text-[11px] text-[#64748B] sakura-text-muted mt-0.5 leading-relaxed">
                      Referral commissions, tier earnings, and commission credited alerts
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('commission')}
                    disabled={updatingPrefs === 'commission'}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      notifPrefs.commission ? 'bg-[#7C3AED]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        notifPrefs.commission ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 5. System (Full-width on sm) */}
                <div className="sm:col-span-2 sakura-subcard p-3.5 rounded-xl bg-purple-50/40 border border-purple-200/60 flex items-center justify-between gap-3 hover:bg-purple-50/70 transition">
                  <div>
                    <h5 className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main flex items-center gap-1.5">
                      <span>📢 System (ប្រព័ន្ធ &amp; សុវត្ថិភាព)</span>
                    </h5>
                    <p className="text-[11px] text-[#64748B] sakura-text-muted mt-0.5 leading-relaxed">
                      Account security alerts, scheduled maintenance announcements &amp; test notifications
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('system')}
                    disabled={updatingPrefs === 'system'}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      notifPrefs.system ? 'bg-[#7C3AED]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        notifPrefs.system ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Card 3: Notification Delivery History Bento Card */}
            <div className="sakura-card p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-xl border border-purple-200/60 ring-1 ring-white/90 shadow-[0_8px_30px_rgba(139,92,246,0.06)] space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#EDE9FE] text-[#7C3AED] flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-extrabold text-[#1E1B4B] sakura-text-main">
                      Delivery History (ប្រវត្តិដំណឹងចុងក្រោយ)
                    </h4>
                    <p className="text-[11px] text-[#64748B] sakura-text-muted">
                      Audit log of notifications sent to your personal Telegram chat
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={fetchTelegramData}
                  disabled={loadingHistory}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-purple-200/70 text-[#7C3AED] text-xs font-bold hover:bg-purple-50 transition"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingHistory ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
              </div>

              {/* History List */}
              {notifHistory.length === 0 ? (
                <div className="p-6 text-center rounded-xl bg-purple-50/30 border border-purple-200/40">
                  <Bell className="w-6 h-6 text-purple-300 mx-auto mb-1.5" />
                  <p className="text-xs font-bold text-[#64748B]">មិនទាន់មានប្រវត្តិដំណឹងនៅឡើយទេ</p>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">
                    នៅពេលមានការបញ្ជាទិញ ឬការកែប្រែសមតុល្យ ដំណឹងនឹងបង្ហាញនៅទីនេះ។
                  </p>
                </div>
              ) : (
                <div className="space-y-2 overflow-x-auto">
                  {notifHistory.slice(0, 5).map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-white/90 border border-purple-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:border-purple-200 transition"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black shrink-0 uppercase tracking-wider ${
                            item.category === 'ORDERS'
                              ? 'bg-purple-100 text-[#7C3AED]'
                              : item.category === 'BALANCE'
                              ? 'bg-emerald-100 text-[#16A34A]'
                              : item.category === 'API'
                              ? 'bg-blue-100 text-[#2563EB]'
                              : item.category === 'COMMISSION'
                              ? 'bg-amber-100 text-[#D97706]'
                              : 'bg-slate-100 text-[#475569]'
                          }`}
                        >
                          {item.category}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                            {item.message.replace(/<[^>]*>/g, '').substring(0, 70)}...
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-extrabold ${
                            item.status === 'SENT'
                              ? 'text-[#10B981]'
                              : item.status === 'PENDING'
                              ? 'text-[#D97706]'
                              : 'text-[#E11D48]'
                          }`}
                        >
                          {item.status === 'SENT' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : item.status === 'PENDING' ? (
                            <Clock className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5" />
                          )}
                          <span>{item.status}</span>
                        </span>
                        <span className="text-[10px] text-[#94A3B8] font-mono">
                          {new Date(item.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </main>
      </div>

      {/* Disconnect Telegram Confirmation Modal */}
      {confirmDisconnectOpen && (
        <div className="fixed inset-0 z-[1000] bg-[#1E1B4B]/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="sakura-card w-full max-w-md rounded-2xl bg-white/95 backdrop-blur-xl border border-rose-200 p-5 shadow-[0_20px_60px_rgba(30,27,75,0.22)] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-[#E11D48] flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#1E1B4B] sakura-text-main">
                    ផ្ដាច់គណនី Telegram?
                  </h3>
                  <p className="text-xs text-[#64748B] sakura-text-muted">
                    Disconnect Telegram Bot Alerts
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDisconnectOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#64748B] sakura-text-muted leading-relaxed">
              តើអ្នកពិតជាចង់ផ្ដាច់គណនី Telegram មែនទេ? បន្ទាប់ពីផ្ដាច់ អ្នកនឹងមិនទទួលបានដំណឹងបញ្ជាទិញ ឬសមតុល្យតាម Telegram ទៀតឡើយ លុះត្រាតែអ្នកភ្ជាប់សារជាថ្មី។
            </p>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDisconnectOpen(false)}
                disabled={disconnectingTelegram}
                className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#1E1B4B] transition"
              >
                បោះបង់ (Cancel)
              </button>
              <button
                type="button"
                onClick={handleDisconnectTelegram}
                disabled={disconnectingTelegram}
                className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white text-xs font-extrabold shadow-md shadow-rose-500/20 transition flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {disconnectingTelegram ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>យល់ព្រមផ្ដាច់</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Generating/Rotating API Key */}
      {confirmRotateOpen && (
        <div className="fixed inset-0 z-[1000] bg-[#1E1B4B]/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="sakura-card w-full max-w-md rounded-2xl bg-white/95 backdrop-blur-xl border border-purple-200 p-5 shadow-[0_20px_60px_rgba(30,27,75,0.22)] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-[#D97706] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#1E1B4B] sakura-text-main">
                    បង្កើត API Key ថ្មី?
                  </h3>
                  <p className="text-xs text-[#64748B] sakura-text-muted">
                    Rotate &amp; Generate New Live Secret Key
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmRotateOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-purple-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#64748B] sakura-text-muted leading-relaxed">
              ការបង្កើតកូនសោ API Key ថ្មីនឹងបិទសុពលភាព (Revoke) កូនសោចាស់របស់អ្នកភ្លាមៗ។ សូមប្រាកដថាអ្នកត្រៀមប្ដូរកូនសោថ្មីនៅក្នុងប្រព័ន្ធ Website ឬ Telegram Bot របស់អ្នក។
            </p>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmRotateOpen(false)}
                disabled={generatingKey}
                className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#1E1B4B] transition"
              >
                បោះបង់ (Cancel)
              </button>
              <button
                type="button"
                onClick={handleGenerateNewApiKey}
                disabled={generatingKey}
                className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:from-purple-600 hover:to-violet-700 text-white text-xs font-extrabold shadow-md shadow-purple-500/20 transition flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {generatingKey ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <KeyRound className="w-3.5 h-3.5" />
                )}
                <span>យល់ព្រមបង្កើតថ្មី</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal (Bottom sheet on mobile, centered glass dialog on desktop) */}
      <EditProfileModal
        open={editProfileOpen}
        onClose={() => {
          setEditProfileOpen(false);
          setQuickSelectedFile(null);
        }}
        user={user}
        reseller={reseller}
        token={token}
        apiUrl={apiUrl}
        currentAvatarSrc={avatarSrc}
        currentUsername={rawHandle}
        initialSelectedFile={quickSelectedFile}
        onClearInitialFile={() => setQuickSelectedFile(null)}
        updateLocalProfile={updateLocalProfile}
        refreshProfile={refreshProfile}
        onToast={(type, message) => {
          showBanner(type, message);
          if (type === 'success') {
            triggerToast('រក្សាទុកជោគជ័យ! (Saved!)');
          }
        }}
      />

      <Footer />
    </div>
  );
}
