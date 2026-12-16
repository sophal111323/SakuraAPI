'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { User, Reseller } from '@/context/AuthContext';
import {
  X,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ZoomIn,
  ZoomOut,
  Move,
  Check,
  Sparkles,
  CalendarClock,
  Camera,
} from 'lucide-react';

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const RESERVED_WORDS = new Set([
  'admin',
  'support',
  'sakura',
  'sakuraapi',
  'api',
  'root',
  'system',
  'official',
  'staff',
]);
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const CROP_VIEWPORT_SIZE = 220;
const OUTPUT_AVATAR_SIZE = 256;

export interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: User;
  reseller: Reseller | null;
  token: string | null;
  apiUrl: string;
  currentAvatarSrc: string | null;
  currentUsername: string;
  initialSelectedFile?: File | null;
  onClearInitialFile?: () => void;
  updateLocalProfile: (partialUser: Partial<User>, partialReseller?: Partial<Reseller>) => void;
  refreshProfile: () => Promise<void>;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export default function EditProfileModal({
  open,
  onClose,
  user,
  reseller,
  token,
  apiUrl,
  currentAvatarSrc,
  currentUsername,
  initialSelectedFile,
  onClearInitialFile,
  updateLocalProfile,
  refreshProfile,
  onToast,
}: EditProfileModalProps) {
  const [mounted, setMounted] = useState(false);

  // Form fields
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');

  // Avatar state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [croppedBlob, setCroppedBlob] = useState<Blob | null>(null);
  const [markedForRemoval, setMarkedForRemoval] = useState(false);

  // Interactive Square Cropper state (Zoom + Drag)
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [imageNaturalSize, setImageNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ startX: number; startY: number; origX: number; origY: number }>({
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const cropImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Live username availability state
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<{
    state: 'idle' | 'current' | 'available' | 'taken' | 'invalid';
    message: string;
  }>({ state: 'idle', message: '' });

  // Submission & error state
  const [saving, setSaving] = useState(false);
  const [uploadingAvatarStep, setUploadingAvatarStep] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Initialize modal state whenever opened
  useEffect(() => {
    if (!open) return;
    setDisplayName(user.displayName || user.name || '');
    const cleanCurrentUname = (currentUsername || '').replace(/^@+/, '').toLowerCase();
    setUsername(cleanCurrentUname);
    setPreviewUrl(currentAvatarSrc);
    setCroppedBlob(null);
    setMarkedForRemoval(false);
    setCropSourceUrl(null);
    setModalError(null);
    setUsernameStatus({
      state: 'current',
      message: 'Username បច្ចុប្បន្នរបស់អ្នក (Current username)',
    });
  }, [open, user, currentAvatarSrc, currentUsername]);

  // Handle file passed directly from the camera icon on the Settings card
  useEffect(() => {
    if (open && initialSelectedFile) {
      handleSelectFile(initialSelectedFile);
      if (onClearInitialFile) {
        onClearInitialFile();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialSelectedFile]);

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, onClose]);

  // Compute 7-day username cooldown info
  const cooldownInfo = React.useMemo(() => {
    if (!user.usernameChangedAt) {
      return { locked: false, nextDateFormatted: null };
    }
    const lastChangedMs = new Date(user.usernameChangedAt).getTime();
    if (Number.isNaN(lastChangedMs)) {
      return { locked: false, nextDateFormatted: null };
    }
    const nextAvailableMs = lastChangedMs + SEVEN_DAYS_MS;
    if (Date.now() < nextAvailableMs) {
      const nextDate = new Date(nextAvailableMs);
      const formatted = nextDate.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      return { locked: true, nextDateFormatted: formatted };
    }
    return { locked: false, nextDateFormatted: null };
  }, [user.usernameChangedAt]);

  // Validate & load selected image into interactive cropper
  const handleSelectFile = (file: File) => {
    setModalError(null);

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      const msg =
        'អនុញ្ញាតតែប្រភេទរូបភាព JPG, PNG, និង WebP ប៉ុណ្ណោះ / Only JPG, PNG, and WebP images are allowed.';
      setModalError(msg);
      onToast('error', msg);
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      const msg =
        'ទំហំរូបភាពធំពេក! អនុញ្ញាតត្រឹមតែ 2 MB ប៉ុណ្ណោះ / Image file size must not exceed 2 MB.';
      setModalError(msg);
      onToast('error', msg);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImageNaturalSize({ w: img.naturalWidth || 256, h: img.naturalHeight || 256 });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setCropSourceUrl(objectUrl);
      setMarkedForRemoval(false);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const msg = 'រូបភាពមិនអាចអានបាន សូមជ្រើសរើសរូបភាពផ្សេង / Could not read selected image file.';
      setModalError(msg);
      onToast('error', msg);
    };
    img.src = objectUrl;
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleSelectFile(file);
    }
    e.target.value = '';
  };

  // Clamp pan offset so the image always covers the square crop viewport
  const clampOffset = useCallback(
    (rawX: number, rawY: number, currentZoom: number) => {
      if (!imageNaturalSize) return { x: 0, y: 0 };
      const baseScale = Math.max(
        CROP_VIEWPORT_SIZE / imageNaturalSize.w,
        CROP_VIEWPORT_SIZE / imageNaturalSize.h,
      );
      const renderedW = imageNaturalSize.w * baseScale * currentZoom;
      const renderedH = imageNaturalSize.h * baseScale * currentZoom;
      const maxX = Math.max(0, (renderedW - CROP_VIEWPORT_SIZE) / 2);
      const maxY = Math.max(0, (renderedH - CROP_VIEWPORT_SIZE) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, rawX)),
        y: Math.min(maxY, Math.max(-maxY, rawY)),
      };
    },
    [imageNaturalSize],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.startX;
    const dy = e.clientY - dragStartRef.current.startY;
    setOffset(
      clampOffset(dragStartRef.current.origX + dx, dragStartRef.current.origY + dy, zoom),
    );
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.min(3, Math.max(1, nextZoom));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom));
  };

  // Generate 256x256 cropped Blob from current cropper state
  const generateCroppedAvatar = useCallback(async (): Promise<{
    blob: Blob;
    dataUrl: string;
  } | null> => {
    if (!cropImgRef.current || !imageNaturalSize) return null;

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_AVATAR_SIZE;
    canvas.height = OUTPUT_AVATAR_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const baseScale = Math.max(
      CROP_VIEWPORT_SIZE / imageNaturalSize.w,
      CROP_VIEWPORT_SIZE / imageNaturalSize.h,
    );
    const totalScale = baseScale * zoom;
    const renderedW = imageNaturalSize.w * totalScale;
    const renderedH = imageNaturalSize.h * totalScale;

    // Top-left of rendered image inside CROP_VIEWPORT_SIZE box
    const drawXInViewport = (CROP_VIEWPORT_SIZE - renderedW) / 2 + offset.x;
    const drawYInViewport = (CROP_VIEWPORT_SIZE - renderedH) / 2 + offset.y;

    const ratio = OUTPUT_AVATAR_SIZE / CROP_VIEWPORT_SIZE;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, OUTPUT_AVATAR_SIZE, OUTPUT_AVATAR_SIZE);
    ctx.drawImage(
      cropImgRef.current,
      drawXInViewport * ratio,
      drawYInViewport * ratio,
      renderedW * ratio,
      renderedH * ratio,
    );

    const dataUrl = canvas.toDataURL('image/webp', 0.92);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', 0.92),
    );

    if (!blob) return null;
    return { blob, dataUrl };
  }, [imageNaturalSize, zoom, offset]);

  const handleApplyCrop = async () => {
    const result = await generateCroppedAvatar();
    if (result) {
      setCroppedBlob(result.blob);
      setPreviewUrl(result.dataUrl);
      setCropSourceUrl(null);
      setMarkedForRemoval(false);
    }
  };

  const handleRemoveAvatarClick = () => {
    setCropSourceUrl(null);
    setCroppedBlob(null);
    setPreviewUrl(null);
    setMarkedForRemoval(true);
    setModalError(null);
  };

  // Debounced (450ms) live username availability check
  useEffect(() => {
    if (!open) return;
    const cleanCurrent = (currentUsername || '').replace(/^@+/, '').toLowerCase();
    const candidate = username.trim().replace(/^@+/, '').toLowerCase();

    if (candidate === cleanCurrent) {
      setCheckingUsername(false);
      setUsernameStatus({
        state: 'current',
        message: 'Username បច្ចុប្បន្នរបស់អ្នក (Current username)',
      });
      return;
    }

    // Client-side format pre-check before hitting server
    if (candidate.length < 3 || candidate.length > 20) {
      setCheckingUsername(false);
      setUsernameStatus({
        state: 'invalid',
        message: 'ត្រូវមានចន្លោះពី 3 ទៅ 20 តួអក្សរ (3–20 characters required)',
      });
      return;
    }

    if (!/^[a-z]/.test(candidate)) {
      setCheckingUsername(false);
      setUsernameStatus({
        state: 'invalid',
        message: 'ត្រូវចាប់ផ្តើមដោយអក្សរ a-z (Must start with a letter a–z)',
      });
      return;
    }

    if (!/^[a-z][a-z0-9_]{2,19}$/.test(candidate)) {
      setCheckingUsername(false);
      setUsernameStatus({
        state: 'invalid',
        message: 'ប្រើបានតែអក្សរតូច (a-z) លេខ (0-9) និង _ ប៉ុណ្ណោះ',
      });
      return;
    }

    if (RESERVED_WORDS.has(candidate)) {
      setCheckingUsername(false);
      setUsernameStatus({
        state: 'taken',
        message: 'Username នេះត្រូវបានរក្សាទុកដោយប្រព័ន្ធ (Reserved word)',
      });
      return;
    }

    setCheckingUsername(true);
    const timer = setTimeout(async () => {
      try {
        const authToken =
          token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);
        const res = await fetch(
          `${apiUrl}/profile/username-available?u=${encodeURIComponent(candidate)}`,
          {
            headers: {
              Authorization: `Bearer ${authToken}`,
            },
          },
        );
        const json = await res.json();
        const payload = json.data || json;

        if (!res.ok) {
          setUsernameStatus({
            state: 'invalid',
            message:
              json.error?.message || payload.reason || 'មិនអាចពិនិត្យ Username បានទេ',
          });
        } else if (payload.available) {
          setUsernameStatus({
            state: payload.isCurrent ? 'current' : 'available',
            message: payload.isCurrent
              ? 'Username បច្ចុប្បន្នរបស់អ្នក (Current username)'
              : 'អាចប្រើបាន (Available)',
          });
        } else {
          setUsernameStatus({
            state: 'taken',
            message: payload.reason || 'មានគេប្រើរួចហើយ (Already taken)',
          });
        }
      } catch {
        setUsernameStatus({
          state: 'idle',
          message: '',
        });
      } finally {
        setCheckingUsername(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [username, open, currentUsername, apiUrl, token]);

  // Validate display name client-side
  const validateDisplayNameClient = (raw: string): string | null => {
    if (/[<>'"&`\\/;{}()[\]]/.test(raw)) {
      return 'ឈ្មោះមិនអាចមានសញ្ញាពិសេស ឬកូដ HTML ឡើយ (No HTML/script characters allowed)';
    }
    const trimmed = raw.trim().replace(/\s+/g, ' ');
    if (trimmed.length < 2 || trimmed.length > 40) {
      return 'ឈ្មោះបង្ហាញត្រូវមានចន្លោះពី 2 ទៅ 40 តួអក្សរ (2–40 characters required)';
    }
    if (!/^[\u1780-\u17FF\u19E0-\u19FFa-zA-Z0-9 ]+$/.test(trimmed)) {
      return 'អនុញ្ញាតតែអក្សរខ្មែរ អង់គ្លេស លេខ និងដកឃ្លាប៉ុណ្ណោះ (Khmer, English, numbers, spaces only)';
    }
    return null;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const cleanName = displayName.trim().replace(/\s+/g, ' ');
    const nameErr = validateDisplayNameClient(displayName);
    if (nameErr) {
      setModalError(nameErr);
      return;
    }

    const cleanCurrentUname = (currentUsername || '').replace(/^@+/, '').toLowerCase();
    const cleanNextUname = username.trim().replace(/^@+/, '').toLowerCase();
    const isUsernameChanged = cleanNextUname !== cleanCurrentUname;
    const isNameChanged = cleanName !== (user.displayName || user.name || '').trim();

    if (isUsernameChanged) {
      if (cooldownInfo.locked) {
        setModalError(
          `អ្នកអាចប្តូរ Username ម្តងទៀតនៅថ្ងៃទី ${cooldownInfo.nextDateFormatted} (7-day cooldown active)`,
        );
        return;
      }
      if (usernameStatus.state === 'taken' || usernameStatus.state === 'invalid') {
        setModalError(usernameStatus.message || 'Username មិនត្រឹមត្រូវ ឬមានគេប្រើរួចហើយ');
        return;
      }
    }

    // If user is still in crop view, automatically apply their crop before saving
    let blobToUpload = croppedBlob;
    let optimisticAvatarUrl = previewUrl;
    if (cropSourceUrl && !blobToUpload) {
      const autoCropped = await generateCroppedAvatar();
      if (autoCropped) {
        blobToUpload = autoCropped.blob;
        optimisticAvatarUrl = autoCropped.dataUrl;
      }
    }

    const hasAvatarUpload = Boolean(blobToUpload);
    const hasAvatarDelete = markedForRemoval && !hasAvatarUpload && Boolean(currentAvatarSrc);

    if (!isNameChanged && !isUsernameChanged && !hasAvatarUpload && !hasAvatarDelete) {
      onClose();
      return;
    }

    // 1. Capture snapshot for rollback if backend request fails
    const prevUserSnapshot: User = { ...user };
    const prevResellerSnapshot: Reseller | null = reseller ? { ...reseller } : null;

    // 2. Apply Optimistic UI Update immediately across Settings, Header, and Sidebar
    updateLocalProfile(
      {
        name: cleanName,
        displayName: cleanName,
        username: cleanNextUname,
        ...(hasAvatarUpload
          ? { avatarUrl: optimisticAvatarUrl, avatarRemoved: false }
          : hasAvatarDelete
          ? { avatarUrl: null, avatarRemoved: true }
          : {}),
      },
      reseller
        ? {
            ...(hasAvatarUpload
              ? { avatarUrl: optimisticAvatarUrl }
              : hasAvatarDelete
              ? { avatarUrl: null }
              : {}),
          }
        : undefined,
    );

    setSaving(true);
    const authToken =
      token || (typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null);

    try {
      let latestServerPayload: any = null;

      // Step A: Upload new avatar if selected
      if (hasAvatarUpload && blobToUpload) {
        setUploadingAvatarStep(true);
        const formData = new FormData();
        formData.append('avatar', blobToUpload, 'avatar.webp');

        const uploadRes = await fetch(`${apiUrl}/profile/avatar`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${authToken}`,
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: formData,
        });

        const uploadJson = await uploadRes.json();
        if (!uploadRes.ok) {
          throw new Error(
            uploadJson.error?.message ||
              uploadJson.message ||
              'ការបង្ហោះរូបភាពបរាជ័យ (Failed to upload avatar)',
          );
        }
        latestServerPayload = uploadJson.data || uploadJson;
        setUploadingAvatarStep(false);
      } else if (hasAvatarDelete) {
        // Step B: Delete avatar if removed
        setUploadingAvatarStep(true);
        const delRes = await fetch(`${apiUrl}/profile/avatar`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${authToken}`,
            'X-Requested-With': 'XMLHttpRequest',
          },
        });

        const delJson = await delRes.json();
        if (!delRes.ok) {
          throw new Error(
            delJson.error?.message ||
              delJson.message ||
              'ការលុបរូបភាពបរាជ័យ (Failed to remove avatar)',
          );
        }
        latestServerPayload = delJson.data || delJson;
        setUploadingAvatarStep(false);
      }

      // Step C: Patch display name and/or username if modified
      if (isNameChanged || isUsernameChanged) {
        const patchBody: Record<string, string> = {};
        if (isNameChanged) patchBody.displayName = cleanName;
        if (isUsernameChanged) patchBody.username = cleanNextUname;

        const patchRes = await fetch(`${apiUrl}/profile`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify(patchBody),
        });

        const patchJson = await patchRes.json();
        if (!patchRes.ok) {
          throw new Error(
            patchJson.error?.message ||
              patchJson.message ||
              'ការកែប្រែប្រវត្តិរូបបរាជ័យ (Failed to update profile)',
          );
        }
        latestServerPayload = patchJson.data || patchJson;
      }

      // Commit canonical server state to AuthContext
      if (latestServerPayload?.user) {
        updateLocalProfile(
          {
            name: latestServerPayload.user.displayName || latestServerPayload.user.name,
            displayName: latestServerPayload.user.displayName || latestServerPayload.user.name,
            username: latestServerPayload.user.username,
            usernameChangedAt: latestServerPayload.user.usernameChangedAt,
            avatarUrl: latestServerPayload.user.avatarUrl ?? null,
            avatarRemoved: Boolean(latestServerPayload.user.avatarRemoved),
          },
          latestServerPayload.reseller
            ? {
                avatarUrl: latestServerPayload.reseller.avatarUrl ?? null,
              }
            : undefined,
        );
      }

      await refreshProfile();
      onToast(
        'success',
        'រក្សាទុកប្រវត្តិរូបដោយជោគជ័យ! (Profile updated successfully!)',
      );
      onClose();
    } catch (err: any) {
      // Rollback optimistic update on failure
      updateLocalProfile(prevUserSnapshot, prevResellerSnapshot || undefined);
      setUploadingAvatarStep(false);
      const errMsg =
        err.message || 'មានបញ្ហាក្នុងការរក្សាទុកប្រវត្តិរូប (Could not save profile changes)';
      setModalError(errMsg);
      onToast('error', errMsg);
    } finally {
      setSaving(false);
      setUploadingAvatarStep(false);
    }
  };

  if (!open || !mounted) return null;

  const initialLetter = (displayName.trim() || user.name || 'S').slice(0, 1).toUpperCase();

  // Compute CSS scale for live cropper preview
  const baseCropScale = imageNaturalSize
    ? Math.max(
        CROP_VIEWPORT_SIZE / imageNaturalSize.w,
        CROP_VIEWPORT_SIZE / imageNaturalSize.h,
      )
    : 1;

  return createPortal(
    <div
      className="fixed inset-0 z-[1050] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-purple-950/35 backdrop-blur-md animate-in fade-in duration-150"
      onClick={() => {
        if (!saving) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-profile-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sakura-card w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white/95 backdrop-blur-2xl border border-purple-200/80 ring-1 ring-white/95 shadow-[0_24px_60px_rgba(124,58,237,0.25)] p-5 pb-8 sm:p-6 max-h-[92vh] overflow-y-auto space-y-5 animate-in zoom-in-95 duration-150"
      >
        {/* Mobile Drag Handle Pill */}
        <div className="w-10 h-1 bg-purple-200 rounded-full mx-auto -mt-1 mb-2 sm:hidden" />

        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#7C3AED] text-white flex items-center justify-center shadow-[0_6px_16px_rgba(124,58,237,0.28)] shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="edit-profile-modal-title"
                className="text-base sm:text-lg font-extrabold text-[#1E1B4B] sakura-text-main"
              >
                Edit Profile (កែប្រែប្រវត្តិរូប)
              </h3>
              <p className="text-xs text-[#64748B] sakura-text-muted">
                Update your reseller logo, display name &amp; @username
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close Edit Profile modal"
            className="min-w-[44px] min-h-[44px] -mr-1 -mt-1 rounded-2xl flex items-center justify-center text-[#64748B] hover:text-[#1E1B4B] hover:bg-purple-50/80 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Alert inside Modal */}
        {modalError && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-red-50/95 border border-red-200 text-red-700 text-xs font-bold flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
            <span>{modalError}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-5">
          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileInputChange}
            className="hidden"
            aria-label="Select profile picture (JPG, PNG, or WebP)"
          />

          {/* 1. Avatar Preview OR Interactive Square Cropper */}
          <div className="sakura-subcard p-4 rounded-2xl bg-[#F8F7FF]/90 border border-purple-200/70 space-y-4">
            {cropSourceUrl && imageNaturalSize ? (
              /* Interactive Square Cropper (Zoom + Drag -> 256x256) */
              <div className="space-y-3.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#1E1B4B] sakura-text-main">
                  <span className="inline-flex items-center gap-1.5">
                    <Move className="w-3.5 h-3.5 text-[#7C3AED]" />
                    <span>តម្រឹមរូបភាព 1:1 (Drag &amp; Zoom to Crop 256×256)</span>
                  </span>
                  <span className="font-num text-[11px] font-extrabold text-[#7C3AED] bg-[#EDE9FE] px-2 py-0.5 rounded-full">
                    {Math.round(zoom * 100)}%
                  </span>
                </div>

                {/* Square Crop Viewport */}
                <div
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{
                    width: `${CROP_VIEWPORT_SIZE}px`,
                    height: `${CROP_VIEWPORT_SIZE}px`,
                    touchAction: 'none',
                  }}
                  className="relative mx-auto rounded-2xl overflow-hidden bg-[#1E1B4B]/10 border-2 border-[#7C3AED] shadow-[0_8px_28px_rgba(124,58,237,0.2)] cursor-grab active:cursor-grabbing select-none"
                >
                  <img
                    ref={cropImgRef}
                    src={cropSourceUrl}
                    alt="Crop preview"
                    draggable={false}
                    style={{
                      width: `${imageNaturalSize.w * baseCropScale * zoom}px`,
                      height: `${imageNaturalSize.h * baseCropScale * zoom}px`,
                      maxWidth: 'none',
                      transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
                    }}
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none select-none"
                  />
                  {/* Circular Avatar Guide Overlay */}
                  <div className="absolute inset-0 pointer-events-none rounded-full ring-[999px] ring-purple-950/35 border-2 border-white/90" />
                </div>

                {/* Zoom Slider Control */}
                <div className="flex items-center gap-3 px-2">
                  <button
                    type="button"
                    onClick={() => handleZoomChange(zoom - 0.15)}
                    aria-label="Zoom out"
                    className="min-w-[38px] min-h-[38px] rounded-xl bg-white border border-purple-200/80 flex items-center justify-center text-[#64748B] hover:text-[#7C3AED] transition"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.02}
                    value={zoom}
                    onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
                    aria-label="Crop zoom level"
                    className="w-full accent-[#7C3AED] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => handleZoomChange(zoom + 0.15)}
                    aria-label="Zoom in"
                    className="min-w-[38px] min-h-[38px] rounded-xl bg-white border border-purple-200/80 flex items-center justify-center text-[#64748B] hover:text-[#7C3AED] transition"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                </div>

                {/* Crop Actions */}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setCropSourceUrl(null)}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-purple-200/80 text-xs font-bold text-[#64748B] hover:text-[#1E1B4B] transition"
                  >
                    បោះបង់ (Cancel Crop)
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyCrop}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] text-white text-xs font-extrabold shadow-[0_4px_14px_rgba(124,58,237,0.28)] transition active:scale-95"
                  >
                    <Check className="w-4 h-4" />
                    <span>យល់ព្រមការកាត់រូប (Apply Crop)</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Standard Circular Avatar Preview + Upload / Remove Buttons */
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="relative group shrink-0">
                  <div className="w-24 h-24 rounded-full bg-gradient-to-br from-purple-500 to-violet-600 p-0.5 shadow-[0_8px_24px_rgba(124,58,237,0.28)] border-2 border-white overflow-hidden flex items-center justify-center">
                    {previewUrl && !markedForRemoval ? (
                      <img
                        src={previewUrl}
                        alt={displayName || user.name}
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      <span className="font-num text-3xl font-extrabold text-white select-none">
                        {initialLetter}
                      </span>
                    )}
                  </div>

                  {/* Uploading Spinner Overlay */}
                  {uploadingAvatarStep && (
                    <div className="absolute inset-0 rounded-full bg-purple-950/60 backdrop-blur-xs flex items-center justify-center">
                      <Loader2 className="w-6 h-6 text-white animate-spin" />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={saving}
                    aria-label="Choose new profile image"
                    className="absolute -bottom-1 -right-1 w-9 h-9 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] text-white border-2 border-white shadow-md flex items-center justify-center hover:scale-105 transition active:scale-95"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 text-center sm:text-left space-y-2.5">
                  <div>
                    <p className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main">
                      Profile Picture / Store Logo (រូបភាពតំណាង)
                    </p>
                    <p className="text-[11px] text-[#64748B] sakura-text-muted mt-0.5">
                      JPG, PNG, or WebP • Max 2 MB • Auto-cropped to 256×256 WebP
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={saving}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-purple-50/80 text-[#7C3AED] border border-purple-200/90 text-xs font-extrabold shadow-xs transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload new logo (បង្ហោះរូបថ្មី)</span>
                    </button>

                    {(previewUrl || currentAvatarSrc) && !markedForRemoval && (
                      <button
                        type="button"
                        onClick={handleRemoveAvatarClick}
                        disabled={saving}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50/90 hover:bg-red-100/80 text-[#EF4444] border border-red-200/80 text-xs font-bold transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove (លុបរូប)</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Display Name Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="edit-display-name"
                className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main"
              >
                Display Name (ឈ្មោះបង្ហាញ)
              </label>
              <span className="font-num text-[11px] font-semibold text-[#64748B] sakura-text-muted">
                {displayName.trim().length}/40
              </span>
            </div>

            <input
              id="edit-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={40}
              disabled={saving}
              placeholder="ឧទាហរណ៍៖ Sokphal Topup"
              className="sakura-subcard w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-purple-50/60 border border-purple-200/80 text-xs sm:text-sm font-bold text-[#1E1B4B] sakura-text-main placeholder:text-[#64748B]/60 focus:outline-none focus:ring-2 focus:ring-[#7C3AED] transition disabled:opacity-60"
            />

            <p className="text-[11px] text-[#64748B] sakura-text-muted px-0.5">
              2–40 តួអក្សរ (អក្សរខ្មែរ អង់គ្លេស លេខ និងដកឃ្លា) • ប្តូរបានរហូតដល់ 5 ដងក្នុងមួយថ្ងៃ
            </p>
          </div>

          {/* 3. Username Input with Leading "@" & Live Availability Check */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="edit-username"
                className="text-xs font-extrabold text-[#1E1B4B] sakura-text-main"
              >
                Username (ឈ្មោះគណនី @username)
              </label>

              {/* Live Availability Pill */}
              {checkingUsername ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7C3AED]">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>កំពុងពិនិត្យ... (Checking)</span>
                </span>
              ) : usernameStatus.state === 'available' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-extrabold text-[#10B981]">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{usernameStatus.message}</span>
                </span>
              ) : usernameStatus.state === 'taken' || usernameStatus.state === 'invalid' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-[11px] font-extrabold text-[#EF4444]">
                  <AlertCircle className="w-3 h-3" />
                  <span>{usernameStatus.message}</span>
                </span>
              ) : usernameStatus.state === 'current' ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748B] sakura-text-muted">
                  <span>{usernameStatus.message}</span>
                </span>
              ) : null}
            </div>

            <div
              className={`sakura-subcard flex items-center min-h-[44px] rounded-xl bg-purple-50/60 border transition focus-within:ring-2 focus-within:ring-[#7C3AED] ${
                usernameStatus.state === 'taken' || usernameStatus.state === 'invalid'
                  ? 'border-red-300'
                  : usernameStatus.state === 'available'
                  ? 'border-emerald-300'
                  : 'border-purple-200/80'
              } ${cooldownInfo.locked ? 'opacity-65 cursor-not-allowed' : ''}`}
            >
              <span className="pl-3.5 pr-1 font-mono text-sm font-extrabold text-[#7C3AED] select-none">
                @
              </span>
              <input
                id="edit-username"
                type="text"
                value={username}
                onChange={(e) =>
                  setUsername(e.target.value.replace(/^@+/, '').toLowerCase())
                }
                maxLength={20}
                disabled={saving || cooldownInfo.locked}
                placeholder="reseller_username"
                className="w-full min-h-[44px] pr-3.5 py-2.5 bg-transparent font-mono text-xs sm:text-sm font-bold text-[#1E1B4B] sakura-text-main placeholder:text-[#64748B]/60 focus:outline-none disabled:cursor-not-allowed"
              />
            </div>

            {cooldownInfo.locked ? (
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#D97706] bg-amber-50/90 border border-amber-200/80 px-3 py-2 rounded-xl">
                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  អ្នកអាចប្តូរ Username ម្តងទៀតនៅថ្ងៃទី{' '}
                  <strong className="underline">{cooldownInfo.nextDateFormatted}</strong>{' '}
                  (Can be changed once every 7 days)
                </span>
              </div>
            ) : (
              <p className="text-[11px] text-[#64748B] sakura-text-muted px-0.5">
                3–20 តួអក្សរ (a–z, 0–9, _), ត្រូវចាប់ផ្តើមដោយអក្សរ • អាចប្តូរបាន 1 ដងក្នុងរយៈពេល 7 ថ្ងៃ
              </p>
            )}
          </div>

          {/* 4. Action Buttons: Cancel & Save Changes (រក្សាទុក) */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-purple-50/90 hover:bg-purple-100/80 text-[#1E1B4B] sakura-text-main border border-purple-200/80 text-xs sm:text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] disabled:opacity-50"
            >
              Cancel (បោះបង់)
            </button>

            <button
              type="submit"
              disabled={
                saving ||
                checkingUsername ||
                (!cooldownInfo.locked &&
                  (usernameStatus.state === 'taken' ||
                    usernameStatus.state === 'invalid'))
              }
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] hover:from-[#7C3AED] hover:to-[#6D28D9] text-white text-xs sm:text-sm font-extrabold shadow-[0_8px_24px_rgba(124,58,237,0.3)] transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {uploadingAvatarStep
                      ? 'កំពុងបង្ហោះរូបភាព... (Uploading...)'
                      : 'កំពុងរក្សាទុក... (Saving...)'}
                  </span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Save Changes (រក្សាទុក)</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
