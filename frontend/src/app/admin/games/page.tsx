'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Navigation from '@/components/Navigation';
import AuthGuard from '@/components/AuthGuard';
import { useAuth } from '@/context/AuthContext';
import {
  Gamepad2,
  Plus,
  Search,
  RefreshCw,
  Edit,
  Trash2,
  Layers,
  Image as ImageIcon,
  Upload,
  CheckCircle2,
  AlertCircle,
  X,
  Server,
  Eye,
  ToggleLeft,
  ToggleRight,
  Zap,
  Gem,
  Copy,
  Check,
  Wrench,
  XCircle,
  ExternalLink,
  HelpCircle,
  Loader2,
} from 'lucide-react';

interface ProductItem {
  id: string;
  gameId: string;
  code: string;
  name: string;
  iconUrl?: string | null;
  provider?: string | null;
  providerPrice: string;
  resellerPrice: string;
  status: 'AVAILABLE' | 'OUT_OF_STOCK' | 'DISABLED';
  providerGameCode?: string | null;
  providerProductId?: string | null;
  slot?: number | null;
  createdAt: string;
}

interface GameItem {
  id: string;
  code: string;
  name: string;
  category?: string | null;
  iconUrl?: string | null;
  provider?: string | null;
  providerGameCode?: string | null;
  requiresServerId: boolean;
  serverIdLabel?: string | null;
  playerIdLabel?: string | null;
  status: 'ACTIVE' | 'MAINTENANCE' | 'INACTIVE';
  products?: ProductItem[];
  _count?: {
    products: number;
    orders: number;
  };
}

