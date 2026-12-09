// ── src/pages/OTPVerifyPage.js ───────────────────────────────────────────────
import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';

export default function OTPVerifyPage() {
  const { t } = useTranslation();
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [error,  setError]  = useState('');
  const [loading, setLoading] = useState(false);
  const [timer,  setTimer]  = useState(120);
  const refs = useRef([]);
  const { verifyOTP, resendOtp, mfaState } = useAuth();
  const navigate = useNavigate();
  const [resending, setResending] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => setTimer(t => t > 0 ? t - 1 : 0), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (mfaState?.otpCode && mfaState.otpCode.length === 6) {
      const chars = mfaState.otpCode.split('');
      setDigits(chars);
    }
  }, [mfaState?.otpCode]);

  const handleChange = (i, val) => {
    if (!/^\d?$/.test(val)) return;
    const d = [...digits]; d[i] = val;
    setDigits(d);
    if (val && i < 5) refs.current[i + 1]?.focus();
  };

  const handleKeyDown = (i, e) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus();
  };

  const handleResend = async () => {
    if (!mfaState?.email || resending) return;
    setResending(true); setError('');
    try {
      await resendOtp(mfaState.email);
      setDigits(['', '', '', '', '', '']);
      setTimer(120);
      refs.current[0]?.focus();
    } catch (err) {
      setError(err.response?.data?.message || (!err.response ? t('login.errorServerUnreachable') : t('otp.errorInvalid')));
    } finally { setResending(false); }
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const d = pasted.split('').concat(['', '', '', '', '', '']).slice(0, 6);
    setDigits(d);
    refs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleSubmit = async () => {
    const otp = digits.join('');
    if (otp.length < 6) { setError(t('otp.errorIncomplete')); return; }
    setLoading(true); setError('');
    try {
      const role = await verifyOTP(otp);
      const dest = role === 'citizen' ? '/register/success'
                 : role === 'gn'      ? '/officer/dashboard'
                 : '/admin/dashboard';
      navigate(dest);
    } catch (err) {
      setError(err.response?.data?.message || (!err.response ? t('login.errorServerUnreachable') : t('otp.errorInvalid')));
      setDigits(['', '', '', '', '', '']);
      refs.current[0]?.focus();
    } finally { setLoading(false); }
  };

  const mm = String(Math.floor(timer / 60)).padStart(2, '0');
  const ss = String(timer % 60).padStart(2, '0');

  return (
    <div style={s.root} className="grid-bg">
      <div style={s.topBar} />

      {/* Logo */}
      <div style={s.logoBar}>
        <div style={s.logoIcon}>🏛️</div>
        <span style={s.logoText}>{t('common.appName')}</span>
      </div>

      {/* Card */}
      <div style={s.center}>
        <div style={s.card}>
          {/* Shield icon */}
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <div style={s.iconRing}>
              <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
                <path d="M18 3L4 9v10c0 9.4 6.0 18.2 14 20 8-1.8 14-10.6 14-20V9L18 3Z" fill="rgba(254,112,51,0.25)" stroke="#fe7033" strokeWidth="2"/>
                <path d="M12 18l4 4 8-8" stroke="#fe7033" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
          </div>

          <h2 style={s.title}>{t('otp.title')}</h2>
          <p style={s.sub}>
            {mfaState?.mfaType === 'totp' ? (
              <Trans i18nKey="otp.subTotp" components={{ bold: <strong style={{ color: '#0d2348' }} /> }} />
            ) : <>Enter the 6-digit code sent to <strong style={{ color: '#0d2348' }}>{mfaState?.email || 'your email'}</strong>.</>}
          </p>

          {mfaState?.otpSent === false && (
            <div className="alert alert-error" style={{ marginBottom: 16, fontSize: 13 }}>
              We could not send the verification email. Please try Resend code later or contact the administrator.
            </div>
          )}

          {mfaState?.otpCode && (
            <div className="alert alert-info" style={{ marginBottom: 16, fontSize: 13 }}>
              <Trans i18nKey="otp.devCodeNotice" values={{ code: mfaState.otpCode }} components={{ bold: <strong /> }} />
            </div>
          )}

          {/* OTP inputs */}
          <div className="otp-cluster" onPaste={handlePaste} style={{ margin: '28px 0' }}>
            {digits.map((d, i) => (
              <input
                key={i}
                ref={el => refs.current[i] = el}
                className={`otp-box${d ? ' filled' : ''}`}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={d}
                onChange={e => handleChange(i, e.target.value)}
                onKeyDown={e => handleKeyDown(i, e)}
                autoFocus={i === 0}
              />
            ))}
          </div>

          {/* Timer */}
          {mfaState?.mfaType !== 'totp' && (
            <p style={s.timer}>
              {timer > 0 && mfaState?.otpSent !== false
                ? <Trans i18nKey="otp.resendIn" values={{ mm, ss }} components={{ bold: <strong style={{ color: '#fe7033' }} /> }} />
                : <span
                    style={{ color: '#fe7033', fontWeight: 700, cursor: resending ? 'default' : 'pointer', opacity: resending ? 0.6 : 1 }}
                    onClick={handleResend}
                  >{resending ? t('otp.verifying') : t('otp.resendNow')}</span>
              }
            </p>
          )}

          {error && <div className="alert alert-error" style={{ marginBottom: 16, fontSize: 13 }}>{error}</div>}

          <button
            className="btn btn-primary btn-lg btn-full"
            onClick={handleSubmit}
            disabled={loading || digits.join('').length < 6}
            style={{ letterSpacing: '0.1em', justifyContent: 'center' }}
          >
            {loading ? <><span className="spinner" /> {t('otp.verifying')}</> : t('otp.submit')}
          </button>

          <p style={s.back}>
            ← <span
              style={{ color: '#fe7033', fontWeight: 700, cursor: 'pointer' }}
              onClick={() => window.history.back()}
            >{t('otp.goBack')}</span>
          </p>
        </div>
      </div>

      <div style={s.footer}>
        <span style={s.footerCopy}>{t('common.footerCopyright')}</span>
        <span style={s.footerCopy}>{t('common.footerInfoLine')}</span>
      </div>
    </div>
  );
}

