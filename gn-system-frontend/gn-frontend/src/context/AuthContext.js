// ── src/context/AuthContext.js ───────────────────────────────────────────────
import React, { createContext, useContext, useState, useEffect } from 'react';
import { authAPI } from '../services/api';
import { connectSocket, disconnectSocket } from '../services/socket';
import { LANG_STORAGE_KEY } from '../i18n';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user,    setUser]    = useState(null);
  const [role,    setRole]    = useState(null);    // 'citizen' | 'gn' | 'admin'
  const [loading, setLoading] = useState(true);
  const [mfaState, setMfaState] = useState({ pending: false, tempToken: '', phone: '', otpCode: '', mfaType: '', email: '' });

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
        email,
        otpSent: data.otpSent !== false,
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
    if (!token) throw new Error('Verification session expired. Please request a new code.');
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
      setMfaState({ pending: true, tempToken: data.tempToken, phone: payload.phone || '', otpCode: '', mfaType: data.mfaType || '', email: payload.email || '', otpSent: data.otpSent !== false });
      return data;
    }
    const roleName = data.role || data.user?.role || 'citizen';
    _persistSession({ ...data, role: roleName });
    return data;
  };

  // Lets a citizen whose OTP timer ran out, or whose account predates
  // login() enforcing isVerified, get a fresh code instead of being stuck:
  // re-registering is blocked ("Email already registered") and the old
  // tempToken is already expired.
  const resendOtp = async (email) => {
    const { data } = await authAPI.resendOtp(email);
    if (data.tempToken) localStorage.setItem('tempToken', data.tempToken);
    setMfaState({ pending: true, tempToken: data.tempToken || '', phone: '', otpCode: '', mfaType: 'registration', email, otpSent: data.otpSent !== false });
    return data;
  };

  const logout = async () => {
    try { await authAPI.logout(); } catch { /* ignore */ }
    disconnectSocket();
    // Preserve the citizen's chosen language across logout — only the
    // session/auth keys should be wiped.
    const lang = localStorage.getItem(LANG_STORAGE_KEY);
    localStorage.clear();
    if (lang) localStorage.setItem(LANG_STORAGE_KEY, lang);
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
    <AuthContext.Provider value={{ user, role, loading, mfaState, login, verifyOTP, registerCitizen, resendOtp, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