export default function AdminGamesPage() {
  const { token } = useAuth();
  const [games, setGames] = useState<GameItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'MAINTENANCE' | 'INACTIVE'>('ALL');

  // Copy stock code state
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Delete popover confirmation state
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const deleteTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Image load error fallback state
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  // Add / Edit Game Modal State
  const [gameModalOpen, setGameModalOpen] = useState(false);
  const [editingGame, setEditingGame] = useState<GameItem | null>(null);
  const [gameFormData, setGameFormData] = useState({
    code: '',
    name: '',
    category: 'Mobile Games',
    iconUrl: '',
    provider: 'FROZENYUKI' as 'FROZENYUKI' | 'JLA' | 'SORATOPUP_PARTNER',
    providerGameCode: '',
    requiresServerId: false,
    serverIdLabel: 'Server ID / Zone ID',
    playerIdLabel: 'Player ID / UID',
    status: 'ACTIVE' as 'ACTIVE' | 'MAINTENANCE' | 'INACTIVE',
  });
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Manage Products Modal State
  const [productModalGame, setProductModalGame] = useState<GameItem | null>(null);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productFormData, setProductFormData] = useState({
    code: '',
    name: '',
    iconUrl: '',
    provider: 'FROZENYUKI' as 'FROZENYUKI' | 'JLA' | 'SORATOPUP_PARTNER',
    resellerPrice: '',
    providerPrice: '',
    providerGameCode: '',
    providerProductId: '',
    slot: '1',
    status: 'AVAILABLE' as 'AVAILABLE' | 'OUT_OF_STOCK' | 'DISABLED',
  });
  const [productViewMode, setProductViewMode] = useState<'slots' | 'table'>('slots');
  const [submittingProduct, setSubmittingProduct] = useState(false);
  const [uploadingProductLogo, setUploadingProductLogo] = useState(false);
  const [productLogoPreview, setProductLogoPreview] = useState<string | null>(null);
  const productFileInputRef = useRef<HTMLInputElement>(null);

  // Notification / Alert
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [savingGame, setSavingGame] = useState(false);

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  const getApiUrl = () => process.env.NEXT_PUBLIC_API_URL || 'https://sakuraapi.lol/api/v1';
  const getAuthToken = () => token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

  // Fetch all games
  const fetchGames = async () => {
    setLoading(true);
    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/games`, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (res.ok) {
        const json = await res.json();
        const items = json.data || json;
        setGames(Array.isArray(items) ? items : []);
      }
    } catch {
      showFeedback('error', 'មិនអាចទាញទិន្នន័យហ្គេមបានទេ');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGames();
  }, []);

  // Handle escape key to close modals or popovers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteConfirmId) setDeleteConfirmId(null);
        if (gameModalOpen) setGameModalOpen(false);
        if (productModalGame) setProductModalGame(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteConfirmId, gameModalOpen, productModalGame]);

  // Copy Stock Code
  const handleCopyCode = (code: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    }
  };

  // Delete Confirmation Popover Logic
  const triggerDeleteConfirm = (gameId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (deleteTimeoutRef.current) {
      clearTimeout(deleteTimeoutRef.current);
    }
    setDeleteConfirmId(gameId);
    deleteTimeoutRef.current = setTimeout(() => {
      setDeleteConfirmId(null);
    }, 5000);
  };

  const cancelDeleteConfirm = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (deleteTimeoutRef.current) {
      clearTimeout(deleteTimeoutRef.current);
    }
    setDeleteConfirmId(null);
  };

  const confirmDeleteGame = async (game: GameItem, e: React.MouseEvent) => {
    e.stopPropagation();
    cancelDeleteConfirm();

    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/games/${game.id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (res.ok) {
        showFeedback('success', `បានលុបហ្គេម "${game.name}" រួចរាល់`);
        fetchGames();
      } else {
        const json = await res.json();
        showFeedback('error', json.message || 'បរាជ័យក្នុងការលុបហ្គេម');
      }
    } catch {
      showFeedback('error', 'មានបញ្ហាក្នុងការលុបហ្គេម');
    }
  };

  // Handle Logo File Selection & Upload
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showFeedback('error', 'សូមជ្រើសរើសឯកសារជារូបភាព (PNG, JPG, WEBP)');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showFeedback('error', 'ទំហំរូបភាពមិនត្រូវលើសពី 5MB ឡើយ');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const base64Data = reader.result as string;
      setLogoPreview(base64Data);

      setUploadingLogo(true);
      try {
        const authToken = getAuthToken();
        const code = gameFormData.code || 'game-logo';
        const res = await fetch(`${getApiUrl()}/admin/games/upload-logo`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            data: base64Data,
            gameCode: code,
          }),
        });

        if (res.ok) {
          const json = await res.json();
          const uploadedUrl = json.data?.url || json.url;
          setGameFormData((prev) => ({ ...prev, iconUrl: uploadedUrl }));
          showFeedback('success', 'រូប Logo ត្រូវបានបញ្ចូលទៅកាន់ Server បានជោគជ័យ!');
        } else {
          showFeedback('error', 'ការ Upload Logo ទទួលបរាជ័យ');
        }
      } catch {
        showFeedback('error', 'មានបញ្ហាក្នុងការ Upload Logo ទៅកាន់ Server');
      } finally {
        setUploadingLogo(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // Handle Product Logo Upload
  const handleProductFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showFeedback('error', 'សូមជ្រើសរើសឯកសារជារូបភាព (PNG, JPG, WEBP)');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showFeedback('error', 'ទំហំរូបភាពមិនត្រូវលើសពី 5MB ឡើយ');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const base64Data = reader.result as string;
      setProductLogoPreview(base64Data);

      setUploadingProductLogo(true);
      try {
        const authToken = getAuthToken();
        const code = productFormData.code || 'product-item';
        const res = await fetch(`${getApiUrl()}/admin/games/upload-logo`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            data: base64Data,
            gameCode: code,
          }),
        });

        if (res.ok) {
          const json = await res.json();
          const uploadedUrl = json.data?.url || json.url;
          setProductFormData((prev) => ({ ...prev, iconUrl: uploadedUrl }));
          showFeedback('success', 'រូប Logo កញ្ចប់ទំនិញត្រូវបាន Upload បានជោគជ័យ!');
        } else {
          showFeedback('error', 'ការ Upload Logo កញ្ចប់ទំនិញទទួលបរាជ័យ');
        }
      } catch {
        showFeedback('error', 'មានបញ្ហាក្នុងការ Upload Logo ទៅកាន់ Server');
      } finally {
        setUploadingProductLogo(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const openCreateModal = () => {
    setEditingGame(null);
    setGameFormData({
      code: '',
      name: '',
      category: 'Mobile Games',
      iconUrl: '',
      provider: 'FROZENYUKI',
      providerGameCode: '',
      requiresServerId: false,
      serverIdLabel: 'Server ID / Zone ID',
      playerIdLabel: 'Player ID / UID',
      status: 'ACTIVE',
    });
    setLogoPreview(null);
    setGameModalOpen(true);
  };

  const openEditModal = (game: GameItem) => {
    setEditingGame(game);
    setGameFormData({
      code: game.code,
      name: game.name,
      category: game.category || 'Mobile Games',
      iconUrl: game.iconUrl || '',
      provider: (game.provider as any) || 'FROZENYUKI',
      providerGameCode: game.providerGameCode || '',
      requiresServerId: game.requiresServerId,
      serverIdLabel: game.serverIdLabel || 'Server ID / Zone ID',
      playerIdLabel: game.playerIdLabel || 'Player ID / UID',
      status: game.status,
    });
    setLogoPreview(game.iconUrl || null);
    setGameModalOpen(true);
  };

  const handleSaveGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gameFormData.name.trim() || !gameFormData.code.trim()) {
      showFeedback('error', 'សូមបញ្ចូលឈ្មោះហ្គេម និងលេខកូដសម្គាល់ (Code/Slug)');
      return;
    }

    setSavingGame(true);
    try {
      const authToken = getAuthToken();
      const isEdit = !!editingGame;
      const url = isEdit
        ? `${getApiUrl()}/admin/games/${editingGame.id}`
        : `${getApiUrl()}/admin/games`;
      const method = isEdit ? 'PATCH' : 'POST';

      const payload: any = {
        name: gameFormData.name.trim(),
        category: gameFormData.category.trim() || undefined,
        iconUrl: gameFormData.iconUrl.trim() || undefined,
        provider: gameFormData.provider,
        providerGameCode: gameFormData.providerGameCode.trim() || null,
        requiresServerId: gameFormData.requiresServerId,
        serverIdLabel: gameFormData.serverIdLabel.trim() || undefined,
        playerIdLabel: gameFormData.playerIdLabel.trim() || undefined,
        status: gameFormData.status,
      };

      if (!isEdit) {
        payload.code = gameFormData.code.trim().toLowerCase().replace(/\s+/g, '-');
      }

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || json.error?.message || 'បរាជ័យក្នុងការរក្សាទុកហ្គេម');
      }

      showFeedback('success', isEdit ? 'កែប្រែព័ត៌មានហ្គេមបានជោគជ័យ' : 'បានបន្ថែមហ្គេមថ្មីជោគជ័យ');
      setGameModalOpen(false);
      fetchGames();
    } catch (err: any) {
      showFeedback('error', err.message || 'មានបញ្ហាក្នុងការរក្សាទុកហ្គេម');
    } finally {
      setSavingGame(false);
    }
  };

  const handleToggleGameStatus = async (game: GameItem) => {
    const nextStatus = game.status === 'ACTIVE' ? 'MAINTENANCE' : game.status === 'MAINTENANCE' ? 'INACTIVE' : 'ACTIVE';
    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/games/${game.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (res.ok) {
        showFeedback('success', `បានប្តូរស្ថានភាពទៅជា ${nextStatus}`);
        fetchGames();
      }
    } catch {
      showFeedback('error', 'បរាជ័យក្នុងការប្តូរស្ថានភាព');
    }
  };

  // Product Management Modal logic
  const openProductModal = (game: GameItem) => {
    setProductModalGame(game);
    setEditingProductId(null);
    setProductFormData({
      code: '',
      name: '',
      iconUrl: '',
      provider: (game.provider as any) || 'FROZENYUKI',
      resellerPrice: '',
      providerPrice: '',
      providerGameCode: '',
      providerProductId: '',
      slot: '1',
      status: 'AVAILABLE',
    });
    setProductLogoPreview(null);
  };

  const startEditProduct = (p: ProductItem) => {
    setEditingProductId(p.id);
    setProductFormData({
      code: p.code,
      name: p.name,
      iconUrl: p.iconUrl || '',
      provider: (p.provider as any) || 'FROZENYUKI',
      resellerPrice: p.resellerPrice.toString(),
      providerPrice: p.providerPrice.toString(),
      providerGameCode: p.providerGameCode || '',
      providerProductId: p.providerProductId || '',
      slot: (p.slot || 1).toString(),
      status: p.status,
    });
    setProductLogoPreview(p.iconUrl || null);
  };

  const cancelEditProduct = () => {
    setEditingProductId(null);
    setProductFormData({
      code: '',
      name: '',
      iconUrl: '',
      provider: (productModalGame?.provider as any) || 'FROZENYUKI',
      resellerPrice: '',
      providerPrice: '',
      providerGameCode: '',
      providerProductId: '',
      slot: '1',
      status: 'AVAILABLE',
    });
    setProductLogoPreview(null);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productModalGame) return;

    if (!productFormData.name.trim() || !productFormData.resellerPrice) {
      showFeedback('error', 'សូមបញ្ចូលឈ្មោះកញ្ចប់ និងតម្លៃលក់ (Reseller Price)');
      return;
    }
    if (!editingProductId && !productFormData.code.trim()) {
      showFeedback('error', 'សូមបញ្ចូល Code សម្គាល់');
      return;
    }

    setSubmittingProduct(true);
    try {
      const authToken = getAuthToken();
      const isEdit = !!editingProductId;
      const url = isEdit
        ? `${getApiUrl()}/admin/products/${editingProductId}`
        : `${getApiUrl()}/admin/games/${productModalGame.id}/products`;
      const method = isEdit ? 'PATCH' : 'POST';

      const bodyPayload: any = {
        name: productFormData.name.trim(),
        iconUrl: productFormData.iconUrl.trim() || undefined,
        provider: productFormData.provider,
        resellerPrice: parseFloat(productFormData.resellerPrice),
        providerPrice: productFormData.providerPrice ? parseFloat(productFormData.providerPrice) : 0,
        providerGameCode: isEdit
          ? productFormData.providerGameCode.trim()
          : productFormData.providerGameCode.trim() || undefined,
        providerProductId: isEdit
          ? productFormData.providerProductId.trim()
          : productFormData.providerProductId.trim() || undefined,
        slot: parseInt(productFormData.slot, 10) || 1,
        status: productFormData.status,
      };

      if (!isEdit) {
        bodyPayload.code = productFormData.code.trim();
      }

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(bodyPayload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || 'បរាជ័យក្នុងការរក្សាទុកកញ្ចប់ទំនិញ');
      }

      showFeedback('success', isEdit ? 'បានកែប្រែកញ្ចប់ទំនិញជោគជ័យ' : 'បានបន្ថែមទំនិញថ្មីជោគជ័យ');
      cancelEditProduct();

      // Refresh current game data
      const updatedGamesRes = await fetch(`${getApiUrl()}/admin/games`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (updatedGamesRes.ok) {
        const items = await updatedGamesRes.json();
        const all = items.data || items;
        setGames(all);
        const currentUpdated = all.find((g: GameItem) => g.id === productModalGame.id);
        if (currentUpdated) setProductModalGame(currentUpdated);
      }
    } catch (err: any) {
      showFeedback('error', err.message || 'មានបញ្ហាក្នុងការរក្សាទុកទំនិញ');
    } finally {
      setSubmittingProduct(false);
    }
  };

  const handleQuickToggleProvider = async (product: ProductItem) => {
    const nextProvider =
      product.provider === 'FROZENYUKI'
        ? 'JLA'
        : product.provider === 'JLA'
        ? 'SORATOPUP_PARTNER'
        : 'FROZENYUKI';
    const nextLabel =
      nextProvider === 'JLA'
        ? 'JLASTORE'
        : nextProvider === 'SORATOPUP_PARTNER'
        ? 'SoraPartner'
        : 'FrozenYuki';
    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/products/${product.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ provider: nextProvider }),
      });

      if (res.ok) {
        showFeedback(
          'success',
          `បានប្តូរ Provider របស់ "${product.name}" ទៅជា ${nextLabel}`,
        );
        const updatedGamesRes = await fetch(`${getApiUrl()}/admin/games`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (updatedGamesRes.ok) {
          const items = await updatedGamesRes.json();
          const all = items.data || items;
          setGames(all);
          if (productModalGame) {
            const currentUpdated = all.find((g: GameItem) => g.id === productModalGame.id);
            if (currentUpdated) setProductModalGame(currentUpdated);
          }
        }
      }
    } catch {
      showFeedback('error', 'បរាជ័យក្នុងការប្តូរ Provider');
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!confirm('តើអ្នកពិតជាចង់លុបកញ្ចប់ទំនិញនេះមែនទេ?')) return;

    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/products/${productId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (res.ok) {
        showFeedback('success', 'បានលុបទំនិញរួចរាល់');
        const updatedGamesRes = await fetch(`${getApiUrl()}/admin/games`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (updatedGamesRes.ok) {
          const items = await updatedGamesRes.json();
          const all = items.data || items;
          setGames(all);
          if (productModalGame) {
            const currentUpdated = all.find((g: GameItem) => g.id === productModalGame.id);
            if (currentUpdated) setProductModalGame(currentUpdated);
          }
        }
      }
    } catch {
      showFeedback('error', 'បរាជ័យក្នុងការលុបទំនិញ');
    }
  };

  const handleToggleProductStatus = async (product: ProductItem) => {
    const nextStatus = product.status === 'AVAILABLE' ? 'OUT_OF_STOCK' : 'AVAILABLE';
    try {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiUrl()}/admin/products/${product.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (res.ok) {
        showFeedback('success', `បានកែប្រែស្ថានភាពទៅជា ${nextStatus}`);
        const updatedGamesRes = await fetch(`${getApiUrl()}/admin/games`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (updatedGamesRes.ok) {
          const items = await updatedGamesRes.json();
          const all = items.data || items;
          setGames(all);
          if (productModalGame) {
            const currentUpdated = all.find((g: GameItem) => g.id === productModalGame.id);
            if (currentUpdated) setProductModalGame(currentUpdated);
          }
        }
      }
    } catch {
      showFeedback('error', 'បរាជ័យក្នុងការផ្លាស់ប្តូរស្ថានភាព');
    }
  };

  // Genre badge color coding helper
  const getGenreBadge = (category?: string | null) => {
    const cat = (category || 'Other').trim().toLowerCase();
    if (cat.includes('moba')) {
      return {
        label: category || 'MOBA',
        className: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
      };
    }
    if (cat.includes('battle') || cat.includes('royale') || cat.includes('fps') || cat.includes('shooter')) {
      return {
        label: category || 'Battle Royale',
        className: 'bg-pink-50 text-pink-700 border-pink-200/80',
      };
    }
    if (cat.includes('rpg') || cat.includes('role') || cat.includes('adventure')) {
      return {
        label: category || 'RPG',
        className: 'bg-violet-50 text-violet-700 border-violet-200/80',
      };
    }
    if (cat.includes('sport') || cat.includes('racing') || cat.includes('football')) {
      return {
        label: category || 'Sports',
        className: 'bg-blue-50 text-blue-700 border-blue-200/80',
      };
    }
    return {
      label: category || 'Other',
      className: 'bg-slate-100 text-slate-700 border-slate-200/80',
    };
  };

  // Status counts for filter badges
  const counts = useMemo(() => {
    return {
      ALL: games.length,
      ACTIVE: games.filter((g) => g.status === 'ACTIVE').length,
      MAINTENANCE: games.filter((g) => g.status === 'MAINTENANCE').length,
      INACTIVE: games.filter((g) => g.status === 'INACTIVE').length,
    };
  }, [games]);

  // Filter games
  const filteredGames = useMemo(() => {
    return games.filter((game) => {
      const q = search.toLowerCase().trim();
      const matchesSearch =
        !q ||
        game.name.toLowerCase().includes(q) ||
        game.code.toLowerCase().includes(q) ||
        (game.category && game.category.toLowerCase().includes(q)) ||
        (game.providerGameCode && game.providerGameCode.toLowerCase().includes(q));

      const matchesStatus = statusFilter === 'ALL' || game.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [games, search, statusFilter]);

  return (
    <AuthGuard requireAdmin>
      <div className="min-h-screen bg-[#FAF8FF] text-[#1E1B4B] selection:bg-purple-600 selection:text-white relative overflow-x-hidden font-sans">
        {/* Pastel Blurred Gradient Blobs */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10" aria-hidden="true">
          <div className="absolute -top-32 -right-32 w-96 h-96 bg-purple-300/35 rounded-full blur-3xl" />
          <div className="absolute top-1/4 -left-32 w-[420px] h-[420px] bg-pink-300/25 rounded-full blur-3xl" />
          <div className="absolute top-2/3 right-10 w-96 h-96 bg-indigo-300/25 rounded-full blur-3xl" />
          <div className="absolute -bottom-32 left-1/3 w-96 h-96 bg-blue-200/30 rounded-full blur-3xl" />
        </div>

        <Navigation />

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 relative z-10 animate-page-enter">
          {/* Toast Notification Alert */}
          {feedback && (
            <div
              className={`p-4 rounded-2xl flex items-center justify-between gap-3 text-xs sm:text-sm shadow-xl backdrop-blur-xl border transition-all animate-in fade-in slide-in-from-top-3 ${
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
              <button
                onClick={() => setFeedback(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-black/5 transition"
                aria-label="Close notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ========================================================= */}
          {/* PAGE HEADER */}
          {/* ========================================================= */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#7C3AED] to-[#C084FC] flex items-center justify-center text-white shadow-md shadow-purple-500/25 shrink-0">
                  <Gamepad2 className="w-6 h-6" />
                </div>
                <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-[#1E1B4B] tracking-tight font-khmer">
                  គ្រប់គ្រងហ្គេម & ស្តុកទំនិញ (Games & Stock)
                </h1>
              </div>
              <p className="text-xs sm:text-sm text-[#64748B] max-w-2xl font-normal leading-relaxed pl-1 sm:pl-14">
                បន្ថែមហ្គេមថ្មី, បញ្ចូលរូប Logo ទុកក្នុង VPS, កំណត់ Server ID / Zone ID និងគ្រប់គ្រងកញ្ចប់តម្លៃ Diamonds/UC
              </p>
            </div>

            <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0 pl-1 sm:pl-0">
              <button
                onClick={fetchGames}
                disabled={loading}
                title="ទាញទិន្នន័យថ្មី"
                className="px-4 py-2.5 rounded-full bg-white/80 hover:bg-purple-50/80 border border-purple-200/70 text-xs font-semibold text-[#1E1B4B] shadow-sm flex items-center gap-2 transition hover:border-purple-300 active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-purple-600 ${loading ? 'animate-spin' : ''}`} />
                <span>ចាប់ទិន្នន័យថ្មី / Refresh</span>
              </button>

              <button
                onClick={openCreateModal}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#C084FC] hover:brightness-105 text-white text-xs font-bold shadow-[0_4px_16px_rgba(124,58,237,0.3)] hover:shadow-[0_6px_24px_rgba(124,58,237,0.45)] flex items-center gap-2 transition active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>+ បន្ថែមហ្គេម (Add Game)</span>
              </button>
            </div>
          </div>

          {/* ========================================================= */}
          {/* FILTER & SEARCH BAR (Glass Card) */}
          {/* ========================================================= */}
          <div className="glass-card p-4 space-y-3.5 border border-white/80 shadow-[0_8px_32px_rgba(124,58,237,0.06)]">
            {/* Top Row: Horizontally scrollable status pill tabs */}
            <div
              role="tablist"
              aria-label="Filter games by status"
              className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none"
            >
              {[
                { id: 'ALL', label: 'ទាំងអស់ (All)', count: counts.ALL },
                { id: 'ACTIVE', label: 'កំពុងដំណើរការ (Active)', count: counts.ACTIVE },
                { id: 'MAINTENANCE', label: 'ថែទាំប្រព័ន្ធ (Maintenance)', count: counts.MAINTENANCE },
                { id: 'INACTIVE', label: 'បិទដំណើរការ (Inactive)', count: counts.INACTIVE },
              ].map((tab) => {
                const isActive = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setStatusFilter(tab.id as any)}
                    className={`px-3.5 py-2 rounded-full text-xs font-medium whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-r from-[#7C3AED] to-[#9333EA] text-white shadow-md shadow-purple-500/20 font-semibold'
                        : 'bg-white/70 hover:bg-white text-[#64748B] hover:text-[#1E1B4B] border border-purple-100/80 shadow-2xs'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
                        isActive
                          ? 'bg-white/25 text-white'
                          : 'bg-purple-100/70 text-purple-700'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Bottom Row: Full-width 48px rounded-full glass search input */}
            <div className="relative w-full">
              <Search className="w-4 h-4 text-purple-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="ស្វែងរកហ្គេម"
                placeholder="ស្វែងរកតាមឈ្មោះ ឬ Code ហ្គេម..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-12 pl-11 pr-10 rounded-full bg-white/80 backdrop-blur-md border border-purple-200/70 text-xs sm:text-sm text-[#1E1B4B] placeholder-[#94A3B8] shadow-2xs focus:outline-none focus:border-[#7C3AED] focus:ring-4 focus:ring-purple-500/15 transition"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  title="Clear search"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-purple-100/50 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* ========================================================= */}
          {/* GAMES BENTO GRID */}
          {/* ========================================================= */}
          {loading ? (
            /* Loading Shimmer Skeletons in 2-Column Bento Grid */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5" aria-busy="true">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="glass-card p-6 space-y-5 rounded-[24px] border border-white/80 animate-pulse bg-white/50"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-[72px] h-[72px] rounded-[20px] bg-purple-200/40 shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-5 bg-purple-200/40 rounded-lg w-3/4" />
                      <div className="h-3 bg-purple-200/30 rounded w-1/3" />
                      <div className="flex gap-2 pt-1">
                        <div className="h-5 w-16 bg-purple-200/30 rounded-full" />
                        <div className="h-5 w-20 bg-purple-200/30 rounded-full" />
                      </div>
                    </div>
                  </div>
                  <div className="h-20 bg-purple-100/40 rounded-2xl" />
                  <div className="h-11 bg-purple-200/50 rounded-2xl" />
                </div>
              ))}
            </div>
          ) : filteredGames.length === 0 ? (
            /* Empty State */
            <div className="glass-card p-12 text-center space-y-4 rounded-[28px] max-w-lg mx-auto border border-white/80 shadow-lg">
              <div className="w-16 h-16 rounded-3xl bg-purple-100/70 text-purple-600 flex items-center justify-center mx-auto shadow-inner">
                <Gamepad2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#1E1B4B]">រកមិនឃើញហ្គេមត្រូវនឹងការស្វែងរកឡើយ</h3>
                <p className="text-xs text-[#64748B]">
                  {search || statusFilter !== 'ALL'
                    ? 'សូមសាកល្បងសម្អាតពាក្យស្វែងរក ឬជ្រើសរើសផ្ទាំង "ទាំងអស់"'
                    : 'អ្នកមិនទាន់មានហ្គេមណាមួយក្នុងប្រព័ន្ធឡើយ។ សូមចុចបន្ថែមហ្គេមថ្មី!'}
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-2">
                {search || statusFilter !== 'ALL' ? (
                  <button
                    onClick={() => {
                      setSearch('');
                      setStatusFilter('ALL');
                    }}
                    className="px-4 py-2 rounded-full bg-white hover:bg-purple-50 text-purple-700 border border-purple-200 text-xs font-semibold shadow-sm transition cursor-pointer"
                  >
                    សម្អាតការស្វែងរក (Clear Filter)
                  </button>
                ) : (
                  <button
                    onClick={openCreateModal}
                    className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#9333EA] text-white text-xs font-bold shadow-md shadow-purple-500/25 transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4 inline mr-1" />
                    <span>បន្ថែមហ្គេមដំបូងរបស់អ្នក</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Main 2-Column Bento Grid */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredGames.map((game) => {
                const prodCount = game.products?.length || game._count?.products || 0;
                const genre = getGenreBadge(game.category);
                const hasImgError = imgErrors[game.id];

                return (
                  <article
                    key={game.id}
                    aria-label={game.name}
                    className={`glass-card glass-card-hover rounded-[24px] overflow-hidden flex flex-col justify-between transition-all duration-300 relative group border border-white/80 shadow-[0_8px_32px_rgba(124,58,237,0.08)] ${
                      game.status === 'INACTIVE' ? 'opacity-85' : ''
                    }`}
                  >
                    {/* Top Status Gradient Stripe */}
                    {game.status === 'ACTIVE' ? (
                      <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500" />
                    ) : game.status === 'MAINTENANCE' ? (
                      <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400" />
                    ) : (
                      <div className="h-1.5 w-full bg-slate-300" />
                    )}

                    <div className="p-5 sm:p-6 space-y-4 flex-1 flex flex-col justify-between">
                      {/* ========================================= */}
                      {/* TOP SECTION: Logo, Identity & Actions */}
                      {/* ========================================= */}
                      <div>
                        <div className="flex items-start gap-3.5 sm:gap-4 relative">
                          {/* Left: Square 72x72px Game Image with Gradient Border */}
                          <div className="w-[72px] h-[72px] rounded-[20px] p-[2px] bg-gradient-to-tr from-purple-400 via-pink-400 to-indigo-300 shrink-0 shadow-sm overflow-hidden transition-transform duration-300 group-hover:scale-105">
                            {game.iconUrl && !hasImgError ? (
                              <img
                                src={game.iconUrl}
                                alt={`${game.name} logo`}
                                loading="lazy"
                                className="w-full h-full object-cover rounded-[18px] bg-white"
                                onError={() => setImgErrors((prev) => ({ ...prev, [game.id]: true }))}
                              />
                            ) : (
                              <div className="w-full h-full rounded-[18px] bg-gradient-to-br from-purple-600 via-indigo-600 to-pink-500 flex items-center justify-center text-white font-extrabold text-2xl shadow-inner select-none">
                                {game.name ? game.name.charAt(0).toUpperCase() : 'G'}
                              </div>
                            )}
                          </div>

                          {/* Center: Game Identity */}
                          <div className="flex-1 min-w-0 pr-24">
                            <h3
                              title={game.name}
                              className="font-bold text-[#1E1B4B] text-[17px] sm:text-lg leading-snug truncate group-hover:text-purple-700 transition"
                            >
                              {game.name}
                            </h3>
                            <div className="text-[11px] sm:text-xs font-mono text-purple-600/90 truncate mt-0.5 font-medium">
                              {game.code}
                            </div>

                            {/* Tags Row */}
                            <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                              {/* Genre Chip */}
                              <span
                                className={`text-[10px] sm:text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs ${genre.className}`}
                              >
                                {genre.label}
                              </span>

                              {/* Status Badge */}
                              <span
                                className={`text-[10px] sm:text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs flex items-center gap-1 ${
                                  game.status === 'ACTIVE'
                                    ? 'bg-[#DCFCE7] text-[#16A34A] border-emerald-200'
                                    : game.status === 'MAINTENANCE'
                                    ? 'bg-[#FEF3C7] text-[#D97706] border-amber-200'
                                    : 'bg-[#F1F5F9] text-[#475569] border-slate-200'
                                }`}
                              >
                                {game.status === 'ACTIVE' ? (
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                ) : game.status === 'MAINTENANCE' ? (
                                  <Wrench className="w-3 h-3 text-amber-600" />
                                ) : (
                                  <XCircle className="w-3 h-3 text-slate-500" />
                                )}
                                <span>{game.status}</span>
                              </span>
                            </div>
                          </div>

                          {/* Right: Action Circles (Top Right) */}
                          <div className="absolute top-0 right-0 flex items-center gap-1.5">
                            {/* Edit Pencil Button */}
                            <button
                              type="button"
                              onClick={() => openEditModal(game)}
                              aria-label={`Edit ${game.name}`}
                              title="កែប្រែព័ត៌មានហ្គេម (Edit)"
                              className="w-9 h-9 rounded-full bg-purple-50/90 hover:bg-purple-100 text-purple-600 border border-purple-200/80 flex items-center justify-center transition shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                            >
                              <Edit className="w-4 h-4" />
                            </button>

                            {/* View Eye Button (View live category in new tab) */}
                            <a
                              href={`/categories/${game.code}`}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`View ${game.name} live catalog`}
                              title="មើលទំព័រហ្គេមជាក់ស្តែង (View Live)"
                              className="w-9 h-9 rounded-full bg-teal-50/90 hover:bg-teal-100 text-teal-600 border border-teal-200/80 flex items-center justify-center transition shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                            </a>

                            {/* Delete Trash Button */}
                            <div className="relative">
                              <button
                                type="button"
                                onClick={(e) => triggerDeleteConfirm(game.id, e)}
                                aria-label={`Delete ${game.name}`}
                                title="លុបហ្គេម (Delete)"
                                className="w-9 h-9 rounded-full bg-rose-50/90 hover:bg-rose-100 text-rose-600 border border-rose-200/80 flex items-center justify-center transition shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>

                              {/* Anchored Delete Confirmation Popover (Auto dismisses in 5s) */}
                              {deleteConfirmId === game.id && (
                                <div
                                  className="absolute top-11 right-0 z-30 w-52 bg-white/95 backdrop-blur-2xl border border-rose-200 rounded-2xl p-3 shadow-xl space-y-2 animate-in fade-in zoom-in-95 duration-150"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600">
                                    <AlertCircle className="w-4 h-4 shrink-0" />
                                    <span>លុបហ្គេមនេះ?</span>
                                  </div>
                                  <p className="text-[10px] text-slate-500 leading-tight">
                                    ទិន្នន័យហ្គេម និងកញ្ចប់ទំនិញនឹងត្រូវលុប។
                                  </p>
                                  <div className="flex items-center justify-end gap-1.5 pt-1">
                                    <button
                                      type="button"
                                      onClick={cancelDeleteConfirm}
                                      className="px-2.5 py-1 text-[11px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => confirmDeleteGame(game, e)}
                                      className="px-3 py-1 text-[11px] rounded-lg bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white font-bold shadow-sm transition cursor-pointer"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* ========================================= */}
                        {/* DETAILS SECTION: 2-Column Inner Grid */}
                        {/* ========================================= */}
                        <div className="mt-4 pt-3.5 border-t border-purple-100/80 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          {/* Default Provider */}
                          <div className="flex items-center justify-between p-2 rounded-xl bg-purple-50/50 border border-purple-100/60">
                            <span className="flex items-center gap-1.5 text-[#64748B] text-[11px] font-medium">
                              <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              <span>Provider:</span>
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shadow-2xs ${
                                game.provider === 'JLA'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : game.provider === 'SORATOPUP_PARTNER'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-cyan-50 text-cyan-700 border-cyan-200'
                              }`}
                            >
                              {game.provider === 'JLA'
                                ? '⚡ JLASTORE'
                                : game.provider === 'SORATOPUP_PARTNER'
                                ? '🚀 SoraPartner'
                                : '❄️ FrozenYuki'}
                            </span>
                          </div>

                          {/* Provider Stock Code with 2s Copy Checkmark */}
                          <div className="flex items-center justify-between p-2 rounded-xl bg-purple-50/50 border border-purple-100/60">
                            <span className="flex items-center gap-1.5 text-[#64748B] text-[11px] font-medium">
                              <Zap className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                              <span>Stock Code:</span>
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleCopyCode(game.providerGameCode || game.code, e)}
                              title="ចុចដើម្បី Copy Code"
                              className="font-mono text-[11px] font-bold text-purple-700 bg-white/90 hover:bg-purple-100/80 px-2 py-0.5 rounded-lg border border-purple-200/80 flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                            >
                              <span>{game.providerGameCode || game.code}</span>
                              {copiedCode === (game.providerGameCode || game.code) ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3 text-purple-400" />
                              )}
                            </button>
                          </div>

                          {/* Requires Server ID */}
                          <div className="flex items-center justify-between p-2 rounded-xl bg-purple-50/50 border border-purple-100/60">
                            <span className="flex items-center gap-1.5 text-[#64748B] text-[11px] font-medium">
                              <Server className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              <span>ត្រូវការ Server ID?</span>
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shadow-2xs ${
                                game.requiresServerId
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                              title={
                                game.requiresServerId
                                  ? `តម្រូវការ Server/Zone: ${game.serverIdLabel || 'Zone ID'}`
                                  : 'មិនត្រូវការ Server ID ឡើយ'
                              }
                            >
                              {game.requiresServerId
                                ? `មាន (${game.serverIdLabel || 'Zone'})`
                                : 'មិនត្រូវការ'}
                            </span>
                          </div>

                          {/* Product Count */}
                          <div className="flex items-center justify-between p-2 rounded-xl bg-purple-50/50 border border-purple-100/60">
                            <span className="flex items-center gap-1.5 text-[#64748B] text-[11px] font-medium">
                              <Layers className="w-3.5 h-3.5 text-pink-500 shrink-0" />
                              <span>កញ្ចប់ទំនិញក្នុងស្តុក:</span>
                            </span>
                            <span className="font-bold font-mono text-[11px] text-purple-700 bg-purple-100/70 px-2.5 py-0.5 rounded-full border border-purple-200/80 shadow-2xs">
                              {prodCount} កញ្ចប់
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* ========================================= */}
                      {/* BOTTOM SECTION: Full-width Button */}
                      {/* ========================================= */}
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => openProductModal(game)}
                          className="w-full h-11 rounded-2xl bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#A78BFA] hover:brightness-105 text-white text-xs sm:text-sm font-bold shadow-[0_4px_16px_rgba(124,58,237,0.25)] hover:shadow-[0_6px_22px_rgba(124,58,237,0.38)] flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer"
                        >
                          <Layers className="w-4 h-4" />
                          <span>📦 កញ្ចប់តម្លៃ ({prodCount})</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* ========================================================= */}
          {/* MODAL: ADD / EDIT GAME */}
          {/* ========================================================= */}
          {gameModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md animate-in fade-in duration-200"
              role="dialog"
              aria-modal="true"
              aria-labelledby="game-modal-title"
            >
              <div className="bg-white/95 backdrop-blur-2xl border border-white/90 rounded-[28px] w-full max-w-lg p-6 sm:p-7 shadow-[0_24px_64px_rgba(124,58,237,0.18)] space-y-5 max-h-[90vh] overflow-y-auto">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-purple-100 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                      <Gamepad2 className="w-5 h-5" />
                    </div>
                    <h3 id="game-modal-title" className="font-bold text-[#1E1B4B] text-base sm:text-lg">
                      {editingGame ? 'កែប្រែព័ត៌មានហ្គេម (Edit Game)' : 'បន្ថែមហ្គេមថ្មី (Add New Game)'}
                    </h3>
                  </div>
                  <button
                    onClick={() => setGameModalOpen(false)}
                    className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                    aria-label="Close dialog"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveGame} className="space-y-4 text-xs">
                  {/* Logo Upload Section */}
                  <div className="bg-purple-50/50 border border-purple-100 rounded-2xl p-4 space-y-3">
                    <label className="block text-[#1E1B4B] font-semibold text-xs">
                      រូបតំណាងហ្គេម (Game Logo)
                    </label>
                    <div className="flex items-center gap-4">
                      <div className="w-16 h-16 rounded-2xl bg-white border border-purple-200 overflow-hidden flex items-center justify-center shrink-0 relative shadow-sm">
                        {logoPreview || gameFormData.iconUrl ? (
                          <img
                            src={logoPreview || gameFormData.iconUrl}
                            alt="Preview"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-purple-400" />
                        )}
                        {uploadingLogo && (
                          <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
                            <Loader2 className="w-5 h-5 text-purple-600 animate-spin" />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 space-y-2">
                        <input
                          type="file"
                          ref={fileInputRef}
                          onChange={handleFileChange}
                          accept="image/*"
                          className="hidden"
                        />
                        <button
                          type="button"
                          disabled={uploadingLogo}
                          onClick={() => fileInputRef.current?.click()}
                          className="px-3.5 py-1.5 rounded-full bg-purple-600 text-white font-semibold flex items-center gap-1.5 shadow-sm hover:bg-purple-700 transition text-xs cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{uploadingLogo ? 'កំពុង Upload...' : 'ជ្រើសរើសរូបភាពពីម៉ាស៊ីន'}</span>
                        </button>
                        <p className="text-[11px] text-[#64748B]">
                          រូបភាពនឹងត្រូវរក្សាទុកក្នុង VPS Disk ដោយស្វ័យប្រវត្ត (PNG, JPG, Max 5MB)
                        </p>
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] text-[#64748B] block mb-1">ឬបញ្ចូល URL រូបភាពដោយផ្ទាល់:</label>
                      <input
                        type="text"
                        placeholder="https://example.com/logo.png ឬ /api/v1/avatar/games/..."
                        value={gameFormData.iconUrl}
                        onChange={(e) => {
                          setGameFormData({ ...gameFormData, iconUrl: e.target.value });
                          setLogoPreview(e.target.value);
                        }}
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-purple-200 text-xs text-[#1E1B4B] placeholder-slate-400 focus:outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-500/20 font-mono transition"
                      />
                    </div>
                  </div>

                  {/* Game Name & Code */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[#1E1B4B] font-semibold mb-1">ឈ្មោះហ្គេម (Game Name) *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Free Fire, Mobile Legends"
                        value={gameFormData.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setGameFormData({
                            ...gameFormData,
                            name: val,
                            code: !editingGame
                              ? val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
                              : gameFormData.code,
                          });
                        }}
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-purple-200 text-xs sm:text-sm text-[#1E1B4B] focus:outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-500/20 transition"
                      />
                    </div>

                    <div>
                      <label className="block text-[#1E1B4B] font-semibold mb-1">លេខកូដ Code / Slug *</label>
                      <input
                        type="text"
                        required
                        disabled={!!editingGame}
                        placeholder="e.g. free-fire"
                        value={gameFormData.code}
                        onChange={(e) => setGameFormData({ ...gameFormData, code: e.target.value })}
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-purple-200 text-xs sm:text-sm text-[#1E1B4B] font-mono focus:outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-500/20 disabled:opacity-50 transition"
                      />
                    </div>
                  </div>

                  {/* Provider Stock API Switch & Game Code */}
                  <div className="bg-purple-50/50 border border-purple-100 rounded-2xl p-4 space-y-3">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-purple-900 font-semibold text-xs flex items-center gap-1.5">
                          <Zap className="w-3.5 h-3.5 text-amber-500" />
                          <span>ជ្រើសរើស Default Provider Stock API សម្រាប់ហ្គេមនេះ</span>
                        </label>
                        <span className="text-[10px] text-purple-700 font-mono bg-purple-100 px-2 py-0.5 rounded-full font-bold">
                          Default Provider
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 p-1 bg-white border border-purple-200 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setGameFormData({ ...gameFormData, provider: 'FROZENYUKI' })}
                          className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer border ${
                            gameFormData.provider === 'FROZENYUKI'
                              ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white border-cyan-500 shadow-sm'
                              : 'text-slate-600 border-transparent hover:bg-slate-50'
                          }`}
                        >
                          <span>❄️ FrozenYuki</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setGameFormData({ ...gameFormData, provider: 'JLA' })}
                          className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer border ${
                            gameFormData.provider === 'JLA'
                              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border-amber-400 shadow-sm'
                              : 'text-slate-600 border-transparent hover:bg-slate-50'
                          }`}
                        >
                          <span>⚡ JLASTORE</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setGameFormData({ ...gameFormData, provider: 'SORATOPUP_PARTNER' })}
                          className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer border ${
                            gameFormData.provider === 'SORATOPUP_PARTNER'
                              ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-500 shadow-sm'
                              : 'text-slate-600 border-transparent hover:bg-slate-50'
                          }`}
                        >
                          <span>🚀 SoraPartner</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[#1E1B4B] text-xs font-semibold">
                          {gameFormData.provider === 'JLA'
                            ? 'លេខសម្គាល់ហ្គេម JLASTORE'
                            : gameFormData.provider === 'SORATOPUP_PARTNER'
                            ? 'លេខកូដហ្គេម SoraPartner (Field "game")'
                            : 'លេខកូដហ្គេម FrozenYuki (Field "game")'}
                        </label>
                        <span className="text-[10px] text-slate-500 font-mono">Upstream Code</span>
                      </div>
                      <input
                        type="text"
                        placeholder={
                          gameFormData.provider === 'JLA'
                            ? 'e.g. mlbb, ff (ឬទុកទទេដើម្បីប្រើ Code ហ្គេម)'
                            : gameFormData.provider === 'SORATOPUP_PARTNER'
                            ? 'e.g. ff_my, ff_sg, smile, smile_official'
                            : 'e.g. ml, ff, fftw, ffvn, pubgm, genshinimpactglobal2'
                        }
                        value={gameFormData.providerGameCode}
                        onChange={(e) => setGameFormData({ ...gameFormData, providerGameCode: e.target.value })}
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-purple-200 text-xs sm:text-sm text-[#1E1B4B] font-mono focus:outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-500/20 transition"
                      />
                      <p className="text-[11px] text-[#64748B] leading-relaxed mt-1">
                        លេខកូដសម្គាល់ហ្គេមដែល SakuraAPI ប្រើហៅ API ទៅកាន់{' '}
                        <strong className="text-purple-700 font-semibold">
                          {gameFormData.provider === 'JLA'
                            ? 'JLASTORE API'
                            : gameFormData.provider === 'SORATOPUP_PARTNER'
                            ? 'SoraTopup Partner v1 API'
                            : 'FrozenYuki (SoraTopup)'}
                        </strong>{' '}
                        ដើម្បីកាត់ស្តុកស្វ័យប្រវត្ត។
                      </p>
                    </div>
                  </div>

                  {/* Category & Status */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[#1E1B4B] font-semibold mb-1">ប្រភេទ (Category / Genre)</label>
                      <input
                        type="text"
                        placeholder="e.g. MOBA, Battle Royale, RPG, Sports"
                        value={gameFormData.category}
                        onChange={(e) => setGameFormData({ ...gameFormData, category: e.target.value })}
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-purple-200 text-xs sm:text-sm text-[#1E1B4B] focus:outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-500/20 transition"
                      />
                    </div>

                    <div>
                      <label className="block text-[#1E1B4B] font-semibold mb-1">ស្ថានភាព (Status)</label>
                      <select
                        value={gameFormData.status}
                        onChange={(e) => setGameFormData({ ...gameFormData, status: e.target.value as any })}
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-purple-200 text-xs sm:text-sm text-[#1E1B4B] focus:outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-500/20 transition"
                      >
                        <option value="ACTIVE">ACTIVE (ដំណើរការធម្មតា)</option>
                        <option value="MAINTENANCE">MAINTENANCE (កំពុងថែទាំ)</option>
                        <option value="INACTIVE">INACTIVE (បិទដំណើរការ)</option>
                      </select>
                    </div>
                  </div>

                  {/* Server ID & Player ID settings */}
                  <div className="bg-purple-50/50 border border-purple-100 rounded-2xl p-4 space-y-3">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={gameFormData.requiresServerId}
                        onChange={(e) => setGameFormData({ ...gameFormData, requiresServerId: e.target.checked })}
                        className="w-4 h-4 rounded text-purple-600 border-purple-300 focus:ring-purple-500"
                      />
                      <span className="text-[#1E1B4B] font-semibold">
                        ហ្គេមនេះតម្រូវឱ្យមាន Server ID / Zone ID (ដូចជា MLBB)
                      </span>
                    </label>

                    {gameFormData.requiresServerId && (
                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <div>
                          <label className="block text-[#64748B] text-[11px] mb-1 font-medium">Server ID Label</label>
                          <input
                            type="text"
                            value={gameFormData.serverIdLabel}
                            onChange={(e) => setGameFormData({ ...gameFormData, serverIdLabel: e.target.value })}
                            placeholder="Zone ID"
                            className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 text-xs text-[#1E1B4B]"
                          />
                        </div>
                        <div>
                          <label className="block text-[#64748B] text-[11px] mb-1 font-medium">Player ID Label</label>
                          <input
                            type="text"
                            value={gameFormData.playerIdLabel}
                            onChange={(e) => setGameFormData({ ...gameFormData, playerIdLabel: e.target.value })}
                            placeholder="User ID"
                            className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 text-xs text-[#1E1B4B]"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Submit buttons */}
                  <div className="pt-2 flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setGameModalOpen(false)}
                      className="px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition cursor-pointer"
                    >
                      បោះបង់ (Cancel)
                    </button>
                    <button
                      type="submit"
                      disabled={savingGame}
                      className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#9333EA] hover:brightness-105 text-white font-bold text-xs shadow-md shadow-purple-500/25 transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {savingGame && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{editingGame ? 'រក្សាទុកការកែប្រែ' : '+ បង្កើតហ្គេមថ្មី'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* MODAL: MANAGE PRODUCTS (DENOMINATIONS) */}
          {/* ========================================================= */}
          {productModalGame && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-md animate-in fade-in duration-200"
              role="dialog"
              aria-modal="true"
              aria-labelledby="product-modal-title"
            >
              <div className="bg-white/95 backdrop-blur-2xl border border-white/90 rounded-[28px] w-full max-w-4xl p-6 sm:p-7 shadow-[0_24px_64px_rgba(124,58,237,0.2)] space-y-6 max-h-[92vh] overflow-y-auto">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-purple-100 pb-3.5">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl p-[2px] bg-gradient-to-tr from-purple-400 to-pink-400 overflow-hidden flex items-center justify-center shrink-0 shadow-sm">
                      {productModalGame.iconUrl ? (
                        <img
                          src={productModalGame.iconUrl}
                          alt=""
                          className="w-full h-full object-cover rounded-[14px]"
                        />
                      ) : (
                        <Gamepad2 className="w-6 h-6 text-white" />
                      )}
                    </div>
                    <div>
                      <h3 id="product-modal-title" className="font-bold text-[#1E1B4B] text-base sm:text-lg">
                        គ្រប់គ្រងកញ្ចប់តម្លៃ: {productModalGame.name}
                      </h3>
                      <p className="text-[11px] font-mono text-purple-600 font-semibold">{productModalGame.code}</p>
                    </div>
                  </div>

                  <button
                    onClick={() => setProductModalGame(null)}
                    className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                    aria-label="Close dialog"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Add / Edit Product Form */}
                <div className="bg-purple-50/50 border border-purple-100 rounded-2xl p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-[#1E1B4B] text-xs sm:text-sm flex items-center gap-2">
                      {editingProductId ? (
                        <>
                          <Edit className="w-4 h-4 text-purple-600" />
                          <span className="text-purple-700 font-bold">
                            កែប្រែកញ្ចប់ទំនិញ (Editing SKU: <span className="font-mono text-[#1E1B4B]">{productFormData.code}</span>)
                          </span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4 text-emerald-600" />
                          <span>បន្ថែមទំនិញ/កញ្ចប់ថ្មី (Add New Product / Denomination)</span>
                        </>
                      )}
                    </h4>

                    {editingProductId && (
                      <button
                        type="button"
                        onClick={cancelEditProduct}
                        className="text-xs text-purple-600 hover:text-purple-800 underline font-semibold cursor-pointer"
                      >
                        បោះបង់ការកែប្រែ (បង្កើតថ្មី)
                      </button>
                    )}
                  </div>

                  {/* Provider Switch for Product */}
                  <div className="bg-white border border-purple-200/80 rounded-2xl p-3.5 space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#1E1B4B] flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-500" />
                        <span>ជ្រើសរើស Provider Stock API សម្រាប់កញ្ចប់នេះ (Provider Switch)</span>
                      </span>
                      <span className="text-[11px] font-mono">
                        ប្រភពស្តុក:{' '}
                        <span
                          className={`font-bold ${
                            productFormData.provider === 'JLA'
                              ? 'text-amber-600'
                              : productFormData.provider === 'SORATOPUP_PARTNER'
                              ? 'text-emerald-600'
                              : 'text-cyan-600'
                          }`}
                        >
                          {productFormData.provider === 'JLA'
                            ? '⚡ JLASTORE'
                            : productFormData.provider === 'SORATOPUP_PARTNER'
                            ? '🚀 SoraPartner'
                            : '❄️ FrozenYuki'}
                        </span>
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setProductFormData({ ...productFormData, provider: 'FROZENYUKI' })}
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border cursor-pointer ${
                          productFormData.provider === 'FROZENYUKI'
                            ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white border-cyan-500 shadow-sm'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span>❄️ FrozenYuki</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductFormData({ ...productFormData, provider: 'JLA' })}
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border cursor-pointer ${
                          productFormData.provider === 'JLA'
                            ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border-amber-400 shadow-sm'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span>⚡ JLASTORE</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductFormData({ ...productFormData, provider: 'SORATOPUP_PARTNER' })}
                        className={`py-2 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border cursor-pointer ${
                          productFormData.provider === 'SORATOPUP_PARTNER'
                            ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-500 shadow-sm'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span>🚀 SoraPartner</span>
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleSaveProduct} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    {/* Item Logo Upload / URL */}
                    <div className="sm:col-span-2 lg:col-span-4 bg-white border border-purple-200/80 rounded-2xl p-3 shadow-2xs">
                      <label className="block text-[#1E1B4B] font-semibold mb-1.5 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-purple-600" />
                          <span>រូបតំណាងកញ្ចប់ទំនិញ (Item Logo / Icon)</span>
                        </span>
                        <span className="text-[10px] text-[#64748B]">PNG, JPG, WEBP (បង្ហាញលើទំព័រ Categories & Dashboard)</span>
                      </label>
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-purple-50 border border-purple-200 overflow-hidden flex items-center justify-center shrink-0 relative shadow-2xs">
                          {productLogoPreview || productFormData.iconUrl ? (
                            <img
                              src={productLogoPreview || productFormData.iconUrl}
                              alt="Logo"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Gem className="w-5 h-5 text-purple-400" />
                          )}
                          {uploadingProductLogo && (
                            <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
                              <Loader2 className="w-4 h-4 text-purple-600 animate-spin" />
                            </div>
                          )}
                        </div>

                        <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="file"
                            ref={productFileInputRef}
                            onChange={handleProductFileChange}
                            accept="image/*"
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={uploadingProductLogo}
                            onClick={() => productFileInputRef.current?.click()}
                            className="px-3.5 py-2 rounded-xl bg-purple-100 text-purple-700 hover:bg-purple-200 font-semibold flex items-center justify-center gap-1.5 transition text-xs shrink-0 cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>{uploadingProductLogo ? 'កំពុង Upload...' : 'Upload រូបពីម៉ាស៊ីន'}</span>
                          </button>
                          <input
                            type="text"
                            placeholder="ឬបញ្ចូល URL រូបភាពដោយផ្ទាល់ (e.g. /api/v1/avatar/games/...)"
                            value={productFormData.iconUrl}
                            onChange={(e) => {
                              setProductFormData({ ...productFormData, iconUrl: e.target.value });
                              setProductLogoPreview(e.target.value);
                            }}
                            className="flex-1 h-10 px-3 rounded-xl bg-white border border-purple-200 text-xs text-[#1E1B4B] placeholder-slate-400 focus:outline-none focus:border-purple-600 font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[#1E1B4B] font-semibold mb-1">Code សម្គាល់ (SKU) *</label>
                      <input
                        type="text"
                        required
                        disabled={!!editingProductId}
                        placeholder="e.g. ff-100, ml-86"
                        value={productFormData.code}
                        onChange={(e) => setProductFormData({ ...productFormData, code: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 text-[#1E1B4B] font-mono focus:outline-none focus:border-purple-600 disabled:opacity-50"
                      />
                    </div>

                    <div>
                      <label className="block text-[#1E1B4B] font-semibold mb-1">ឈ្មោះកញ្ចប់ទំនិញ *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 100 Diamonds"
                        value={productFormData.name}
                        onChange={(e) => setProductFormData({ ...productFormData, name: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 text-[#1E1B4B] focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    <div>
                      <label className="block text-[#1E1B4B] font-semibold mb-1">តម្លៃដើម Provider Cost ($)</label>
                      <input
                        type="number"
                        step="0.0001"
                        placeholder="0.80"
                        value={productFormData.providerPrice}
                        onChange={(e) => setProductFormData({ ...productFormData, providerPrice: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 text-[#1E1B4B] font-mono focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    <div>
                      <label className="block text-[#1E1B4B] font-semibold mb-1">តម្លៃលក់ Reseller Price ($) *</label>
                      <input
                        type="number"
                        step="0.0001"
                        required
                        placeholder="1.00"
                        value={productFormData.resellerPrice}
                        onChange={(e) => setProductFormData({ ...productFormData, resellerPrice: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 text-[#1E1B4B] font-mono focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    {/* Dynamic Provider Game Code & Item Code Fields */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[#1E1B4B] font-semibold">
                          {productFormData.provider === 'JLA'
                            ? 'JLASTORE Game Code'
                            : productFormData.provider === 'SORATOPUP_PARTNER'
                            ? 'SoraPartner Game Code (Field "game")'
                            : 'FrozenYuki Game Code (Field "game")'}
                        </label>
                        <span className="text-[10px] text-purple-700 font-mono font-bold">
                          game
                        </span>
                      </div>
                      <input
                        type="text"
                        placeholder={
                          productFormData.provider === 'SORATOPUP_PARTNER'
                            ? 'e.g. ff_my, ff_sg, smile (ទុកទទេ = ប្រើតាម Game)'
                            : 'ទុកទទេ = ប្រើតាម Game'
                        }
                        value={productFormData.providerGameCode}
                        onChange={(e) => setProductFormData({ ...productFormData, providerGameCode: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 text-[#1E1B4B] text-xs font-mono placeholder-slate-400 focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[#1E1B4B] font-semibold">
                          {productFormData.provider === 'JLA'
                            ? 'JLASTORE Item ID (Field "item_id")'
                            : productFormData.provider === 'SORATOPUP_PARTNER'
                            ? 'SoraPartner Product Code (Field "code")'
                            : 'FrozenYuki Item Code (Field "code")'}
                        </label>
                        <span className="text-[10px] text-purple-700 font-mono font-bold">
                          {productFormData.provider === 'JLA'
                            ? 'jla: item_id'
                            : productFormData.provider === 'SORATOPUP_PARTNER'
                            ? 'partner: code'
                            : 'yuki: code'}
                        </span>
                      </div>
                      <input
                        type="text"
                        placeholder={
                          productFormData.provider === 'JLA'
                            ? 'e.g. 15, 28, 102 (លេខ ID ក្នុង JLASTORE API)'
                            : productFormData.provider === 'SORATOPUP_PARTNER'
                            ? 'e.g. 100, weekly, weeklylite, 86'
                            : 'e.g. 100, weekly, 86, 257'
                        }
                        value={productFormData.providerProductId}
                        onChange={(e) => setProductFormData({ ...productFormData, providerProductId: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 text-[#1E1B4B] text-xs font-mono placeholder-slate-400 focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    <div>
                      <label className="block text-[#1E1B4B] font-semibold mb-1 flex items-center justify-between">
                        <span>Slot (ទីតាំង Slot) *</span>
                        <span className="text-[10px] text-purple-600 font-mono">e.g. 1, 2, 3</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        placeholder="1"
                        value={productFormData.slot}
                        onChange={(e) => setProductFormData({ ...productFormData, slot: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 text-[#1E1B4B] font-mono focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    <div>
                      <label className="block text-[#1E1B4B] font-semibold mb-1">ស្ថានភាពស្តុក</label>
                      <select
                        value={productFormData.status}
                        onChange={(e) => setProductFormData({ ...productFormData, status: e.target.value as any })}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-purple-200 text-[#1E1B4B] text-xs"
                      >
                        <option value="AVAILABLE">AVAILABLE (មានស្តុក)</option>
                        <option value="OUT_OF_STOCK">OUT OF STOCK (ដាច់ស្តុក)</option>
                        <option value="DISABLED">DISABLED (បិទចោល)</option>
                      </select>
                    </div>

                    <div className="flex items-end gap-2">
                      {editingProductId && (
                        <button
                          type="button"
                          onClick={cancelEditProduct}
                          className="h-10 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition cursor-pointer"
                        >
                          បោះបង់
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={submittingProduct}
                        className={`flex-1 h-10 px-4 rounded-xl text-white font-bold text-xs transition flex items-center justify-center gap-1.5 shadow-md disabled:opacity-50 cursor-pointer ${
                          editingProductId
                            ? 'bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700'
                            : 'bg-emerald-600 hover:bg-emerald-700'
                        }`}
                      >
                        {submittingProduct ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : editingProductId ? (
                          <Edit className="w-4 h-4" />
                        ) : (
                          <Plus className="w-4 h-4" />
                        )}
                        <span>{editingProductId ? 'រក្សាទុកការកែប្រែ' : '+ បន្ថែមកញ្ចប់'}</span>
                      </button>
                    </div>
                  </form>
                </div>

                {/* Existing Products List with Slots View & Table View */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h4 className="font-bold text-[#1E1B4B] text-xs sm:text-sm flex items-center gap-2">
                      <span>បញ្ជីកញ្ចប់ទំនិញទាំងអស់ ({productModalGame.products?.length || 0})</span>
                      <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700 border border-purple-200 font-bold">
                        តម្រៀបតាម Slot
                      </span>
                    </h4>

                    {/* View Switcher: Slots Grid vs Table */}
                    <div className="flex items-center gap-1 bg-purple-100/60 p-1 rounded-xl border border-purple-200">
                      <button
                        type="button"
                        onClick={() => setProductViewMode('slots')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                          productViewMode === 'slots'
                            ? 'bg-white text-purple-700 shadow-sm'
                            : 'text-slate-600 hover:text-[#1E1B4B]'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>ទិដ្ឋភាព Slots</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductViewMode('table')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                          productViewMode === 'table'
                            ? 'bg-white text-purple-700 shadow-sm'
                            : 'text-slate-600 hover:text-[#1E1B4B]'
                        }`}
                      >
                        <span>តារាង Table</span>
                      </button>
                    </div>
                  </div>

                  {productViewMode === 'slots' ? (
                    /* Slots Grid View */
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {productModalGame.products && productModalGame.products.length > 0 ? (
                        [...productModalGame.products]
                          .sort((a, b) => (a.slot || 1) - (b.slot || 1))
                          .map((p) => {
                            const cost = parseFloat(p.providerPrice || '0');
                            const sell = parseFloat(p.resellerPrice || '0');
                            const margin = sell - cost;
                            const prov = p.provider || productModalGame.provider || 'FROZENYUKI';
                            const isJLA = prov === 'JLA';
                            const isPartner = prov === 'SORATOPUP_PARTNER';
                            return (
                              <div
                                key={p.id}
                                className="bg-white border border-purple-100 hover:border-purple-300 rounded-2xl p-4 shadow-sm hover:shadow-md space-y-3 transition group relative"
                              >
                                {/* Slot Badge Header */}
                                <div className="flex items-center justify-between">
                                  <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 font-mono font-bold text-[11px] flex items-center gap-1">
                                    <Layers className="w-3 h-3 text-purple-600" />
                                    <span>SLOT #{p.slot || 1}</span>
                                  </span>

                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleQuickToggleProvider(p)}
                                      title="ចុចដើម្បីប្តូរ Provider"
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                                        isJLA
                                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                                          : isPartner
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          : 'bg-cyan-50 text-cyan-700 border-cyan-200'
                                      }`}
                                    >
                                      {isJLA ? '⚡ JLA' : isPartner ? '🚀 Partner' : '❄️ Yuki'}
                                    </button>

                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                        p.status === 'AVAILABLE'
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          : 'bg-amber-50 text-amber-700 border-amber-200'
                                      }`}
                                    >
                                      {p.status === 'AVAILABLE' ? 'មានស្តុក' : 'ដាច់ស្តុក'}
                                    </span>
                                  </div>
                                </div>

                                {/* Product Info */}
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 overflow-hidden flex items-center justify-center shrink-0">
                                    {p.iconUrl ? (
                                      <img src={p.iconUrl} alt={p.name} className="w-full h-full object-cover" />
                                    ) : (
                                      <Gem className="w-5 h-5 text-purple-400" />
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <h5 className="font-bold text-[#1E1B4B] text-xs truncate group-hover:text-purple-700 transition">
                                      {p.name}
                                    </h5>
                                    <p className="font-mono text-[10px] text-purple-600 truncate font-semibold">
                                      SKU: {p.code}
                                    </p>
                                  </div>
                                </div>

                                {/* Pricing Breakdown */}
                                <div className="bg-purple-50/60 rounded-xl p-2.5 border border-purple-100 grid grid-cols-2 gap-1 text-[11px]">
                                  <div>
                                    <span className="text-[10px] text-slate-500 block">ដើម (Cost):</span>
                                    <span className="font-mono text-slate-700 font-medium">${cost.toFixed(2)}</span>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-[10px] text-slate-500 block">លក់ (Reseller):</span>
                                    <span className="font-mono font-bold text-emerald-600">${sell.toFixed(2)}</span>
                                  </div>
                                </div>

                                {/* Actions Bar */}
                                <div className="pt-2 border-t border-purple-100 flex items-center justify-between">
                                  <span className="text-[11px] font-mono text-purple-700 font-bold">
                                    ចំណេញ: +${margin.toFixed(2)}
                                  </span>

                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => startEditProduct(p)}
                                      className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                                    >
                                      <Edit className="w-3 h-3" />
                                      <span>កែប្រែ</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleProductStatus(p)}
                                      title="ប្តូរស្ថានភាពស្តុក"
                                      className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                                    >
                                      {p.status === 'AVAILABLE' ? (
                                        <ToggleRight className="w-4 h-4 text-emerald-600" />
                                      ) : (
                                        <ToggleLeft className="w-4 h-4 text-slate-400" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteProduct(p.id)}
                                      title="លុបទំនិញ"
                                      className="p-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                      ) : (
                        <div className="col-span-full py-8 text-center text-slate-500 text-xs">
                          មិនទាន់មានកញ្ចប់ទំនិញនៅឡើយទេ។
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Table View with Slot Column */
                    <div className="overflow-x-auto rounded-2xl border border-purple-100 shadow-2xs">
                      <table className="w-full text-left text-xs bg-white">
                        <thead className="bg-purple-50 text-purple-900 font-bold uppercase text-[10px] border-b border-purple-100">
                          <tr>
                            <th className="py-3 px-3.5">Slot</th>
                            <th className="py-3 px-3.5">Code</th>
                            <th className="py-3 px-3.5">ឈ្មោះកញ្ចប់</th>
                            <th className="py-3 px-3.5">Provider Stock & Item Code</th>
                            <th className="py-3 px-3.5">តម្លៃ Provider</th>
                            <th className="py-3 px-3.5">តម្លៃ Reseller</th>
                            <th className="py-3 px-3.5">ចំណេញ (Margin)</th>
                            <th className="py-3 px-3.5">ស្ថានភាព</th>
                            <th className="py-3 px-3.5 text-right">សកម្មភាព</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-purple-50">
                          {productModalGame.products && productModalGame.products.length > 0 ? (
                            [...productModalGame.products]
                              .sort((a, b) => (a.slot || 1) - (b.slot || 1))
                              .map((p) => {
                                const cost = parseFloat(p.providerPrice || '0');
                                const sell = parseFloat(p.resellerPrice || '0');
                                const margin = sell - cost;
                                const prov = p.provider || productModalGame.provider || 'FROZENYUKI';
                                const isJLA = prov === 'JLA';
                                const isPartner = prov === 'SORATOPUP_PARTNER';
                                return (
                                  <tr key={p.id} className="hover:bg-purple-50/40 transition">
                                    <td className="py-2.5 px-3.5">
                                      <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-mono font-bold text-[11px]">
                                        Slot {p.slot || 1}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3.5 font-mono font-medium text-purple-700">{p.code}</td>
                                    <td className="py-2.5 px-3.5 font-semibold text-[#1E1B4B]">
                                      <div className="flex items-center gap-2.5">
                                        <div className="w-8 h-8 rounded-xl bg-purple-50 border border-purple-100 overflow-hidden flex items-center justify-center shrink-0">
                                          {p.iconUrl ? (
                                            <img src={p.iconUrl} alt={p.name} className="w-full h-full object-cover" />
                                          ) : (
                                            <Gem className="w-4 h-4 text-purple-400" />
                                          )}
                                        </div>
                                        <span className="truncate">{p.name}</span>
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3.5">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <button
                                          type="button"
                                          onClick={() => handleQuickToggleProvider(p)}
                                          title="ចុចទីនេះដើម្បីប្តូរ Provider រវាង FrozenYuki, JLASTORE និង SoraPartner"
                                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer flex items-center gap-1 ${
                                            isJLA
                                              ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                                              : isPartner
                                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                              : 'bg-cyan-50 text-cyan-700 border-cyan-200 hover:bg-cyan-100'
                                          }`}
                                        >
                                          <span>{isJLA ? '⚡ JLA' : isPartner ? '🚀 Partner' : '❄️ Yuki'}</span>
                                          <RefreshCw className="w-2.5 h-2.5 opacity-60" />
                                        </button>
                                        <span className="font-mono text-[11px] text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                          {p.providerGameCode ? `game: ${p.providerGameCode} • ` : ''}
                                          {p.providerProductId ? (
                                            `${isJLA ? 'id' : 'code'}: ${p.providerProductId}`
                                          ) : (
                                            <span className="text-slate-400 italic">ប្រើ Code SKU</span>
                                          )}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3.5 font-mono text-slate-600">${cost.toFixed(4)}</td>
                                    <td className="py-2.5 px-3.5 font-mono font-bold text-emerald-600">${sell.toFixed(4)}</td>
                                    <td className="py-2.5 px-3.5 font-mono font-bold text-purple-700">
                                      +${margin.toFixed(4)}
                                    </td>
                                    <td className="py-2.5 px-3.5">
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                          p.status === 'AVAILABLE'
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                            : p.status === 'OUT_OF_STOCK'
                                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                                            : 'bg-rose-50 text-rose-700 border-rose-200'
                                        }`}
                                      >
                                        {p.status}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3.5 text-right space-x-1.5 whitespace-nowrap">
                                      <button
                                        onClick={() => startEditProduct(p)}
                                        title="កែប្រែព័ត៌មានកញ្ចប់ទំនិញ"
                                        className="p-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 transition cursor-pointer"
                                      >
                                        <Edit className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        onClick={() => handleToggleProductStatus(p)}
                                        title="ប្តូរស្ថានភាពស្តុក"
                                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                                      >
                                        {p.status === 'AVAILABLE' ? (
                                          <ToggleRight className="w-3.5 h-3.5 text-emerald-600" />
                                        ) : (
                                          <ToggleLeft className="w-3.5 h-3.5 text-slate-400" />
                                        )}
                                      </button>
                                      <button
                                        onClick={() => handleDeleteProduct(p.id)}
                                        title="លុបទំនិញ"
                                        className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })
                        ) : (
                          <tr>
                            <td colSpan={9} className="py-8 text-center text-slate-500">
                              មិនទាន់មានកញ្ចប់ទំនិញនៅឡើយទេ។ សូមបន្ថែមទម្រង់ខាងលើ!
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
          )}
        </main>
      </div>
    </AuthGuard>
  );
}
