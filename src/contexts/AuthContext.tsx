import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, clearAuthTokens, refreshSession, setAccessToken } from '../services/api';
import { UserProfile } from '../types/studio';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  needsInitialAdmin: boolean;
  login: (email: string, password: string) => Promise<void>;
  bootstrapAdmin: (email: string, fullName: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshBootstrapStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsInitialAdmin, setNeedsInitialAdmin] = useState(false);

  const refreshBootstrapStatus = useCallback(async () => {
    try {
      const status = await apiFetch<{ needsInitialAdmin: boolean }>('/auth/bootstrap-status', {}, false);
      setNeedsInitialAdmin(status.needsInitialAdmin);
    } catch {
      setNeedsInitialAdmin(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      await refreshBootstrapStatus();
      // Restore session via HttpOnly refresh cookie if present
      const session = await refreshSession<UserProfile>();
      if (session) {
        setUser(session.user);
      } else {
        try {
          const me = await apiFetch<{ user: UserProfile }>('/auth/me', {}, false);
          setUser(me.user);
        } catch {
          clearAuthTokens();
          setUser(null);
        }
      }
      setLoading(false);
    };
    init();
  }, [refreshBootstrapStatus]);

  const login = async (email: string, password: string) => {
    const res = await apiFetch<{ user: UserProfile; accessToken: string }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      false
    );
    setAccessToken(res.accessToken);
    setUser(res.user);
    setNeedsInitialAdmin(false);
  };

  const bootstrapAdmin = async (email: string, fullName: string, password: string) => {
    const res = await apiFetch<{ user: UserProfile; accessToken: string }>(
      '/auth/bootstrap-admin',
      {
        method: 'POST',
        body: JSON.stringify({ email, fullName, password }),
      },
      false
    );
    setAccessToken(res.accessToken);
    setUser(res.user);
    setNeedsInitialAdmin(false);
  };

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST', body: JSON.stringify({}) }, false);
    } catch {
      // ignore
    }
    clearAuthTokens();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, needsInitialAdmin, login, bootstrapAdmin, logout, refreshBootstrapStatus }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
