import { createContext, useEffect, useState } from 'react';
import { loginAPI, registerAPI } from '../api/auth.api';
import API, { storedUser, setSession, renew } from '../api/axios';

export const AuthContext = createContext();
export function AuthProvider({ children }) {
  const [user, setUser] = useState(storedUser),
    [expired, setExpired] = useState(false);
  useEffect(() => {
    const change = (e) => {
      setUser(e.detail.user);
      setExpired(e.detail.expired);
    };
    const sync = (e) => {
      if (e.key === 'userInfo') {
        setUser(storedUser());
        setExpired(false);
      }
    };
    window.addEventListener('skillswap-session', change);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('skillswap-session', change);
      window.removeEventListener('storage', sync);
    };
  }, []);
  useEffect(() => {
    const token = user?.token;
    if (!token) return;
    let expires = 0;
    try {
      expires = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000;
    } catch {}
    let timer,
      active = true;
    function refresh() {
      if (!active || storedUser()?.token !== token) return;
      renew(token).catch(() => {
        if (active) timer = setTimeout(refresh, 30000);
      });
    }
    timer = setTimeout(refresh, Math.min(2147483647, Math.max(0, expires - Date.now() - 60000)));
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [user?.token]);
  function logout() {
    setSession(null);
    API.post('/auth/logout').catch(() => {});
  }
  const value = {
    user,
    expired,
    loading: false,
    login: async (data) => setSession(await loginAPI(data)),
    register: async (data) => setSession(await registerAPI(data)),
    logout,
    updateUser: (fields) => {
      const current = storedUser();
      if (current) setSession({ ...current, ...fields });
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
