import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { loginUser, registerUser, type LoginPayload, type RegisterPayload } from '../api/auth.api';
import { setUnauthorizedListener } from '../api/client';
import type { User } from '../types';
import { clearAuthSession, readAuthSession, saveAuthSession } from '../utils/authStorage';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const initialSession = readAuthSession();
  const [user, setUser] = useState<User | null>(initialSession?.user ?? null);
  const [token, setToken] = useState<string | null>(initialSession?.token ?? null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const handleSessionExpired = useCallback(() => {
    clearAuthSession();
    setUser(null);
    setToken(null);
    setSessionNotice('Your session expired or is invalid. Please sign in again.');
  }, []);

  useEffect(() => {
    setUnauthorizedListener(handleSessionExpired);
    return () => setUnauthorizedListener(null);
  }, [handleSessionExpired]);

  const login = useCallback(async (payload: LoginPayload) => {
    const response = await loginUser(payload);
    saveAuthSession({ token: response.token, user: response.user });
    setToken(response.token);
    setUser(response.user);
    setSessionNotice(null);
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const response = await registerUser(payload);
    saveAuthSession({ token: response.token, user: response.user });
    setToken(response.token);
    setUser(response.user);
    setSessionNotice(null);
  }, []);

  const logout = useCallback(() => {
    clearAuthSession();
    setToken(null);
    setUser(null);
    setSessionNotice(null);
  }, []);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(token && user),
        isAdmin: user?.role === 'ADMIN',
        sessionNotice,
        clearSessionNotice,
        login,
        register,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
