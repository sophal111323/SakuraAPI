'use client';

import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'next/navigation';
import Navigation from '@/components/Navigation';
import AuthGuard from '@/components/AuthGuard';
import { useAuth } from '@/context/AuthContext';
import {
  Gem,
  Plus,
  Search,
  RefreshCw,
  Edit,
  Trash2,
  Upload,
  CheckCircle2,
  AlertCircle,
  X,
  Zap,
  Image as ImageIcon,
  Loader2,
  Copy,
  Check,
  Filter,
} from 'lucide-react';

interface ProviderRoute {
  provider: 'FROZENYUKI' | 'JLA' | 'SORATOPUP_PARTNER';
  gameCode: string;
  productCode: string;
}

interface ProductItem {
  id: string;
  gameId?: string;
  code: string;
  name: string;
  iconUrl?: string | null;
  provider?: string | null;
  providerPrice: string | number;
  resellerPrice: string | number;
  status: 'AVAILABLE' | 'OUT_OF_STOCK' | 'DISABLED';
  providerGameCode?: string | null;
  providerProductId?: string | null;
  providerRoutes?: ProviderRoute[] | null;
  slot?: number | null;
  createdAt: string;
}

interface GameItem {
  id: string;
  code: string;
  name: string;
  provider?: string | null;
  providerGameCode?: string | null;
  products?: ProductItem[];
}

interface FlatProduct extends ProductItem {
  gameId: string;
  gameName: string;
  gameCode: string;
  gameProvider: string;
}

