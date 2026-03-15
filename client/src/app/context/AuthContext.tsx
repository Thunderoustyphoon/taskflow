// ------------------------------------------------------------------
// Auth Context & Auth State Management
// ------------------------------------------------------------------
import React, { createContext, useContext, useState, useEffect } from "react";
import { apiClient, authApi, userApi, onSessionExpired } from "../services/api";
import { disconnectSocket } from "../services/socket";

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  avatar?: string;
  initials?: string;
  color?: string;
  emailVerified?: boolean;
}

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (accessToken: string, user: AuthUser) => void;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  /** Update local user state after a profile save — no re-fetch needed */
  updateUser: (updates: Partial<AuthUser>) => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function useAuthContext() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuthContext must be used within AuthProvider");
  return ctx;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // On mount: try /me with the current in-memory token. If that fails with
  // TOKEN_EXPIRED the ApiClient silently refreshes via the httpOnly cookie.
  // If there's no in-memory token at all (e.g. after a page reload) we go
  // straight to silent refresh so the server can reissue an access token
  // from the cookie, restoring the session transparently.
  const checkAuth = async () => {
    try {
      // If we have no in-memory token, attempt a silent refresh first so
      // the subsequent /me call has a valid Authorization header.
      if (!apiClient.getToken()) {
        try {
          const { accessToken } = await authApi.refreshToken();
          apiClient.setToken(accessToken);
        } catch {
          // No valid refresh cookie — user is genuinely logged out.
          setIsLoading(false);
          return;
        }
      }
      const response = await authApi.me();
      setUser(response.user);
    } catch {
      apiClient.clearToken();
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    checkAuth();
    // checkAuth is defined above and never reassigned — stable reference,
    // intentionally run once on mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When the silent refresh also fails (SESSION_EXPIRED_EVENT), clear all
  // local auth state so the UI redirects to login immediately.
  useEffect(() => {
    const unsubscribe = onSessionExpired(() => {
      disconnectSocket();
      setUser(null);
      apiClient.clearToken();
    });
    return unsubscribe;
  }, []);

  const login = (accessToken: string, authUser: AuthUser) => {
    apiClient.setToken(accessToken);
    setUser(authUser);
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Best-effort: if offline we still clear local state.
    } finally {
      disconnectSocket();
      apiClient.clearToken();
      setUser(null);
    }
  };

  // FIX: Expose updateUser so SettingsModal / UserProfileModal can reflect
  // profile changes (name, color, avatar) instantly without a full re-fetch.
  const updateUser = (updates: Partial<AuthUser>) => {
    setUser((prev) => (prev ? { ...prev, ...updates } : prev));
  };

  return (
    <AuthContext.Provider
      value={{ user, isLoading, isAuthenticated: !!user, login, logout, checkAuth, updateUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}
