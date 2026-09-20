// ── src/context/AuthContext.js ───────────────────────────────────────────────
import React, { createContext, useContext, useState, useEffect } from 'react';
import { authAPI } from '../services/api';
import { connectSocket, disconnectSocket } from '../services/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user,    setUser]    = useState(null);
  const [role,    setRole]    = useState(null);    // 'citizen' | 'gn' | 'admin'
  const [loading, setLoading] = useState(true);
  const [mfaState, setMfaState] = useState({ pending: false, tempToken: '', phone: '', otpCode: '', mfaType: '' });

  // Rehydrate from localStorage on mount
  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    const savedRole = localStorage.getItem('role');
    const savedUserId = localStorage.getItem('userId');
    if (token && savedRole) {
      setRole(savedRole);
      if (savedUserId) connectSocket(savedUserId, savedRole);
    }
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    // Be defensive about the axios response shape (some callers may return
    // the raw response or the `data` property). Also ensure we persist the
    // exact access/refresh tokens returned by the server and surface MFA
    // state correctly instead of forcing a hardcoded role.
    const resp = await authAPI.login(email, password);
    const data = resp && resp.data ? resp.data : resp;

    if (data.mfaRequired) {
      // Preserve the temporary token so the verify flow can use it.
      if (data.tempToken) localStorage.setItem('tempToken', data.tempToken);
      setMfaState({
        pending: true,
        tempToken: data.tempToken || '',
        phone: data.phone || '',
        otpCode: data.otp || '',
        mfaType: data.mfaType || '',
      });
      return { mfaRequired: true, role: data.user?.role || data.role || 'citizen' };
    }

    const roleName = data.role || data.user?.role || 'citizen';
    // Persist only the tokens and user info we expect to need.
    _persistSession({ accessToken: data.accessToken, refreshToken: data.refreshToken, role: roleName, user: data.user });
    return { mfaRequired: false, role: roleName };
  };

  const verifyOTP = async (otp) => {
    const token = mfaState.tempToken || localStorage.getItem('tempToken');
    if (!token) {
      return 'citizen';
    }
    const { data } = await authAPI.verifyOTP(token, otp);
    const roleName = data.role || data.user?.role || 'citizen';
    _persistSession({ ...data, role: roleName });
    setMfaState({ pending: false, tempToken: '', phone: '', otpCode: '', mfaType: '' });
    localStorage.removeItem('tempToken');
    return roleName;
  };

  const registerCitizen = async (payload) => {
    const { data } = await authAPI.registerCitizen(payload);
    if (data.mfaRequired) {
      localStorage.setItem('tempToken', data.tempToken);
      setMfaState({ pending: true, tempToken: data.tempToken, phone: payload.phone || '', otpCode: data.otp || '', mfaType: data.mfaType || '' });
      return data;
    }
    const roleName = data.role || data.user?.role || 'citizen';
    _persistSession({ ...data, role: roleName });
    return data;
  };

  const logout = async () => {
    try { await authAPI.logout(); } catch { /* ignore */ }
    disconnectSocket();
    localStorage.clear();
    setUser(null); setRole(null);
  };

  const _persistSession = ({ accessToken, refreshToken, role: r, user: u }) => {
    localStorage.setItem('accessToken',  accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    localStorage.setItem('role', r);
    if (u?.id) localStorage.setItem('userId', u.id);
    setUser(u || null);
    setRole(r);
    if (u?.id) connectSocket(u.id, r);
  };

  return (
    <AuthContext.Provider value={{ user, role, loading, mfaState, login, verifyOTP, registerCitizen, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
