'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import AuthGuard from '@/components/AuthGuard';
import { useAuth } from '@/context/AuthContext';
import {
  Search,
  ArrowLeft,
  ArrowRight,
  Gamepad2,
  Package,
  Copy,
  Check,
  RefreshCw,
  X,
  Wallet,
  AlertTriangle,
  CheckCircle2,
  ShoppingCart,
  Sparkles,
  Ticket,
  Coins,
  Gem,
  ExternalLink,
  ChevronDown,
  UserCheck,
  ShieldCheck,
  Layers,
  Zap,
} from 'lucide-react';

interface Game {
  id: string;
  code: string;
  name: string;
  category: string;
  iconUrl?: string;
  provider?: string;
  providerGameCode?: string;
  requiresServerId: boolean;
  serverIdLabel?: string;
  playerIdLabel?: string;
  status: string;
  productCount: number;
}

interface Product {
  id: string;
  code: string; // SKU code
  name: string; // package name
  iconUrl?: string;
  price: number;
  currency: string;
  slot?: number;
  status: string;
  providerPrice: number;
}

const GAME_LOGOS: Record<string, string> = {
  'mobile-legends': '/games/mlbb.svg',
  'free-fire': '/games/freefire.svg',
  'pubg-mobile': '/games/pubg.svg',
  'genshin-impact': '/games/genshin.svg',
  'honor-of-kings': '/games/hok.svg',
  'roblox': '/games/roblox.svg',
};

const DEFAULT_GAMES: Game[] = [
  {
    id: 'g-1',
    code: 'mobile-legends',
    name: 'Mobile Legends: Bang Bang',
    category: 'MOBA',
    iconUrl: '/api/v1/avatar/games/mobile-legends_1793111807844.png',
    requiresServerId: true,
    serverIdLabel: 'Zone ID',
    playerIdLabel: 'User ID',
    status: 'ACTIVE',
    productCount: 5,
  },
  {
    id: 'g-2',
    code: 'free-fire',
    name: 'Garena Free Fire',
    category: 'Battle Royale',
    iconUrl: '/api/v1/avatar/games/free-fire_1793111782815.png',
    requiresServerId: false,
    playerIdLabel: 'Player UID',
    status: 'ACTIVE',
    productCount: 4,
  },
  {
    id: 'g-3',
    code: 'genshin-impact',
    name: 'Genshin Impact',
    category: 'RPG',
    iconUrl: 'https://images.unsplash.com/photo-1579373903781-fd5c0c30c4cd?w=128&auto=format&fit=crop&q=80',
    requiresServerId: true,
    serverIdLabel: 'Server Region',
    status: 'MAINTENANCE',
    productCount: 4,
  },
  {
    id: 'g-4',
    code: 'pubg-mobile',
    name: 'PUBG Mobile',
    category: 'Battle Royale',
    iconUrl: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=128&auto=format&fit=crop&q=80',
    requiresServerId: false,
    status: 'MAINTENANCE',
    productCount: 3,
  },
];

