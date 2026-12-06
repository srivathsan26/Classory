import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { computeTenantThemeVars } from '../shared/scoring';
import type { BoardAffiliation } from '../shared/schoolRegistration';
import type { PlanTier, TenantBranding, UserProfile, UserRole } from '../shared/types';

export interface PublicTenantItem extends TenantBranding {
  needsAdminSetup?: boolean;
}

export interface SchoolRegistrationInput {
  schoolName: string;
  shortName: string;
  subdomain: string;
  board: BoardAffiliation;
  cityAddress: string;
  officialEmail: string;
  officialPhone: string;
  plan: PlanTier;
  primaryColor: string;
  logoUrl: string;
  aiEnabled: boolean;
  allowSelfSignup: boolean;
  codeLoopEnabled: boolean;
  adminName: string;
  adminRole: 'principal' | 'correspondent';
  adminEmail: string;
  adminPhone: string;
  adminPassword: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  tenant: TenantBranding | null;
  token: string | null;
  loading: boolean;
  demoMode: boolean;
  schoolContext: PublicTenantItem | null;
  apiFetch: <T>(url: string, init?: RequestInit) => Promise<T>;
  registerSchool: (payload: SchoolRegistrationInput) => Promise<{ user: UserProfile; tenant: TenantBranding }>;
  login: (
    identifier: string,
    password: string,
    tenantId?: string,
    schoolSubdomain?: string
  ) => Promise<UserProfile>;
  loginWithGoogle: (tenantId?: string, schoolSubdomain?: string) => Promise<UserProfile>;
  demoSwitch: (userId: string, tenantId: string) => Promise<UserProfile>;
  bootstrapAdmin: (payload: {
    tenantId: string;
    name: string;
    email: string;
    phone: string;
    password: string;
    role: 'principal' | 'correspondent';
  }) => Promise<UserProfile>;
  signup: (payload: {
    tenantId?: string;
    schoolSubdomain?: string;
    name: string;
    email: string;
    phone: string;
    password: string;
    role: UserRole;
    classLabel: string;
    studentEmail?: string;
  }) => Promise<{ user: UserProfile; verificationRequired?: boolean; verifyTokenPreview?: string }>;
  verifyEmail: (tokenValue: string) => Promise<void>;
  resendVerification: () => Promise<{ verifyTokenPreview?: string }>;
  forgotPassword: (params: {
    email: string;
    tenantId?: string;
    schoolSubdomain?: string;
  }) => Promise<{ message: string; resetTokenPreview?: string }>;
  resetPassword: (tokenValue: string, newPassword: string) => Promise<{ message: string }>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  setTenantBranding: (updated: TenantBranding) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BASE_THEME_BRANDING: TenantBranding = {
  id: 'default',
  name: 'Classory',
  shortName: 'Classory',
  subdomain: 'classory.app',
  logoUrl: '',
  primaryColor: '#1A6560',
  accentColor: '#2BA89A',
  coralColor: '#F4A582',
  hideClassoryBranding: false,
  aiEnabled: true,
  plan: 'enterprise_premium',
  allowSelfSignup: true,
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [tenant, setTenant] = useState<TenantBranding | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [schoolContext, setSchoolContext] = useState<PublicTenantItem | null>(null);
  const [loading, setLoading] = useState(true);

  const applyThemeVars = useCallback((activeTenant: TenantBranding | null) => {
    const vars = computeTenantThemeVars(activeTenant ?? BASE_THEME_BRANDING);
    const root = document.documentElement;
    for (const [key, value] of Object.entries(vars)) {
      root.style.setProperty(key, value);
    }
  }, []);

  useEffect(() => {
    applyThemeVars(tenant ?? schoolContext);
  }, [tenant, schoolContext, applyThemeVars]);

  const apiFetch = useCallback(
    async <T,>(url: string, init: RequestInit = {}): Promise<T> => {
      const headers = new Headers(init.headers ?? {});
      if (!headers.has('Content-Type') && init.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(url, {
        ...init,
        headers,
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${res.status})`);
      }
      return data as T;
    },
    [token]
  );

  const refreshUser = useCallback(async () => {
    try {
      const params = new URLSearchParams(window.location.search);
      const schoolParam = params.get('school') || '';
      const hostParam = window.location.hostname || '';
      const ctxUrl = `/api/public/school-context?host=${encodeURIComponent(hostParam)}&school=${encodeURIComponent(schoolParam)}`;

      const [meRes, ctxRes] = await Promise.all([
        fetch('/api/auth/me', { credentials: 'same-origin' }).then((r) => r.json()),
        fetch(ctxUrl).then((r) => r.json()),
      ]);

      setDemoMode(Boolean(ctxRes.demoMode));
      setSchoolContext(ctxRes.resolved && ctxRes.school ? (ctxRes.school as PublicTenantItem) : null);

      if (meRes.authenticated && meRes.user) {
        setUser(meRes.user);
        setTenant(meRes.tenant ?? null);
      } else {
        setUser(null);
        setTenant(null);
      }
    } catch {
      // Keep current state on transient network failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const registerSchool = useCallback(async (payload: SchoolRegistrationInput) => {
    const res = await fetch('/api/schools/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'School registration failed.');
    }
    setUser(data.user);
    setTenant(data.tenant);
    setToken(data.token);
    setSchoolContext({ ...(data.tenant as PublicTenantItem), needsAdminSetup: false });
    return {
      user: data.user as UserProfile,
      tenant: data.tenant as TenantBranding,
    };
  }, []);

  const login = useCallback(
    async (identifier: string, password: string, tenantId?: string, schoolSubdomain?: string) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ identifier, password, tenantId, schoolSubdomain }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Sign in failed.');
      }
      setUser(data.user);
      setTenant(data.tenant);
      setToken(data.token);
      return data.user as UserProfile;
    },
    []
  );

  const loginWithGoogle = useCallback(async (tenantId?: string, schoolSubdomain?: string) => {
    const result = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await result.user.getIdToken();
    const res = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ idToken, tenantId, schoolSubdomain }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Google sign-in failed.');
    }
    setUser(data.user);
    setTenant(data.tenant);
    setToken(data.token);
    return data.user as UserProfile;
  }, []);

  const demoSwitch = useCallback(async (userId: string, tenantId: string) => {
    const res = await fetch('/api/auth/demo-switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ userId, tenantId }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Demo mode is unavailable.');
    }
    setUser(data.user);
    setTenant(data.tenant);
    setToken(data.token);
    return data.user as UserProfile;
  }, []);

  const bootstrapAdmin = useCallback(
    async (payload: {
      tenantId: string;
      name: string;
      email: string;
      phone: string;
      password: string;
      role: 'principal' | 'correspondent';
    }) => {
      const res = await fetch('/api/auth/bootstrap-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not initialize school administrator.');
      }
      setUser(data.user);
      setTenant(data.tenant);
      setToken(data.token);
      setSchoolContext((prev) => (prev && prev.id === payload.tenantId ? { ...prev, needsAdminSetup: false } : prev));
      return data.user as UserProfile;
    },
    []
  );

  const signup = useCallback(
    async (payload: {
      tenantId?: string;
      schoolSubdomain?: string;
      name: string;
      email: string;
      phone: string;
      password: string;
      role: UserRole;
      classLabel: string;
      studentEmail?: string;
    }) => {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Sign up failed.');
      }
      setUser(data.user);
      setTenant(data.tenant);
      setToken(data.token);
      return {
        user: data.user as UserProfile,
        verificationRequired: Boolean(data.verificationRequired),
        verifyTokenPreview: data.verifyTokenPreview as string | undefined,
      };
    },
    []
  );

  const verifyEmail = useCallback(async (tokenValue: string) => {
    const res = await fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ token: tokenValue }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Verification failed.');
    }
    setUser((prev) => (prev ? { ...prev, emailVerified: true } : prev));
  }, []);

  const resendVerification = useCallback(async () => {
    return apiFetch<{ verifyTokenPreview?: string }>('/api/auth/resend-verification', {
      method: 'POST',
    });
  }, [apiFetch]);

  const forgotPassword = useCallback(
    async (params: { email: string; tenantId?: string; schoolSubdomain?: string }) => {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(params),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to initiate password reset.');
      }
      return {
        message: data.message as string,
        resetTokenPreview: data.resetTokenPreview as string | undefined,
      };
    },
    []
  );

  const resetPassword = useCallback(async (tokenValue: string, newPassword: string) => {
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ token: tokenValue, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to reset password.');
    }
    setUser(null);
    setTenant(null);
    setToken(null);
    return { message: data.message as string };
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    setUser(null);
    setTenant(null);
    setToken(null);
  }, []);

  const logoutAll = useCallback(async () => {
    await apiFetch('/api/auth/logout-all', { method: 'POST' });
    setUser(null);
    setTenant(null);
    setToken(null);
  }, [apiFetch]);

  const setTenantBranding = useCallback((updated: TenantBranding) => {
    setTenant(updated);
    setSchoolContext((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        tenant,
        token,
        loading,
        demoMode,
        schoolContext,
        apiFetch,
        registerSchool,
        login,
        loginWithGoogle,
        demoSwitch,
        bootstrapAdmin,
        signup,
        verifyEmail,
        resendVerification,
        forgotPassword,
        resetPassword,
        logout,
        logoutAll,
        setTenantBranding,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
