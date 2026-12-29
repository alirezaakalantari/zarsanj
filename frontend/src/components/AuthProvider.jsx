import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  clearStoredToken,
  getStoredToken,
  setStoredToken,
  TOKEN_STORAGE_KEY,
  UNAUTHORIZED_EVENT,
} from '../api/axiosInstance';
import { getMe, login as loginApi, signup as signupApi } from '../services/authService';
import { parseJwtExpMs } from '../services/format';
import { AuthContext } from '../hooks/useAuth';

const EXPIRY_WARNING_WINDOW_MS = 10 * 60 * 1000; // warn 10 min before JWT exp

function getInitialValidToken() {
  const stored = getStoredToken();
  if (!stored) return '';
  const exp = parseJwtExpMs(stored);
  if (exp && exp <= Date.now()) {
    clearStoredToken();
    return '';
  }
  return stored;
}

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState(getInitialValidToken);
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(() => Boolean(getInitialValidToken()));
  const [expiringToken, setExpiringToken] = useState('');

  const expiresAt = useMemo(() => parseJwtExpMs(token), [token]);
  const expiringSoon = Boolean(token && expiringToken === token);

  const logout = useCallback(() => {
    clearStoredToken();
    setToken('');
    setUser(null);
    setExpiringToken('');
    queryClient.clear();
  }, [queryClient]);

  const startSession = useCallback((res) => {
    setStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setExpiringToken('');
    return res.user;
  }, []);
  const login = useCallback(async (credentials) => startSession(await loginApi(credentials)), [startSession]);
  const signup = useCallback(async (form) => startSession(await signupApi(form)), [startSession]);

  // All tabs share one token. When another tab changes the account, start this one again,
  // or it would show one shop and save into the other.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === TOKEN_STORAGE_KEY) window.location.assign('/');
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Validate stored token on startup
  useEffect(() => {
    if (!token || user) return undefined;
    let active = true;

    getMe()
      .then((me) => {
        if (active) setUser(me);
      })
      .catch((err) => {
        // Keep the token on network/server errors, so a reload restores the session.
        if (active && err?.status === 401) {
          clearStoredToken();
          setToken('');
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setIsInitializing(false);
      });

    return () => {
      active = false;
    };
  }, [token, user]);

  // Clear session immediately if any API call returns 401
  useEffect(() => {
    const handleUnauthorized = () => logout();
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
  }, [logout]);

  // Warn user shortly before the 12-hour JWT expires
  useEffect(() => {
    if (!expiresAt || !token) return undefined;

    const remaining = expiresAt - Date.now();
    if (remaining <= 0) {
      const immediateTimer = window.setTimeout(logout, 0);
      return () => window.clearTimeout(immediateTimer);
    }

    const warnDelay = Math.max(0, remaining - EXPIRY_WARNING_WINDOW_MS);
    const warnTimer = window.setTimeout(() => setExpiringToken(token), warnDelay);
    const expireTimer = window.setTimeout(logout, remaining);

    return () => {
      window.clearTimeout(warnTimer);
      window.clearTimeout(expireTimer);
    };
  }, [expiresAt, token, logout]);

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token && user),
      isOwner: user?.role === 'owner',
      isInitializing,
      expiresAt,
      expiringSoon,
      login,
      signup,
      logout,
    }),
    [token, user, isInitializing, expiresAt, expiringSoon, login, signup, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