function CategoriesContent() {
  const { user, reseller, token, updateLocalProfile, refreshProfile } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productFetchError, setProductFetchError] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');

  // SKU copy state
  const [copiedSku, setCopiedSku] = useState<string | null>(null);

  // Currently selected product package
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Active expanded Order Form state (only 1 open at a time)
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);

  // Inline order form fields
  const [playerId, setPlayerId] = useState('');
  const [serverId, setServerId] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [showNote, setShowNote] = useState(false);

  // ID verification state
  const [verifyingId, setVerifyingId] = useState(false);
  const [verifiedUsername, setVerifiedUsername] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Order submission state
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderSuccessId, setOrderSuccessId] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);

  // Global floating toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // References for smooth scrolling and auto-focusing
  const idSectionRef = useRef<HTMLElement>(null);
  const playerIdInputRef = useRef<HTMLInputElement>(null);
  const serverIdInputRef = useRef<HTMLInputElement>(null);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://sakuraapi.lol/api/v1';
  const apiOrigin = apiUrl.replace(/\/api\/v1\/?$/, '');

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  const getGameLogo = (game?: Game | null) => {
    if (!game || !game.iconUrl) return '/games/mlbb.svg';
    const url = game.iconUrl.trim();
    if (!url) return '/games/mlbb.svg';

    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url;
    }
    if (url.includes('/api/v1/avatar/games/')) {
      const idx = url.indexOf('/api/v1/avatar/games/');
      return `${apiOrigin}${url.slice(idx)}`;
    }
    if (url.includes('/uploads/games/')) {
      const idx = url.indexOf('/uploads/games/');
      return `${apiOrigin}${url.slice(idx)}`;
    }
    return url.startsWith('/') ? `${apiOrigin}${url}` : `${apiOrigin}/${url}`;
  };

  const getProductImage = (item: Product, game: Game) => {
    if (item.iconUrl && item.iconUrl.trim()) {
      const raw = item.iconUrl.trim();
      if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
      if (raw.startsWith('/api/v1/')) return `${apiOrigin}${raw}`;
      return `${apiUrl}${raw.startsWith('/') ? '' : '/'}${raw}`;
    }
    return getGameLogo(game);
  };

  const fetchGames = useCallback(async () => {
    try {
      const res = await fetch(`${apiUrl}/games`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const raw = json.data || json;
        const apiGames: Game[] = Array.isArray(raw) ? raw : [];
        if (apiGames.length > 0) {
          setGames(apiGames);
          return apiGames;
        }
      }
      setGames(DEFAULT_GAMES);
      return DEFAULT_GAMES;
    } catch {
      setGames(DEFAULT_GAMES);
      return DEFAULT_GAMES;
    } finally {
      setLoading(false);
    }
  }, [apiUrl]);

  const openGameProducts = useCallback(async (game: Game) => {
    setSelectedGame(game);
    setSelectedProduct(null);
    setActiveOrderId(null);
    setProductSearch('');
    setProductFetchError(null);
    setProductsLoading(true);

    try {
      const res = await fetch(`${apiUrl}/games/${game.code}/products`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const data = json.data || json;
        setProducts(Array.isArray(data) ? data : []);
      } else {
        throw new Error('Failed to load products');
      }
    } catch (err: any) {
      console.warn('Fallback products activated for', game.code);
      if (game.code === 'mobile-legends') {
        setProducts([
          { id: 'p-1', code: 'mlbb-86', name: '86 Diamonds', price: 1.45, currency: 'USD', status: 'AVAILABLE', providerPrice: 1.30 },
          { id: 'p-2', code: 'mlbb-257', name: '257 Diamonds', price: 4.20, currency: 'USD', status: 'AVAILABLE', providerPrice: 3.80 },
          { id: 'p-3', code: 'mlbb-706', name: '706 Diamonds', price: 11.00, currency: 'USD', status: 'AVAILABLE', providerPrice: 10.20 },
          { id: 'p-4', code: 'mlbb-pass', name: 'Weekly Diamond Pass', price: 2.00, currency: 'USD', status: 'AVAILABLE', providerPrice: 1.80 },
          { id: 'p-5', code: 'mlbb-twilight', name: 'Twilight Pass', price: 9.20, currency: 'USD', status: 'AVAILABLE', providerPrice: 8.50 },
        ]);
      } else if (game.code === 'free-fire') {
        setProducts([
          { id: 'p-1', code: 'ff-100', name: '100 Diamonds', price: 0.90, currency: 'USD', status: 'AVAILABLE', providerPrice: 0.89 },
          { id: 'p-2', code: 'ff-310', name: '310 Diamonds', price: 2.80, currency: 'USD', status: 'AVAILABLE', providerPrice: 2.70 },
          { id: 'p-3', code: 'ff-520', name: '520 Diamonds', price: 4.70, currency: 'USD', status: 'AVAILABLE', providerPrice: 4.50 },
          { id: 'p-4', code: 'ff-1060', name: '1060 Diamonds', price: 9.50, currency: 'USD', status: 'AVAILABLE', providerPrice: 8.90 },
        ]);
      } else {
        setProductFetchError('មិនអាចទាញយកទិន្នន័យទំនិញបានទេ (Network error)');
      }
    } finally {
      setProductsLoading(false);
    }
  }, [apiUrl]);

  // Initial fetch and auto-selection if ?game= is in URL
  useEffect(() => {
    fetchGames().then((loadedGames) => {
      const initialGameCode = searchParams?.get('game');
      if (initialGameCode) {
        const found = loadedGames.find(
          (g) => g.code.toLowerCase() === initialGameCode.toLowerCase(),
        );
        if (found) {
          openGameProducts(found);
        }
      }
    });
  }, [fetchGames, searchParams, openGameProducts]);

  // Copy SKU to clipboard
  const handleCopySku = (e: React.MouseEvent, code: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(code);
    setCopiedSku(code);
    triggerToast(`Copied SKU: ${code}`);
    setTimeout(() => setCopiedSku(null), 2000);
  };

  // Expand card into Order Form State
  const handleOpenOrderForm = (item: Product) => {
    const isCodeGame = selectedGame?.code === 'roblox' || selectedGame?.providerGameCode === 'robux';
    if (!isCodeGame && !playerId.trim()) {
      triggerToast(`សូមបញ្ចូល ${selectedGame?.playerIdLabel || 'Player ID'} និងពិនិត្យឈ្មោះជាមុនសិន!`);
      idSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      playerIdInputRef.current?.focus();
      return;
    }
    if (!isCodeGame && selectedGame?.requiresServerId && !serverId.trim()) {
      triggerToast(`សូមបញ្ចូល ${selectedGame?.serverIdLabel || 'Zone ID / Server'} ជាមុនសិន!`);
      idSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      serverIdInputRef.current?.focus();
      return;
    }
    if (activeOrderId === item.id) {
      setActiveOrderId(null);
      return;
    }
    setActiveOrderId(item.id);
    setOrderError(null);
  };

  // Verify Player ID via backend check-id endpoint
  const handleVerifyPlayerId = async () => {
    const isCodeGame = selectedGame?.code === 'roblox' || selectedGame?.providerGameCode === 'robux';
    if (isCodeGame) {
      setVerifiedUsername('Robux Redeem Code (មិនត្រូវការ Check ID ឡើយ)');
      return;
    }

    if (!selectedGame || !playerId.trim()) {
      setVerifyError(`សូមបញ្ចូល ${selectedGame?.playerIdLabel || 'Player ID'}`);
      playerIdInputRef.current?.focus();
      return;
    }

    if (selectedGame.requiresServerId && !serverId.trim()) {
      setVerifyError(`សូមបញ្ចូល ${selectedGame.serverIdLabel || 'Zone ID / Server'}`);
      serverIdInputRef.current?.focus();
      return;
    }

    setVerifyingId(true);
    setVerifyError(null);
    setVerifiedUsername(null);

    const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);
    try {
      const res = await fetch(`${apiUrl}/games/check-id`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          game: selectedGame.code,
          userid: playerId.trim(),
          serverid: serverId.trim() || undefined,
        }),
      });

      const json = await res.json();
      const checkData = json.data || json;
      if (res.ok && (checkData.valid || json.success)) {
        const username = checkData.username || checkData.name || 'Verified Player';
        setVerifiedUsername(username);
        triggerToast(`✅ ផ្ទៀងផ្ទាត់ជោគជ័យ៖ ${username}`);
      } else {
        setVerifyError(checkData.message || json.message || 'Player ID រកមិនឃើញ ឬមិនត្រឹមត្រូវ');
      }
    } catch {
      setVerifyError('មិនអាចផ្ទៀងផ្ទាត់ Player ID បានទេ (Connection failed)');
    } finally {
      setVerifyingId(false);
    }
  };

  // Place Top-up Order with real-time balance deduction and rollback on failure
  const handleConfirmOrder = async (item: Product) => {
    if (!user || !selectedGame) {
      router.push('/login');
      return;
    }

    const isCodeGame = selectedGame?.code === 'roblox' || selectedGame?.providerGameCode === 'robux';

    if (!isCodeGame && !playerId.trim()) {
      setOrderError(`សូមបញ្ចូល ${selectedGame.playerIdLabel || 'Player ID'}`);
      return;
    }

    if (!isCodeGame && selectedGame.requiresServerId && !serverId.trim()) {
      setOrderError(`សូមបញ្ចូល ${selectedGame.serverIdLabel || 'Zone ID / Server'}`);
      return;
    }

    const currentBalance = parseFloat(reseller?.balance || '0');
    const itemPrice = parseFloat(item.price.toString());

    if (currentBalance < itemPrice) {
      setOrderError('សមតុល្យមិនគ្រប់គ្រាន់ សូមបញ្ចូលប្រាក់បន្ថែម');
      return;
    }

    setSubmittingOrder(true);
    setOrderError(null);

    // 1. Optimistic Balance Update in Navbar & Client State
    const optimisticNewBalance = Math.max(0, currentBalance - itemPrice);
    updateLocalProfile({}, { balance: optimisticNewBalance.toFixed(4) });

    const authToken = token || localStorage.getItem('sakura_token');

    try {
      const res = await fetch(`${apiUrl}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          game: selectedGame.code,
          product: item.code,
          player_id: playerId.trim() || 'REDEEM-CODE',
          server_id: serverId.trim() || undefined,
          reseller_order_id: `WEB-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        // Rollback balance on failure
        updateLocalProfile({}, { balance: currentBalance.toFixed(4) });
        const errMsg =
          data.error?.message ||
          data.message ||
          'ការបញ្ជាទិញបរាជ័យ សូមពិនិត្យមើល Player ID ឬសមតុល្យ';
        setOrderError(errMsg);
        return;
      }

      // Success Flash & Notification
      setOrderSuccessId(item.id);
      const placedOrder = data.data || data;
      triggerToast(`✅ Order Placed! #${placedOrder.order_id || placedOrder.orderNumber || ''}`);

      // Sync confirmed balance from server in background
      refreshProfile();

      // Collapse card after success
      setTimeout(() => {
        setOrderSuccessId(null);
        setActiveOrderId(null);
      }, 1600);
    } catch (err: any) {
      // Network rollback
      updateLocalProfile({}, { balance: currentBalance.toFixed(4) });
      setOrderError(err.message || 'បញ្ហាតភ្ជាប់បណ្ដាញ (Network Error)');
    } finally {
      setSubmittingOrder(false);
    }
  };

  // Trigger Topup Now from Sticky Bottom Bar
  const handleTopupNow = async () => {
    if (!user) {
      router.push('/login');
      return;
    }

    if (!selectedProduct) {
      triggerToast('សូមចុចជ្រើសរើសកញ្ចប់ទំនិញជាមុនសិន! (Please select a package)');
      return;
    }

    const isCodeGame = selectedGame?.code === 'roblox' || selectedGame?.providerGameCode === 'robux';

    if (!isCodeGame && !playerId.trim()) {
      triggerToast(`សូមបញ្ចូល ${selectedGame?.playerIdLabel || 'Player ID'} និងពិនិត្យឈ្មោះជាមុនសិន!`);
      idSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      playerIdInputRef.current?.focus();
      return;
    }

    if (!isCodeGame && selectedGame?.requiresServerId && !serverId.trim()) {
      triggerToast(`សូមបញ្ចូល ${selectedGame?.serverIdLabel || 'Zone ID / Server'}!`);
      idSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      serverIdInputRef.current?.focus();
      return;
    }

    const currentBalance = parseFloat(reseller?.balance || '0');
    const itemPrice = parseFloat(selectedProduct.price.toString());

    if (currentBalance < itemPrice) {
      triggerToast('សមតុល្យមិនគ្រប់គ្រាន់ សូមបញ្ចូលប្រាក់ KHQR បន្ថែម!');
      router.push('/funding');
      return;
    }

    await handleConfirmOrder(selectedProduct);
  };

  // Filter products by search term
  const filteredProducts = useMemo(() => {
    if (!productSearch.trim()) return products;
    const term = productSearch.toLowerCase();
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.code.toLowerCase().includes(term),
    );
  }, [products, productSearch]);

  // Filter games by search term
  const filteredGames = useMemo(() => {
    if (!search.trim()) return games;
    const term = search.toLowerCase();
    return games.filter(
      (g) =>
        g.name.toLowerCase().includes(term) ||
        g.code.toLowerCase().includes(term),
    );
  }, [games, search]);

  const resellerBalance = parseFloat(reseller?.balance || '0');

  return (
    <AuthGuard redirectTo="/login">
      <div className="sakura-page-bg min-h-screen bg-[#FAF8FF] text-[#1E1B4B] selection:bg-purple-500/20 selection:text-[#7C3AED] pb-28 relative overflow-x-hidden">
        {/* Soft Ambient Pastel Gradient Mesh Blobs */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
          <div className="absolute -top-24 -left-20 w-[420px] h-[420px] rounded-full bg-[#F3E8FF]/70 blur-[100px]" />
          <div className="absolute top-[30%] -right-24 w-[380px] h-[380px] rounded-full bg-[#FCE7F3]/60 blur-[110px]" />
          <div className="absolute bottom-10 left-[15%] w-[440px] h-[440px] rounded-full bg-[#EDE9FE]/70 blur-[115px]" />
        </div>

        {/* Global Floating Toast */}
        {toastMessage && (
          <div className="fixed top-20 right-4 sm:right-8 z-[1000] flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#1E1B4B] text-white text-xs font-bold shadow-[0_10px_30px_rgba(124,58,237,0.3)] border border-purple-400/30 animate-in fade-in slide-in-from-top-2 duration-150">
            <Check className="w-4 h-4 text-[#10B981]" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Sticky Glass Navbar with Avatar, Balance Chip & Dropdown */}
        <Navigation pageTitle="បញ្ចូលហ្គេម (Top-up)" />

        <main className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-7 space-y-5 sm:space-y-6 relative z-10">
          {/* ============================================================== */}
          {/* VIEW 1: SELECTED GAME & PRODUCTS BENTO GRID                    */}
          {/* ============================================================== */}
          {selectedGame ? (
            <div className="space-y-4 sm:space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-200">
              {/* A. Top Action Navigation Bar */}
              <div className="flex items-center justify-start">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGame(null);
                    setActiveOrderId(null);
                  }}
                  className="sakura-card px-4 py-2.5 rounded-2xl bg-white/80 hover:bg-[#F5F3FF] border border-purple-200/80 hover:border-purple-300 text-[#1E1B4B] sakura-text-main hover:text-[#7C3AED] transition-all flex items-center gap-2 text-xs font-bold shadow-xs active:scale-95 group"
                >
                  <ArrowLeft className="w-4 h-4 text-[#7C3AED] group-hover:-translate-x-0.5 transition-transform" />
                  <span>← ត្រឡប់ទៅវិញ (Back)</span>
                </button>
              </div>

              {/* B. Game Info Hero Bento Card (Glass Card) */}
              <div className="sakura-card bg-white/80 backdrop-blur-xl border border-purple-200/70 rounded-[24px] sm:rounded-[28px] p-4 sm:p-5 shadow-[0_10px_35px_-10px_rgba(124,58,237,0.1),inset_0_1px_0_rgba(255,255,255,0.9)] flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5 relative overflow-hidden">
                <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-gradient-to-br from-[#EDE9FE]/70 via-[#F5F3FF]/30 to-transparent blur-2xl pointer-events-none" />

                {/* Game Logo with Glowing Border */}
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-[20px] p-[2.5px] bg-gradient-to-tr from-[#7C3AED] via-[#A78BFA] to-[#C084FC] shadow-md shadow-purple-500/25 shrink-0 mx-auto sm:mx-0">
                  <div className="w-full h-full bg-[#FAF8FF] rounded-[17.5px] flex items-center justify-center p-1 overflow-hidden">
                    <img
                      src={getGameLogo(selectedGame)}
                      alt={selectedGame.name}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src =
                          GAME_LOGOS[selectedGame.code] || '/games/mlbb.svg';
                      }}
                      className="w-full h-full object-cover rounded-[14px]"
                    />
                  </div>
                </div>

                {/* Game Title, SKU & Requirements Pills */}
                <div className="min-w-0 flex-1 text-center sm:text-left relative">
                  <h1 className="text-lg sm:text-2xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight truncate">
                    {selectedGame.name}
                  </h1>

                  <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap text-xs text-[#64748B] sakura-text-muted mt-1.5">
                    <span className="font-mono text-[#7C3AED] font-extrabold bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-200/80">
                      {selectedGame.code}
                    </span>

                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#10B981] border border-emerald-200/80 font-bold">
                      <Package className="w-3.5 h-3.5" />
                      <span className="font-num">{products.length} ផលិតផល (Items)</span>
                    </span>

                    {selectedGame.code === 'roblox' || selectedGame.providerGameCode === 'robux' ? (
                      <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                        🎁 កូដ Redeem Card ស្វ័យប្រវត្តិ
                      </span>
                    ) : selectedGame.requiresServerId ? (
                      <span className="text-[11px] font-bold text-[#7C3AED] bg-purple-100/60 px-2.5 py-0.5 rounded-full border border-purple-200">
                        🆔 ត្រូវការ Server / Zone ID
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-[#64748B] bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                        🆔 ត្រូវការតែ Player ID
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#64748B] sakura-text-muted mt-1.5 hidden sm:block">
                    បញ្ចូលប្រាក់ហ្គេមស្វ័យប្រវត្តិកាត់ចេញពីកាតាបប្រាក់ (Instant automated game top-up)
                  </p>
                </div>
              </div>

              {/* C. Account ID & Check ID Section (កន្លែងដាក់ ID and Check ID) */}
              <section
                ref={idSectionRef}
                aria-label="Player ID and Check ID"
                className="sakura-card bg-white/95 backdrop-blur-xl border border-purple-200/80 rounded-[24px] p-4 sm:p-5 shadow-[0_8px_30px_rgba(124,58,237,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] space-y-3.5 relative overflow-hidden transition-all duration-300"
              >
                {/* Decorative Soft Pastel Aura */}
                <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full bg-gradient-to-br from-purple-200/50 via-violet-100/30 to-transparent blur-2xl pointer-events-none" />

                {/* Header row */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#7C3AED] animate-pulse" />
                    <h2 className="text-xs sm:text-sm font-extrabold text-[#1E1B4B] sakura-text-main uppercase tracking-wider">
                      ១. ដាក់ ID & ពិនិត្យឈ្មោះ (ENTER & CHECK ID)
                    </h2>
                  </div>
                  <span className="text-[11px] font-bold text-[#7C3AED] bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-200/70 flex items-center gap-1.5 shadow-sm">
                    <Gamepad2 className="w-3.5 h-3.5" />
                    <span>{selectedGame.name}</span>
                  </span>
                </div>

                {/* ID Inputs Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3 items-end">
                  {/* Player ID Input */}
                  <div className={selectedGame.requiresServerId ? 'sm:col-span-5 space-y-1' : 'sm:col-span-8 space-y-1'}>
                    <label
                      htmlFor="main-player-id"
                      className="text-[11px] font-bold text-[#64748B] sakura-text-muted flex items-center gap-1.5"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-[#7C3AED]" />
                      <span>{selectedGame.playerIdLabel || 'Player ID / UID'}</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        ref={playerIdInputRef}
                        id="main-player-id"
                        type="text"
                        placeholder={`បញ្ចូល ${selectedGame.playerIdLabel || 'Player ID'} (e.g. 7529178137)`}
                        value={playerId}
                        onChange={(e) => {
                          setPlayerId(e.target.value);
                          setVerifiedUsername(null);
                          setVerifyError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleVerifyPlayerId();
                          }
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8FF] border border-purple-200/80 text-xs sm:text-sm font-mono font-bold text-[#1E1B4B] placeholder-[#94A3B8] focus:outline-none focus:border-[#7C3AED] focus:bg-white transition shadow-sm min-h-[44px]"
                      />
                      {playerId && (
                        <button
                          type="button"
                          onClick={() => {
                            setPlayerId('');
                            setVerifiedUsername(null);
                            setVerifyError(null);
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#7C3AED]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Server / Zone ID Input (for MLBB, Genshin, etc.) */}
                  {selectedGame.requiresServerId && (
                    <div className="sm:col-span-3 space-y-1">
                      <label
                        htmlFor="main-server-id"
                        className="text-[11px] font-bold text-[#64748B] sakura-text-muted flex items-center gap-1.5"
                      >
                        <Layers className="w-3.5 h-3.5 text-[#7C3AED]" />
                        <span>{selectedGame.serverIdLabel || 'Zone ID / Server'}</span>
                        <span className="text-rose-500">*</span>
                      </label>
                      <input
                        ref={serverIdInputRef}
                        id="main-server-id"
                        type="text"
                        placeholder="e.g. 2104"
                        value={serverId}
                        onChange={(e) => {
                          setServerId(e.target.value);
                          setVerifiedUsername(null);
                          setVerifyError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleVerifyPlayerId();
                          }
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8FF] border border-purple-200/80 text-xs sm:text-sm font-mono font-bold text-[#1E1B4B] placeholder-[#94A3B8] focus:outline-none focus:border-[#7C3AED] focus:bg-white transition shadow-sm min-h-[44px]"
                      />
                    </div>
                  )}

                  {/* Check ID Button */}
                  <div className={selectedGame.requiresServerId ? 'sm:col-span-4' : 'sm:col-span-4'}>
                    <button
                      type="button"
                      onClick={handleVerifyPlayerId}
                      disabled={verifyingId || !playerId.trim()}
                      className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#A78BFA] hover:from-[#6D28D9] hover:to-[#7C3AED] text-white font-extrabold text-xs sm:text-sm shadow-md shadow-purple-500/25 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px]"
                    >
                      {verifyingId ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>កំពុងពិនិត្យ...</span>
                        </>
                      ) : (
                        <>
                          <UserCheck className="w-4 h-4" />
                          <span>ពិនិត្យ ID (Check ID)</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Verification Feedback Banner */}
                {verifiedUsername && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="p-3 rounded-2xl bg-emerald-50/90 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between gap-3 shadow-sm animate-in fade-in"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center text-[#10B981] shrink-0 shadow-sm">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[#64748B] font-semibold text-[11px] block sm:inline mr-1">
                          ឈ្មោះក្នុងហ្គេម (In-game Name)៖
                        </span>
                        <span className="text-emerald-700 font-extrabold text-xs sm:text-sm font-mono truncate">
                          {verifiedUsername}
                        </span>
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-500 text-white shadow-sm flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      <span>ត្រឹមត្រូវ</span>
                    </span>
                  </div>
                )}

                {verifyError && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="p-3 rounded-2xl bg-rose-50/90 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2 animate-in fade-in"
                  >
                    <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                    <span>{verifyError}</span>
                  </div>
                )}
              </section>

              {/* D. Step 2: ជ្រើសរើសកញ្ចប់ទំនិញ (SELECT PACKAGE) Toolbar & Search */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#10B981] animate-pulse" />
                  <h2 className="text-xs sm:text-sm font-extrabold text-[#1E1B4B] sakura-text-main uppercase tracking-wider">
                    ២. ជ្រើសរើសកញ្ចប់ទំនិញ (SELECT PACKAGE)
                  </h2>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#7C3AED] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="ស្វែងរកកញ្ចប់ (Search item)..."
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 rounded-xl bg-white/80 border border-purple-200/80 text-xs text-[#1E1B4B] placeholder-[#94A3B8] focus:outline-none focus:border-[#7C3AED] focus:bg-white transition shadow-sm min-h-[40px]"
                  />
                  {productSearch && (
                    <button
                      type="button"
                      onClick={() => setProductSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#7C3AED]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* D. Products 2-Column Bento Grid */}
              {productsLoading ? (
                /* Shimmer Loading Skeletons (8 compact cards) */
                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5 lg:gap-4 pb-32 sm:pb-36">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div
                      key={i}
                      className="sakura-card rounded-2xl bg-white/70 border border-purple-200/50 p-2.5 sm:p-3 space-y-2 animate-pulse shadow-xs"
                    >
                      <div className="w-full h-20 sm:h-24 rounded-xl bg-purple-100/50" />
                      <div className="h-3.5 w-3/4 rounded-md bg-purple-100/60" />
                      <div className="h-3 w-1/2 rounded-md bg-purple-100/40" />
                      <div className="h-4 w-14 rounded-md bg-emerald-100/60" />
                    </div>
                  ))}
                </div>
              ) : productFetchError ? (
                /* Error State */
                <div className="sakura-card p-10 text-center bg-white/85 backdrop-blur-xl border border-rose-200 rounded-[24px] space-y-3 max-w-md mx-auto shadow-sm">
                  <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto text-rose-500">
                    <AlertTriangle className="w-7 h-7" />
                  </div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#1E1B4B]">
                    មានបញ្ហាក្នុងការទាញយកកញ្ចប់ទំនិញ
                  </h3>
                  <p className="text-xs text-rose-600 leading-relaxed">{productFetchError}</p>
                  <button
                    type="button"
                    onClick={() => openGameProducts(selectedGame)}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 text-white text-xs font-bold transition shadow-md"
                  >
                    <RefreshCw className="w-3.5 h-3.5 inline mr-1" />
                    <span>ព្យាយាមម្តងទៀត (Retry)</span>
                  </button>
                </div>
              ) : filteredProducts.length > 0 ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5 lg:gap-4 pb-32 sm:pb-36">
                    {filteredProducts.map((item) => {
                      const isSelected = selectedProduct?.id === item.id;
                      const isSuccess = orderSuccessId === item.id;
                      const itemPrice = parseFloat(item.price.toString());

                      return (
                        <article
                          key={item.id}
                          aria-label={item.name}
                          onClick={() => setSelectedProduct(item)}
                          className={`sakura-card relative rounded-2xl backdrop-blur-xl border transition-all duration-200 p-2.5 sm:p-3 space-y-2 cursor-pointer select-none overflow-hidden ${
                            isSelected
                              ? 'bg-gradient-to-b from-[#F5F3FF] via-white to-purple-50/50 border-[#7C3AED] ring-2 ring-[#7C3AED] shadow-[0_8px_24px_rgba(124,58,237,0.16)] scale-[1.015]'
                              : isSuccess
                              ? 'border-emerald-500 ring-2 ring-emerald-300 bg-emerald-50/40 shadow-sm'
                              : 'bg-white/90 border-purple-200/70 hover:border-purple-300 hover:shadow-md hover:-translate-y-0.5'
                          }`}
                        >
                          {/* Minimal Selection Checkmark Icon Indicator (No Text) */}
                          {isSelected && (
                            <div className="absolute top-2 right-2 z-10 w-5 h-5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#8B5CF6] text-white flex items-center justify-center shadow-xs animate-in fade-in zoom-in-75">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </div>
                          )}

                          {/* Compact Product Image */}
                          <div
                            className={`w-full h-20 sm:h-24 rounded-xl border flex items-center justify-center p-1.5 overflow-hidden relative transition-colors ${
                              isSelected
                                ? 'bg-purple-100/50 border-purple-200'
                                : 'bg-gradient-to-br from-purple-50/70 via-white to-purple-50/30 border-purple-100'
                            }`}
                          >
                            <img
                              src={getProductImage(item, selectedGame)}
                              alt={item.name}
                              loading="lazy"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = getGameLogo(selectedGame);
                              }}
                              className="w-full h-full object-contain transition-transform duration-200 hover:scale-105"
                            />
                            {/* Status chip if not available */}
                            {item.status && item.status !== 'AVAILABLE' && (
                              <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-700 text-[8px] font-extrabold uppercase">
                                {item.status}
                              </span>
                            )}
                          </div>

                          {/* Product Details: Name, Code (SKU) & Price */}
                          <div className="space-y-1">
                            {/* 1. Product Name */}
                            <h3 className="font-extrabold text-xs sm:text-sm text-[#1E1B4B] sakura-text-main line-clamp-1 leading-snug">
                              {item.name}
                            </h3>

                            {/* 2. Product Code (SKU) with Copy */}
                            <div className="flex items-center justify-between gap-1">
                              <button
                                type="button"
                                onClick={(e) => handleCopySku(e, item.code)}
                                aria-label="Copy SKU"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-purple-50 hover:bg-purple-100/80 border border-purple-200/70 text-[10px] font-mono font-bold text-[#7C3AED] transition active:scale-95"
                                title="Click to copy SKU"
                              >
                                <span className="truncate max-w-[90px] sm:max-w-[120px]">
                                  {item.code}
                                </span>
                                {copiedSku === item.code ? (
                                  <Check className="w-2.5 h-2.5 text-[#10B981] shrink-0" />
                                ) : (
                                  <Copy className="w-2.5 h-2.5 text-purple-400 shrink-0" />
                                )}
                              </button>
                            </div>

                            {/* 3. Price */}
                            <div className="flex items-baseline gap-1 pt-0.5">
                              <span className="font-num text-sm sm:text-base font-black text-[#10B981] tracking-tight">
                                ${itemPrice.toFixed(2)}
                              </span>
                              <span className="text-[10px] font-bold text-[#64748B] uppercase">
                                {item.currency || 'USD'}
                              </span>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {/* Sticky / Fixed Bottom Action Bar: "Topup now" */}
                  <aside
                    aria-label="Quick Top-up Action Bar"
                    style={{
                      position: 'fixed',
                      left: 0,
                      right: 0,
                      zIndex: 950,
                      bottom: user && user.role !== 'ADMIN' ? '68px' : '0px',
                    }}
                    className="sakura-card bg-white/95 backdrop-blur-2xl border-t border-purple-200/90 shadow-[0_-8px_32px_rgba(124,58,237,0.14)] transition-all duration-300"
                  >
                    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 sm:py-3">
                      <div className="flex items-center justify-between gap-2.5 sm:gap-4">
                        {/* Left: Selected Package & Target Info */}
                        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                          {selectedProduct ? (
                            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                              {/* Product Thumbnail */}
                              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-purple-50/90 border border-purple-200/80 p-1 shrink-0 flex items-center justify-center overflow-hidden shadow-xs">
                                <img
                                  src={getProductImage(selectedProduct, selectedGame)}
                                  alt={selectedProduct.name}
                                  className="w-full h-full object-contain"
                                />
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-baseline gap-1.5 min-w-0">
                                  <span className="font-num text-sm sm:text-base font-black text-[#10B981] leading-none shrink-0">
                                    ${parseFloat(selectedProduct.price.toString()).toFixed(2)}
                                  </span>
                                  <span className="font-extrabold text-xs text-[#1E1B4B] sakura-text-main truncate max-w-[110px] sm:max-w-[180px]">
                                    {selectedProduct.name}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-[#64748B] font-medium mt-0.5 truncate">
                                  {verifiedUsername ? (
                                    <span className="text-[#10B981] font-bold bg-emerald-50 px-1 rounded border border-emerald-200/60 truncate max-w-[95px] sm:max-w-[140px]">
                                      ✓ {verifiedUsername}
                                    </span>
                                  ) : playerId ? (
                                    <span className="text-[#1E1B4B] font-semibold truncate max-w-[90px] sm:max-w-[130px]">
                                      ID: {playerId}
                                    </span>
                                  ) : (
                                    <span className="text-amber-600 font-bold bg-amber-50 px-1 rounded border border-amber-200/70">
                                      ⚠️ មិនទាន់ដាក់ ID
                                    </span>
                                  )}
                                  <span className="text-purple-300">•</span>
                                  <span className="font-num text-slate-500 truncate">
                                    កាបូប: ${resellerBalance.toFixed(2)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-purple-100/70 border border-purple-200/80 flex items-center justify-center text-[#7C3AED] shrink-0 shadow-xs">
                                <Package className="w-4 h-4 sm:w-5 sm:h-5" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-extrabold text-[#1E1B4B] sakura-text-main truncate leading-tight">
                                  <span>សូមជ្រើសរើសកញ្ចប់</span>
                                  <span className="hidden sm:inline text-[#64748B] text-[11px] font-semibold ml-1">
                                    (Select Package)
                                  </span>
                                </p>
                                <p className="text-[10px] sm:text-[11px] text-[#64748B] sakura-text-muted font-medium flex items-center gap-1 mt-0.5 truncate">
                                  <span>សមតុល្យ៖</span>
                                  <span className="font-num font-extrabold text-[#7C3AED]">
                                    ${resellerBalance.toFixed(2)} USD
                                  </span>
                                </p>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Right: Top-up Now Button */}
                        <div className="flex items-center shrink-0">
                          <button
                            type="button"
                            onClick={handleTopupNow}
                            disabled={submittingOrder}
                            className={`h-10 sm:h-11 px-3.5 sm:px-6 rounded-xl sm:rounded-2xl font-black text-xs sm:text-sm shadow-md transition-all duration-200 flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${
                              selectedProduct && resellerBalance < parseFloat(selectedProduct.price.toString())
                                ? 'bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-600 hover:to-rose-600 text-white shadow-amber-500/20'
                                : 'bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#A78BFA] hover:from-[#6D28D9] hover:via-[#7C3AED] hover:to-[#9333EA] text-white shadow-purple-500/25'
                            }`}
                          >
                            {submittingOrder ? (
                              <>
                                <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin shrink-0" />
                                <span>កំពុងបញ្ចូល...</span>
                              </>
                            ) : selectedProduct && resellerBalance < parseFloat(selectedProduct.price.toString()) ? (
                              <>
                                <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-amber-200" />
                                <span className="sm:hidden">ខ្វះលុយ +KHQR</span>
                                <span className="hidden sm:inline">សមតុល្យមិនគ្រប់ +KHQR</span>
                              </>
                            ) : (
                              <>
                                <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-yellow-300 fill-yellow-300 shrink-0" />
                                <span className="sm:hidden">បញ្ចូលឥឡូវ</span>
                                <span className="hidden sm:inline">Topup now (បញ្ចូលឥឡូវ)</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </aside>
                </>
              ) : (
                /* Empty Product List State */
                <div className="sakura-card p-12 text-center bg-white/80 backdrop-blur-xl border border-purple-200/70 rounded-[24px] space-y-3.5 max-w-md mx-auto shadow-sm">
                  <div className="w-16 h-16 rounded-2xl bg-purple-50 border border-purple-200 flex items-center justify-center mx-auto text-[#7C3AED]">
                    <Package className="w-8 h-8 text-purple-400" />
                  </div>
                  <h3 className="text-base font-extrabold text-[#1E1B4B] sakura-text-main">
                    មិនមានផលិតផលសម្រាប់ហ្គេមនេះនៅឡើយទេ
                  </h3>
                  <p className="text-xs text-[#64748B] sakura-text-muted">
                    No products are currently available for this game. Please check back later.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedGame(null)}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-violet-600 hover:from-purple-600 hover:to-violet-700 text-white text-xs font-bold transition shadow-md shadow-purple-500/20"
                  >
                    ← ត្រឡប់ទៅបញ្ជីហ្គេម (Back to Games)
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* ============================================================== */
            /* VIEW 2: GAME CATALOG BENTO GRID (Catalog Selection)           */
            /* ============================================================== */
            <div className="space-y-5 sm:space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-200">
              {/* Top Header Card with Search */}
              <div className="sakura-card bg-white/85 backdrop-blur-xl border border-purple-200/70 rounded-[24px] sm:rounded-[28px] p-5 sm:p-6 shadow-[0_10px_35px_-10px_rgba(124,58,237,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
                <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-gradient-to-br from-[#EDE9FE]/70 via-[#F5F3FF]/30 to-transparent blur-2xl pointer-events-none" />

                <div className="flex items-center gap-3.5 relative">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-[16px] bg-gradient-to-tr from-[#7C3AED] to-[#A78BFA] flex items-center justify-center text-white shadow-[0_6px_18px_-4px_rgba(124,58,237,0.35)] shrink-0">
                    <Gamepad2 className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#1E1B4B] sakura-text-main">
                        បញ្ជីហ្គេម (Game Catalog)
                      </h1>
                      <span className="font-num text-xs px-2.5 py-0.5 rounded-full bg-[#F5F3FF] text-[#7C3AED] border border-[#DDD6FE] font-extrabold">
                        {games.length} Games
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] sakura-text-muted mt-1">
                      ជ្រើសរើសហ្គេមណាមួយ ដើម្បីពិនិត្យមើលកញ្ចប់តម្លៃ និងបញ្ជាទិញ (Click to view products)
                    </p>
                  </div>
                </div>

                {/* Clean Soft Lavender Search Input */}
                <div className="relative w-full sm:w-72 z-10">
                  <Search className="w-4 h-4 text-[#7C3AED] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="ស្វែងរកឈ្មោះហ្គេម (Search game)..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-white/80 border border-purple-200/80 text-xs font-medium text-[#1E1B4B] placeholder-[#94A3B8] focus:outline-none focus:border-[#7C3AED] focus:bg-white transition shadow-sm"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#7C3AED]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Bento Grid of Games */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-5">
                {filteredGames.map((game) => {
                  const logo = getGameLogo(game);

                  return (
                    <div
                      key={game.id}
                      onClick={() => openGameProducts(game)}
                      className="sakura-card bg-white/85 hover:bg-gradient-to-b hover:from-white hover:to-[#F5F3FF]/70 border border-purple-200/70 hover:border-purple-400/80 rounded-[22px] sm:rounded-[24px] p-4 sm:p-5 flex flex-col items-center text-center cursor-pointer transition-all duration-200 hover:-translate-y-1 shadow-[0_8px_28px_-8px_rgba(30,27,75,0.06),inset_0_1px_0_rgba(255,255,255,0.9)] hover:shadow-[0_16px_36px_-8px_rgba(124,58,237,0.16)] group select-none"
                    >
                      {/* Game Logo Frame */}
                      <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-[22px] p-[2.5px] bg-gradient-to-tr from-[#7C3AED]/25 via-[#A78BFA]/30 to-[#C084FC]/30 group-hover:from-[#7C3AED] group-hover:via-[#A78BFA] group-hover:to-[#C084FC] transition-all duration-300 shadow-[0_8px_20px_-6px_rgba(124,58,237,0.18)] mb-3.5">
                        <div className="w-full h-full rounded-[19.5px] bg-[#FAF8FF] flex items-center justify-center p-1 overflow-hidden">
                          <img
                            src={logo}
                            alt={game.name}
                            onError={(e) => {
                              (e.target as HTMLImageElement).src =
                                GAME_LOGOS[game.code] || '/games/mlbb.svg';
                            }}
                            className="w-full h-full object-cover rounded-[16px] group-hover:scale-105 transition-transform duration-200"
                          />
                        </div>
                      </div>

                      {/* Game Name */}
                      <h3 className="font-extrabold text-xs sm:text-sm text-[#1E1B4B] sakura-text-main group-hover:text-[#7C3AED] transition-colors line-clamp-2 leading-snug">
                        {game.name}
                      </h3>

                      {/* Package Count / Status Badge */}
                      <div className="flex items-center justify-center mt-2.5">
                        {game.status === 'MAINTENANCE' ? (
                          <span className="text-[10px] font-extrabold text-[#F59E0B] bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200/80">
                            MAINTENANCE
                          </span>
                        ) : (
                          <span className="font-num text-[10px] font-extrabold text-[#10B981] bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/80">
                            {game.productCount || 0} កញ្ចប់
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Empty Search State */}
              {filteredGames.length === 0 && (
                <div className="sakura-card p-12 text-center bg-white/85 border border-purple-200/70 rounded-[24px] space-y-3 shadow-sm max-w-md mx-auto">
                  <div className="w-12 h-12 rounded-2xl bg-[#F5F3FF] border border-purple-200 flex items-center justify-center mx-auto text-[#7C3AED]">
                    <Search className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-extrabold text-[#1E1B4B] sakura-text-main">
                    រកមិនឃើញហ្គេមនេះទេ
                  </h3>
                  <p className="text-xs text-[#64748B] sakura-text-muted">
                    សូមសាកល្បងវាយឈ្មោះហ្គេមផ្សេងទៀត។
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] text-white text-xs font-bold hover:from-[#6D28D9] hover:to-[#8B5CF6] transition shadow-sm"
                  >
                    បង្ហាញហ្គេមទាំងអស់
                  </button>
                </div>
              )}
            </div>
          )}
        </main>
        <Footer />
      </div>
    </AuthGuard>
  );
}

export default function CategoriesPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8FF] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-purple-300 border-t-purple-600 animate-spin" />
        </div>
      }
    >
      <CategoriesContent />
    </React.Suspense>
  );
}