const s = {
  root: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #08182e 0%, #0d2348 50%, #112d52 100%)',
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    justifyContent: 'center', position: 'relative',
  },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'linear-gradient(90deg, #0d2348, #fe7033)' },
  logoBar: { position: 'absolute', top: 20, left: 32, display: 'flex', alignItems: 'center', gap: 10 },
  logoIcon: { width: 36, height: 36, background: '#fe7033', borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17 },
  logoText: { color: '#fff', fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700, fontSize: 17, letterSpacing: '0.05em' },
  center: { display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, padding: '80px 24px' },
  card: {
    width: '100%', maxWidth: 440,
    background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)',
    borderRadius: 16, padding: '40px 36px', backdropFilter: 'blur(10px)',
    textAlign: 'center',
  },
  iconRing: {
    width: 80, height: 80, borderRadius: '50%',
    background: 'rgba(254,112,51,0.1)', border: '2px solid rgba(254,112,51,0.3)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    margin: '0 auto',
  },
  title: { fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 26, color: '#fff', letterSpacing: '0.05em', marginBottom: 10 },
  sub: { color: 'rgba(255,255,255,0.5)', fontSize: 14, lineHeight: 1.6 },
  timer: { color: 'rgba(255,255,255,0.4)', fontSize: 13, marginBottom: 20, textAlign: 'center' },
  back: { marginTop: 20, color: 'rgba(255,255,255,0.35)', fontSize: 13 },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: '14px 48px', display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(255,255,255,0.06)' },
  footerCopy: { color: '#334155', fontSize: 10, letterSpacing: '0.1em' },
};
