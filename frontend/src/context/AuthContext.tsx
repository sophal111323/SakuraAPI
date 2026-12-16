'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

export interface User {
  id: string;
  email: string;
  googleId?: string;
  telegram?: string;
  username?: string | null;
  usernameChangedAt?: string | null;
  displayName?: string | null;
  name: string;
  role: 'ADMIN' | 'RESELLER';
  status: 'ACTIVE' | 'SUSPENDED' | 'PENDING';
  avatarUrl?: string | null;
  avatarRemoved?: boolean;
}

export interface Reseller {
  id: string;
  googleId?: string;
  telegram?: string;
  balance: string;
  currency: string;
  companyName?: string;
  pricingTier?: string;
  avatarUrl?: string | null;
}

interface AuthContextType {
  user: User | null;
  reseller: Reseller | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string, turnstileToken?: string) => Promise<{ success: boolean; error?: string; requires2FA?: boolean; tempToken?: string; expiresIn?: number; adminTelegramId?: string; message?: string }>;
  verifyAdmin2fa: (tempToken: string, code: string) => Promise<{ success: boolean; error?: string }>;
  resendAdmin2fa: (tempToken: string) => Promise<{ success: boolean; error?: string }>;
  register: (data: { telegram: string; email?: string; password: string; name: string; companyName?: string }) => Promise<{ success: boolean; error?: string }>;
  googleAuth: (params: { credential?: string; code?: string; redirectUri?: string }) => Promise<{ success: boolean; error?: string }>;
  telegramAuth: (telegramData: any) => Promise<{ success: boolean; error?: string }>;
  telegramOidcAuth: (code: string, redirectUri: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
  updateLocalProfile: (partialUser: Partial<User>, partialReseller?: Partial<Reseller>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [reseller, setReseller] = useState<Reseller | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

  const refreshProfile = async () => {
    const savedToken = localStorage.getItem('sakura_token');
    if (!savedToken) {
      setUser(null);
      setReseller(null);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`${API_URL}/auth/me`, {
        headers: {
          Authorization: `Bearer ${savedToken}`,
        },
      });

      if (res.ok) {
        const json = await res.json();
        const data = json.data || json;
        setUser({
          id: data.id,
          email: data.email,
          googleId: data.googleId,
          telegram: data.telegram,
          username: data.username,
          usernameChangedAt: data.usernameChangedAt,
          displayName: data.displayName || data.name,
          name: data.displayName || data.name,
          role: data.role,
          status: data.status,
          avatarUrl: data.avatarUrl ?? null,
          avatarRemoved: Boolean(data.avatarRemoved),
        });
        if (data.reseller) {
          setReseller(data.reseller);
        }
        setToken(savedToken);
      } else if (res.status === 401) {
        // Only log out if token is actually unauthorized/invalid/expired
        console.warn('[AuthContext] Token expired or invalid (401), logging out.');
        logout();
      } else {
        // On 429, 500, 502, 503, or temporary errors, KEEP the existing session!
        console.warn(`[AuthContext] /auth/me returned status ${res.status}, keeping existing session.`);
      }
    } catch (err) {
      // Offline or network glitch: keep session
      console.warn('[AuthContext] Network error during profile refresh, keeping existing session.', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshProfile();
    // Real-time profile and balance sync every 25 seconds
    const interval = setInterval(() => {
      const saved = typeof window !== 'undefined' ? localStorage.getItem('sakura_token') : null;
      if (saved) {
        refreshProfile();
      }
    }, 25000);
    return () => clearInterval(interval);
  }, []);

  const login = async (email: string, password: string, turnstileToken?: string) => {
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, turnstileToken }),
      });

      const json = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: json.error?.message || json.message || 'Login failed',
        };
      }

      const payload = json.data || json;

      // Handle Admin 2FA Requirement
      if (payload.requires2FA) {
        return {
          success: false,
          requires2FA: true,
          tempToken: payload.tempToken,
          expiresIn: payload.expiresIn,
          adminTelegramId: payload.adminTelegramId,
          message: payload.message,
        };
      }

      const receivedToken = payload.accessToken;

      localStorage.setItem('sakura_token', receivedToken);
      setToken(receivedToken);
      setUser(payload.user);
      setReseller(payload.reseller || null);

      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Network error connecting to backend',
      };
    }
  };

  const verifyAdmin2fa = async (tempToken: string, code: string) => {
    try {
      const res = await fetch(`${API_URL}/auth/admin/verify-2fa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tempToken, code }),
      });

      const json = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: json.error?.message || json.message || '2FA verification failed',
        };
      }

      const payload = json.data || json;
      const receivedToken = payload.accessToken;

      localStorage.setItem('sakura_token', receivedToken);
      setToken(receivedToken);
      setUser(payload.user);
      setReseller(payload.reseller || null);

      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Network error connecting to backend',
      };
    }
  };

  const resendAdmin2fa = async (tempToken: string) => {
    try {
      const res = await fetch(`${API_URL}/auth/admin/resend-2fa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tempToken }),
      });

      const json = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: json.error?.message || json.message || 'Failed to resend 2FA code',
        };
      }

      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Network error connecting to backend',
      };
    }
  };

  const register = async (data: { telegram: string; email?: string; password: string; name: string; companyName?: string }) => {
    try {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      const json = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: json.error?.message || json.message || 'Registration failed',
        };
      }

      const payload = json.data || json;
      const receivedToken = payload.accessToken;

      localStorage.setItem('sakura_token', receivedToken);
      setToken(receivedToken);
      setUser(payload.user);
      setReseller(payload.reseller || null);

      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Network error connecting to backend',
      };
    }
  };

  const telegramAuth = async (telegramData: any) => {
    try {
      const res = await fetch(`${API_URL}/auth/telegram`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(telegramData),
      });

      const json = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: json.error?.message || json.message || 'Telegram authentication failed',
        };
      }

      const payload = json.data || json;
      const receivedToken = payload.accessToken;

      localStorage.setItem('sakura_token', receivedToken);
      setToken(receivedToken);
      setUser(payload.user);
      setReseller(payload.reseller || null);

      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Network error connecting to backend',
      };
    }
  };

  const telegramOidcAuth = async (code: string, redirectUri: string) => {
    try {
      const res = await fetch(`${API_URL}/auth/telegram/oidc`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, redirectUri }),
      });

      const json = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: json.error?.message || json.message || 'Telegram OpenID authentication failed',
        };
      }

      const payload = json.data || json;
      const receivedToken = payload.accessToken;

      localStorage.setItem('sakura_token', receivedToken);
      setToken(receivedToken);
      setUser(payload.user);
      setReseller(payload.reseller || null);

      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Network error connecting to backend',
      };
    }
  };

  const googleAuth = async (params: { credential?: string; code?: string; redirectUri?: string }) => {
    try {
      const res = await fetch(`${API_URL}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });

      const json = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: json.error?.message || json.message || 'Google authentication failed',
        };
      }

      const payload = json.data || json;
      const receivedToken = payload.accessToken;

      localStorage.setItem('sakura_token', receivedToken);
      setToken(receivedToken);
      setUser(payload.user);
      setReseller(payload.reseller || null);

      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Network error connecting to backend',
      };
    }
  };

  const logout = () => {
    localStorage.removeItem('sakura_token');
    setToken(null);
    setUser(null);
    setReseller(null);
  };

  const updateLocalProfile = (partialUser: Partial<User>, partialReseller?: Partial<Reseller>) => {
    setUser((prev) => (prev ? { ...prev, ...partialUser } : prev));
    if (partialReseller) {
      setReseller((prev) => (prev ? { ...prev, ...partialReseller } : prev));
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        reseller,
        token,
        loading,
        login,
        verifyAdmin2fa,
        resendAdmin2fa,
        register,
        googleAuth,
        telegramAuth,
        telegramOidcAuth,
        logout,
        refreshProfile,
        updateLocalProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