function AdminProductsContent() {
  const { token } = useAuth();
  const searchParams = useSearchParams();
  const initialGameParam = searchParams.get('game') || 'ALL';

  const [games, setGames] = useState<GameItem[]>([]);
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedGameId, setSelectedGameId] = useState<string>(initialGameParam);
  const [selectedSlot, setSelectedSlot] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FlatProduct | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Add / Edit Product Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<FlatProduct | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    gameId: '',
    code: '',
    name: '',
    iconUrl: '',
    provider: 'FROZENYUKI' as 'FROZENYUKI' | 'JLA' | 'SORATOPUP_PARTNER',
    resellerPrice: '',
    providerPrice: '',
    providerGameCode: '',
    providerProductId: '',
    providerRoutes: [
      { provider: 'FROZENYUKI', gameCode: '', productCode: '' },
    ] as ProviderRoute[],
    slot: '1',
    status: 'AVAILABLE' as 'AVAILABLE' | 'OUT_OF_STOCK' | 'DISABLED',
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (initialGameParam && initialGameParam !== 'ALL') {
      setSelectedGameId(initialGameParam);
    }
  }, [initialGameParam]);

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  const getApiUrl = () => process.env.NEXT_PUBLIC_API_URL || 'https://sakuraapi.lol/api/v1';
  const getAuthToken = () =>
    token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

  const fetchGames = async () => {
    setLoading(true);
    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/games`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        const items = json.data || json;
        setGames(Array.isArray(items) ? items : []);
      }
    } catch {
      showFeedback('error', 'បរាជ័យក្នុងការទាញទិន្នន័យ Products');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGames();
  }, [token]);

  const allProducts: FlatProduct[] = useMemo(() => {
    const list: FlatProduct[] = [];
    for (const g of games) {
      for (const p of g.products || []) {
        list.push({
          ...p,
          gameId: g.id,
          gameName: g.name,
          gameCode: g.code,
          gameProvider: g.provider || 'FROZENYUKI',
        });
      }
    }
    return list;
  }, [games]);

  const availableSlots = useMemo(() => {
    const s = new Set<number>();
    for (const p of allProducts) {
      if (selectedGameId === 'ALL' || p.gameId === selectedGameId) {
        s.add(p.slot || 1);
      }
    }
    return Array.from(s).sort((a, b) => a - b);
  }, [allProducts, selectedGameId]);

  const filteredProducts = useMemo(() => {
    const q = search.toLowerCase().trim();
    return allProducts.filter((p) => {
      if (selectedGameId !== 'ALL' && p.gameId !== selectedGameId) return false;
      if (selectedSlot !== 'ALL' && String(p.slot || 1) !== selectedSlot) return false;
      if (q) {
        const matchName = p.name.toLowerCase().includes(q);
        const matchCode = p.code.toLowerCase().includes(q);
        const matchSup = (p.providerProductId || '').toLowerCase().includes(q);
        const matchGame = p.gameName.toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchSup && !matchGame) return false;
      }
      return true;
    });
  }, [allProducts, selectedGameId, selectedSlot, search]);

  const handleCopy = (val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedCode(val);
    setTimeout(() => setCopiedCode(null), 1500);
  };

  const openAddModal = () => {
    const defaultGame =
      (selectedGameId !== 'ALL' && games.find((g) => g.id === selectedGameId)) || games[0];
    const defaultProv = ((defaultGame?.provider as any) || 'FROZENYUKI') as ProviderRoute['provider'];
    setEditingProduct(null);
    setFormData({
      gameId: defaultGame?.id || '',
      code: '',
      name: '',
      iconUrl: '',
      provider: defaultProv,
      resellerPrice: '',
      providerPrice: '',
      providerGameCode: '',
      providerProductId: '',
      providerRoutes: [{ provider: defaultProv, gameCode: '', productCode: '' }],
      slot: '1',
      status: 'AVAILABLE',
    });
    setLogoPreview(null);
    setModalOpen(true);
  };

  const openEditModal = (p: FlatProduct) => {
    const fallbackProv = ((p.provider || p.gameProvider || 'FROZENYUKI') as ProviderRoute['provider']);
    const existingRoutes: ProviderRoute[] =
      Array.isArray(p.providerRoutes) && p.providerRoutes.length > 0
        ? p.providerRoutes.map((r) => ({
            provider: ((r.provider || fallbackProv) as ProviderRoute['provider']),
            gameCode: r.gameCode || '',
            productCode: r.productCode || '',
          }))
        : [
            {
              provider: fallbackProv,
              gameCode: p.providerGameCode || '',
              productCode: p.providerProductId || p.code || '',
            },
          ];

    setEditingProduct(p);
    setFormData({
      gameId: p.gameId,
      code: p.code,
      name: p.name,
      iconUrl: p.iconUrl || '',
      provider: existingRoutes[0].provider,
      resellerPrice: String(p.resellerPrice ?? ''),
      providerPrice: String(p.providerPrice ?? ''),
      providerGameCode: existingRoutes[0].gameCode,
      providerProductId: existingRoutes[0].productCode,
      providerRoutes: existingRoutes,
      slot: String(p.slot || 1),
      status: p.status,
    });
    setLogoPreview(p.iconUrl || null);
    setModalOpen(true);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const authToken = getAuthToken();
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${getApiUrl()}/admin/games/upload-logo`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Upload failed');
      const url = json.url || json.data?.url;
      setFormData((prev) => ({ ...prev, iconUrl: url }));
      setLogoPreview(url);
      showFeedback('success', 'បាន Upload រូបតំណាងជោគជ័យ');
    } catch (err: any) {
      showFeedback('error', err.message || 'បរាជ័យក្នុងការ Upload រូប');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetGameId = editingProduct ? editingProduct.gameId : formData.gameId;
    if (!targetGameId) {
      showFeedback('error', 'សូមជ្រើសរើសហ្គេម');
      return;
    }
    if (!formData.name.trim() || !formData.resellerPrice) {
      showFeedback('error', 'សូមបញ្ចូលឈ្មោះកញ្ចប់ និងតម្លៃលក់');
      return;
    }
    if (!editingProduct && !formData.code.trim()) {
      showFeedback('error', 'សូមបញ្ចូល Code សម្គាល់ (SKU)');
      return;
    }

    setSubmitting(true);
    try {
      const authToken = getAuthToken();
      const isEdit = !!editingProduct;
      const url = isEdit
        ? `${getApiUrl()}/admin/products/${editingProduct.id}`
        : `${getApiUrl()}/admin/games/${targetGameId}/products`;
      const method = isEdit ? 'PATCH' : 'POST';

      const validRoutes = formData.providerRoutes
        .filter((r) => r.productCode.trim())
        .map((r) => ({
          provider: r.provider,
          gameCode: r.gameCode.trim(),
          productCode: r.productCode.trim(),
        }));
      const primaryRoute = validRoutes[0] || {
        provider: formData.provider,
        gameCode: formData.providerGameCode.trim(),
        productCode: formData.providerProductId.trim(),
      };

      const payload: any = {
        name: formData.name.trim(),
        iconUrl: formData.iconUrl.trim() || undefined,
        provider: primaryRoute.provider,
        resellerPrice: parseFloat(formData.resellerPrice),
        providerPrice: formData.providerPrice ? parseFloat(formData.providerPrice) : 0,
        providerGameCode: isEdit
          ? primaryRoute.gameCode
          : primaryRoute.gameCode || undefined,
        providerProductId: isEdit
          ? primaryRoute.productCode
          : primaryRoute.productCode || undefined,
        providerRoutes: validRoutes,
        slot: parseInt(formData.slot, 10) || 1,
        status: formData.status,
      };
      if (!isEdit) payload.code = formData.code.trim();

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Save failed');

      showFeedback('success', isEdit ? 'បានកែប្រែកញ្ចប់ទំនិញជោគជ័យ' : 'បានបន្ថែមទំនិញថ្មីជោគជ័យ');
      setModalOpen(false);
      fetchGames();
    } catch (err: any) {
      showFeedback('error', err.message || 'បរាជ័យក្នុងការរក្សាទុក');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickUpdate = async (productId: string, patch: Record<string, any>, msg: string) => {
    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/products/${productId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        showFeedback('success', msg);
        fetchGames();
      }
    } catch {
      showFeedback('error', 'បរាជ័យក្នុងការកែប្រែ');
    }
  };

  const confirmDeleteProduct = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/products/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        setDeleteTarget(null);
        showFeedback('success', 'បានលុបកញ្ចប់ទំនិញរួចរាល់');
        fetchGames();
      } else {
        showFeedback('error', 'បរាជ័យក្នុងការលុបកញ្ចប់ទំនិញ');
      }
    } catch {
      showFeedback('error', 'បរាជ័យក្នុងការលុប');
    } finally {
      setDeleting(false);
    }
  };

  const getProviderStyle = (prov: string) => {
    if (prov === 'JLA') {
      return {
        label: '⚡ JLASTORE',
        short: 'JLASTORE',
        cls: 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100',
      };
    }
    if (prov === 'SORATOPUP_PARTNER') {
      return {
        label: '🚀 SoraPartner',
        short: 'SoraPartner',
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
      };
    }
    return {
      label: '❄️ FrozenYuki',
      short: 'FrozenYuki',
      cls: 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100',
    };
  };

  return (
    <AuthGuard requireAdmin>
      <div className="min-h-screen bg-[#F8F7FF] text-[#1E1B4B] relative overflow-x-hidden">
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
          <div className="absolute -top-32 -right-32 w-96 h-96 bg-purple-300/35 rounded-full blur-3xl" />
          <div className="absolute top-1/4 -left-32 w-[420px] h-[420px] bg-pink-300/25 rounded-full blur-3xl" />
        </div>

        <Navigation pageTitle="Products" />

        <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 lg:pt-8 pb-20 space-y-5 relative z-10">
          {/* Toast Feedback */}
          {feedback && (
            <div
              className={`p-3.5 sm:p-4 rounded-2xl flex items-center justify-between gap-3 text-xs sm:text-sm shadow-xl backdrop-blur-xl border ${
                feedback.type === 'success'
                  ? 'bg-emerald-50/95 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50/95 border-rose-200 text-rose-800'
              }`}
              role="alert"
            >
              <div className="flex items-center gap-2.5 font-medium">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>
              <button onClick={() => setFeedback(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E1B4B] sakura-text-main tracking-tight">
                Products
              </h1>
              <p className="text-xs sm:text-sm text-[#64748B] sakura-text-muted mt-0.5">
                Manage products, pricing, suppliers, and customize which Slot they belong to.
              </p>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <button
                onClick={fetchGames}
                disabled={loading}
                className="flex-1 sm:flex-none justify-center px-4 py-2.5 rounded-full bg-white/90 sakura-card hover:bg-purple-50 border border-purple-200/80 text-xs font-semibold text-[#1E1B4B] sakura-text-main shadow-sm flex items-center gap-2 transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-purple-600 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                onClick={openAddModal}
                className="flex-1 sm:flex-none justify-center px-5 py-2.5 rounded-full bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#C084FC] hover:brightness-105 text-white text-xs font-bold shadow-[0_4px_16px_rgba(124,58,237,0.3)] flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Add Product</span>
              </button>
            </div>
          </div>

          {/* Filter Card */}
          <div className="glass-card sakura-card p-3.5 sm:p-5 rounded-2xl border border-purple-100/90 shadow-[0_8px_32px_rgba(124,58,237,0.06)] space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-[11px] sm:text-xs font-bold text-[#1E1B4B] sakura-text-main mb-1.5">
                  Filter by Game
                </label>
                <select
                  value={selectedGameId}
                  onChange={(e) => {
                    setSelectedGameId(e.target.value);
                    setSelectedSlot('ALL');
                  }}
                  className="w-full h-10 sm:h-11 px-3.5 rounded-xl bg-white border border-purple-200/80 text-xs sm:text-sm text-[#1E1B4B] focus:outline-none focus:border-[#7C3AED]"
                >
                  <option value="ALL">All games ({allProducts.length} products)</option>
                  {games.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.products?.length || 0})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] sm:text-xs font-bold text-[#1E1B4B] sakura-text-main mb-1.5">
                  Filter by Package Type / Slot
                </label>
                <select
                  value={selectedSlot}
                  onChange={(e) => setSelectedSlot(e.target.value)}
                  className="w-full h-10 sm:h-11 px-3.5 rounded-xl bg-white border border-purple-200/80 text-xs sm:text-sm text-[#1E1B4B] focus:outline-none focus:border-[#7C3AED]"
                >
                  <option value="ALL">All Slots ({filteredProducts.length} products)</option>
                  {availableSlots.map((slotNum) => (
                    <option key={slotNum} value={String(slotNum)}>
                      Slot #{slotNum}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-purple-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="ស្វែងរកតាមឈ្មោះកញ្ចប់, SKU ឬ Supplier Code..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full h-10 pl-10 pr-9 rounded-xl bg-[#FAF8FF] border border-purple-100 text-xs text-[#1E1B4B] placeholder-[#94A3B8] focus:outline-none focus:border-[#7C3AED]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-50/80 border border-purple-100 text-[11px] font-semibold text-purple-700 shrink-0 self-start sm:self-auto">
                <Filter className="w-3.5 h-3.5" />
                <span>Showing {filteredProducts.length} / {allProducts.length}</span>
              </div>
            </div>
          </div>

          {/* MOBILE CARD LIST (< md) - Zero horizontal scroll, clean touch targets */}
          <div className="md:hidden space-y-3">
            {loading ? (
              <div className="bg-white/90 rounded-2xl p-8 text-center text-xs text-slate-500 border border-purple-100">
                <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-purple-600" />
                កំពុងទាញយកបញ្ជីទំនិញ...
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="bg-white/90 rounded-2xl p-8 text-center text-xs text-slate-500 border border-purple-100">
                មិនមានកញ្ចប់ទំនិញត្រូវនឹងការស្វែងរកឡើយ។
              </div>
            ) : (
              filteredProducts.map((p) => {
                const prov = p.provider || p.gameProvider || 'FROZENYUKI';
                const pStyle = getProviderStyle(prov);
                const cost = Number(p.providerPrice || 0);
                const sell = Number(p.resellerPrice || 0);
                const nextProv =
                  prov === 'FROZENYUKI' ? 'JLA' : prov === 'JLA' ? 'SORATOPUP_PARTNER' : 'FROZENYUKI';

                return (
                  <div
                    key={p.id}
                    className="bg-white/95 sakura-card rounded-2xl border border-purple-100/90 p-3.5 shadow-sm space-y-3"
                  >
                    {/* Top row: Icon + Name + Active Switch */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 overflow-hidden flex items-center justify-center shrink-0">
                          {p.iconUrl ? (
                            <img src={p.iconUrl} alt={p.name} className="w-full h-full object-cover" />
                          ) : (
                            <Gem className="w-4 h-4 text-purple-500" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[#1E1B4B] sakura-text-main truncate">
                            {p.name}
                          </div>
                          <div className="text-[11px] text-[#64748B] truncate">
                            {p.gameName} • <span className="font-mono text-purple-600">{p.code}</span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleQuickUpdate(
                            p.id,
                            { status: p.status === 'AVAILABLE' ? 'OUT_OF_STOCK' : 'AVAILABLE' },
                            `បានប្តូរស្ថានភាព "${p.name}"`,
                          )
                        }
                        aria-label="Toggle product active status"
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer mt-0.5 ${
                          p.status === 'AVAILABLE' ? 'bg-[#10B981]' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                            p.status === 'AVAILABLE' ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Middle Info Grid */}
                    <div className="grid grid-cols-2 gap-2 text-xs bg-[#FAF8FF] sakura-subcard rounded-xl p-2.5 border border-purple-100/70">
                      <div>
                        <span className="text-[10px] text-[#85839A] block">Cost / Price USD</span>
                        <span className="font-mono text-[#64748B]">${cost.toFixed(2)}</span>
                        <span className="mx-1 text-slate-300">→</span>
                        <span className="font-mono font-bold text-[#7C3AED]">${sell.toFixed(2)}</span>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] text-[#85839A] block mb-0.5">Slot</span>
                        <select
                          value={p.slot || 1}
                          onChange={(e) =>
                            handleQuickUpdate(
                              p.id,
                              { slot: parseInt(e.target.value, 10) },
                              `បានប្តូរ Slot របស់ "${p.name}" ទៅ Slot #${e.target.value}`,
                            )
                          }
                          className="px-2 py-0.5 rounded-lg bg-white border border-purple-200 text-[11px] font-semibold text-[#6D28D9]"
                        >
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((num) => (
                            <option key={num} value={num}>
                              Slot {num}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickUpdate(
                              p.id,
                              { provider: nextProv },
                              `បានប្តូរ Provider របស់ "${p.name}" ទៅជា ${nextProv}`,
                            )
                          }
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border ${pStyle.cls}`}
                        >
                          {pStyle.short}
                        </button>
                        {Array.isArray(p.providerRoutes) && p.providerRoutes.length > 1 && (
                          <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            Bundle ×{p.providerRoutes.length}
                          </span>
                        )}
                      </div>

                      <div className="text-right">
                        <button
                          type="button"
                          onClick={() => handleCopy(p.providerProductId || p.code)}
                          className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-600"
                        >
                          <span className="truncate max-w-[120px]">
                            {p.providerGameCode ? `${p.providerGameCode}/` : ''}
                            {p.providerProductId || p.code}
                          </span>
                          {copiedCode === (p.providerProductId || p.code) ? (
                            <Check className="w-3 h-3 shrink-0" />
                          ) : (
                            <Copy className="w-3 h-3 opacity-60 shrink-0" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Bottom Row: Stock Status + Actions */}
                    <div className="flex items-center justify-between pt-0.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                          p.status === 'AVAILABLE'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : p.status === 'OUT_OF_STOCK'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        • {p.status === 'AVAILABLE' ? 'In Stock' : p.status === 'OUT_OF_STOCK' ? 'Out of Stock' : 'Disabled'}
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-[#7C3AED] text-xs font-semibold flex items-center gap-1"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* DESKTOP TABLE (md+) */}
          <div className="hidden md:block bg-white/95 sakura-card backdrop-blur-xl rounded-2xl border border-purple-100/90 shadow-[0_8px_32px_rgba(124,58,237,0.06)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-purple-100/90 bg-[#FAF8FF]/90 text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
                    <th className="py-3.5 px-4">GAME</th>
                    <th className="py-3.5 px-3">SLOT</th>
                    <th className="py-3.5 px-4">NAME</th>
                    <th className="py-3.5 px-3">COST</th>
                    <th className="py-3.5 px-3">PRICE USD</th>
                    <th className="py-3.5 px-3">SUPPLIER</th>
                    <th className="py-3.5 px-3">SUPPLIER CODE / ID</th>
                    <th className="py-3.5 px-3">STOCK</th>
                    <th className="py-3.5 px-3 text-center">ACTIVE</th>
                    <th className="py-3.5 px-4 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-100/70">
                  {loading ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-slate-400 text-xs">
                        <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-purple-600" />
                        កំពុងទាញយកបញ្ជីទំនិញ...
                      </td>
                    </tr>
                  ) : filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-slate-500 text-xs">
                        មិនមានកញ្ចប់ទំនិញត្រូវនឹងការស្វែងរកឡើយ។
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => {
                      const prov = p.provider || p.gameProvider || 'FROZENYUKI';
                      const pStyle = getProviderStyle(prov);
                      const cost = Number(p.providerPrice || 0);
                      const sell = Number(p.resellerPrice || 0);
                      const nextProv =
                        prov === 'FROZENYUKI'
                          ? 'JLA'
                          : prov === 'JLA'
                          ? 'SORATOPUP_PARTNER'
                          : 'FROZENYUKI';

                      return (
                        <tr key={p.id} className="hover:bg-purple-50/40 transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap text-xs font-medium text-[#475569]">
                            {p.gameName}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <select
                              value={p.slot || 1}
                              onChange={(e) =>
                                handleQuickUpdate(
                                  p.id,
                                  { slot: parseInt(e.target.value, 10) },
                                  `បានប្តូរ Slot របស់ "${p.name}" ទៅ Slot #${e.target.value}`,
                                )
                              }
                              className="px-2.5 py-1 rounded-xl bg-purple-50/90 border border-purple-200/80 text-[11px] font-semibold text-[#6D28D9] focus:outline-none cursor-pointer"
                            >
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map(
                                (num) => (
                                  <option key={num} value={num}>
                                    Slot {num}
                                  </option>
                                ),
                              )}
                            </select>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-purple-50 border border-purple-100 overflow-hidden flex items-center justify-center shrink-0">
                                {p.iconUrl ? (
                                  <img src={p.iconUrl} alt={p.name} className="w-full h-full object-cover" />
                                ) : (
                                  <Gem className="w-4 h-4 text-purple-400" />
                                )}
                              </div>
                              <div>
                                <div className="font-bold text-[#1E1B4B] sakura-text-main text-xs">
                                  {p.name}
                                </div>
                                <div className="font-mono text-[10px] text-[#85839A]">{p.code}</div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap font-mono text-xs text-[#64748B]">
                            ${cost.toFixed(2)}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap font-mono text-xs font-bold text-[#7C3AED]">
                            ${sell.toFixed(2)}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickUpdate(
                                    p.id,
                                    { provider: nextProv },
                                    `បានប្តូរ Provider របស់ "${p.name}" ទៅជា ${nextProv}`,
                                  )
                                }
                                title="ចុចដើម្បីប្តូរ Supplier"
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${pStyle.cls}`}
                              >
                                {pStyle.short}
                              </button>
                              {Array.isArray(p.providerRoutes) && p.providerRoutes.length > 1 && (
                                <span
                                  title={`Multi-Call Bundle (${p.providerRoutes.length} providers)`}
                                  className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200"
                                >
                                  ×{p.providerRoutes.length}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleCopy(p.providerProductId || p.code)}
                              className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                            >
                              <span>
                                {p.providerGameCode ? `${p.providerGameCode} / ` : ''}
                                {p.providerProductId || p.code}
                              </span>
                              {copiedCode === (p.providerProductId || p.code) ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Copy className="w-3 h-3 opacity-50" />
                              )}
                            </button>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                                p.status === 'AVAILABLE'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : p.status === 'OUT_OF_STOCK'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              <span>•</span>
                              <span>
                                {p.status === 'AVAILABLE'
                                  ? 'In Stock'
                                  : p.status === 'OUT_OF_STOCK'
                                  ? 'Out of Stock'
                                  : 'Disabled'}
                              </span>
                            </span>
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickUpdate(
                                  p.id,
                                  {
                                    status:
                                      p.status === 'AVAILABLE' ? 'OUT_OF_STOCK' : 'AVAILABLE',
                                  },
                                  `បានប្តូរស្ថានភាព "${p.name}"`,
                                )
                              }
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                                p.status === 'AVAILABLE' ? 'bg-[#10B981]' : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                  p.status === 'AVAILABLE' ? 'translate-x-4.5' : 'translate-x-1'
                                }`}
                              />
                            </button>
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3 text-xs font-semibold">
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                className="text-[#7C3AED] hover:text-[#5B21B6] cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(p)}
                                className="text-rose-500 hover:text-rose-700 cursor-pointer"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* DELETE CONFIRMATION MODAL (Rendered via Portal to document.body so it always centers in viewport) */}
          {mounted &&
            deleteTarget &&
            createPortal(
              <div
                className="fixed inset-0 z-[1100] flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-sm"
                onClick={() => !deleting && setDeleteTarget(null)}
              >
                <div
                  className="bg-white rounded-2xl border border-rose-100 p-5 w-full max-w-sm shadow-2xl space-y-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-2.5 text-rose-600 font-bold text-sm">
                    <AlertCircle className="w-5 h-5 shrink-0" />
                    <span>លុបកញ្ចប់ទំនិញនេះ?</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    តើអ្នកពិតជាចង់លុប <strong className="text-[#1E1B4B]">{deleteTarget.name}</strong> ({deleteTarget.code}) ចេញពី{' '}
                    <strong>{deleteTarget.gameName}</strong> មែនទេ?
                  </p>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => setDeleteTarget(null)}
                      className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={confirmDeleteProduct}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </div>,
              document.body,
            )}

          {/* ADD / EDIT PRODUCT MODAL (Rendered via Portal to document.body so it always centers in viewport) */}
          {mounted &&
            modalOpen &&
            createPortal(
              <div
                className="fixed inset-0 z-[1100] flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-md"
                onClick={() => !submitting && setModalOpen(false)}
              >
                <div
                  className="bg-white/95 backdrop-blur-2xl border border-white/90 rounded-[24px] sm:rounded-[28px] w-full max-w-2xl p-4 sm:p-6 shadow-[0_24px_64px_rgba(124,58,237,0.2)] space-y-4 sm:space-y-5 max-h-[90vh] overflow-y-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                <div className="flex items-center justify-between border-b border-purple-100 pb-3">
                  <h3 className="font-bold text-[#1E1B4B] text-base sm:text-lg flex items-center gap-2">
                    {editingProduct ? (
                      <>
                        <Edit className="w-5 h-5 text-purple-600" />
                        <span>កែប្រែកញ្ចប់ទំនិញ ({editingProduct.code})</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-5 h-5 text-emerald-600" />
                        <span>បន្ថែមកញ្ចប់ទំនិញថ្មី (Add Product)</span>
                      </>
                    )}
                  </h3>
                  <button
                    onClick={() => setModalOpen(false)}
                    className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveProduct} className="space-y-4 text-xs">
                  {!editingProduct && (
                    <div>
                      <label className="block font-semibold text-[#1E1B4B] mb-1">
                        ជ្រើសរើសហ្គេម (Game) *
                      </label>
                      <select
                        value={formData.gameId}
                        onChange={(e) => setFormData({ ...formData, gameId: e.target.value })}
                        required
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 text-[#1E1B4B]"
                      >
                        {games.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name} ({g.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Multi-Call / Bundle Provider Routes */}
                  <div className="bg-purple-50/50 border border-purple-100 rounded-2xl p-3 sm:p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-[#1E1B4B] flex items-center gap-1.5">
                          <Zap className="w-3.5 h-3.5 text-amber-500" />
                          <span>Provider Routes (Multi-Call / Bundle)</span>
                        </span>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          បន្ថែមច្រើន Providers បើចង់ឱ្យ ១ Order Call API ទៅទាំងអស់ព្រមគ្នា (ឧ. 3in1)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            providerRoutes: [
                              ...prev.providerRoutes,
                              {
                                provider: prev.providerRoutes[0]?.provider || 'FROZENYUKI',
                                gameCode: prev.providerRoutes[0]?.gameCode || '',
                                productCode: '',
                              },
                            ],
                          }))
                        }
                        className="px-3 py-1.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer shadow-sm"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Provider</span>
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {formData.providerRoutes.map((route, idx) => (
                        <div
                          key={idx}
                          className="bg-white rounded-xl border border-purple-200/80 p-3 space-y-2.5 shadow-2xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#7C3AED] bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-100">
                              Route #{idx + 1} {idx === 0 ? '(Primary)' : '(Bundle Call)'}
                            </span>
                            {formData.providerRoutes.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setFormData((prev) => ({
                                    ...prev,
                                    providerRoutes: prev.providerRoutes.filter((_, i) => i !== idx),
                                  }))
                                }
                                className="text-rose-500 hover:text-rose-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {(
                              [
                                { id: 'FROZENYUKI', label: '❄️ FrozenYuki', active: 'from-cyan-600 to-blue-600 border-cyan-500' },
                                { id: 'JLA', label: '⚡ JLASTORE', active: 'from-amber-500 to-orange-500 border-amber-400' },
                                { id: 'SORATOPUP_PARTNER', label: '🚀 SoraPartner', active: 'from-emerald-600 to-teal-600 border-emerald-500' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setFormData((prev) => ({
                                    ...prev,
                                    providerRoutes: prev.providerRoutes.map((r, i) =>
                                      i === idx ? { ...r, provider: opt.id } : r,
                                    ),
                                  }))
                                }
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                  route.provider === opt.id
                                    ? `bg-gradient-to-r ${opt.active} text-white shadow-sm`
                                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                                Game Code (Field &quot;game&quot;)
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. ff, ff_my, ff_sg (ទុកទទេ = តាម Game)"
                                value={route.gameCode}
                                onChange={(e) =>
                                  setFormData((prev) => ({
                                    ...prev,
                                    providerRoutes: prev.providerRoutes.map((r, i) =>
                                      i === idx ? { ...r, gameCode: e.target.value } : r,
                                    ),
                                  }))
                                }
                                className="w-full h-9 px-3 rounded-lg bg-[#FAF8FF] border border-purple-200 font-mono text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                                Product Code (Field &quot;code&quot;) *
                              </label>
                              <input
                                type="text"
                                required
                                placeholder="e.g. monthly, weekly, weeklylite"
                                value={route.productCode}
                                onChange={(e) =>
                                  setFormData((prev) => ({
                                    ...prev,
                                    providerRoutes: prev.providerRoutes.map((r, i) =>
                                      i === idx ? { ...r, productCode: e.target.value } : r,
                                    ),
                                  }))
                                }
                                className="w-full h-9 px-3 rounded-lg bg-[#FAF8FF] border border-purple-200 font-mono text-xs"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Item Logo */}
                  <div className="bg-purple-50/40 border border-purple-100 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-white border border-purple-200 overflow-hidden flex items-center justify-center shrink-0">
                        {logoPreview || formData.iconUrl ? (
                          <img
                            src={logoPreview || formData.iconUrl}
                            alt="Logo"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-purple-400" />
                        )}
                      </div>
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleLogoUpload}
                        accept="image/*"
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingLogo}
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-2 rounded-xl bg-purple-100 text-purple-700 font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingLogo ? 'Uploading...' : 'Upload'}</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="Image URL..."
                      value={formData.iconUrl}
                      onChange={(e) => {
                        setFormData({ ...formData, iconUrl: e.target.value });
                        setLogoPreview(e.target.value);
                      }}
                      className="flex-1 h-10 px-3 rounded-xl bg-white border border-purple-200 font-mono"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Code សម្គាល់ (SKU) *</label>
                      <input
                        type="text"
                        required
                        disabled={!!editingProduct}
                        placeholder="e.g. ff-100"
                        value={formData.code}
                        onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 font-mono disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">ឈ្មោះកញ្ចប់ទំនិញ *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 100 Diamonds"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Provider Cost ($)</label>
                      <input
                        type="number"
                        step="0.0001"
                        placeholder="0.80"
                        value={formData.providerPrice}
                        onChange={(e) => setFormData({ ...formData, providerPrice: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Reseller Price ($) *</label>
                      <input
                        type="number"
                        step="0.0001"
                        required
                        placeholder="1.00"
                        value={formData.resellerPrice}
                        onChange={(e) => setFormData({ ...formData, resellerPrice: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Slot *</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={formData.slot}
                        onChange={(e) => setFormData({ ...formData, slot: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Stock Status</label>
                      <select
                        value={formData.status}
                        onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200"
                      >
                        <option value="AVAILABLE">AVAILABLE (In Stock)</option>
                        <option value="OUT_OF_STOCK">OUT_OF_STOCK</option>
                        <option value="DISABLED">DISABLED</option>
                      </select>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="px-4 py-2.5 rounded-full bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#9333EA] text-white font-bold shadow-md flex items-center gap-1.5 cursor-pointer"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{editingProduct ? 'Save Changes' : '+ Add Product'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body,
          )}
        </main>
      </div>
    </AuthGuard>
  );
}

export default function AdminProductsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8F7FF]" />}>
      <AdminProductsContent />
    </Suspense>
  );
}
