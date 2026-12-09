// ── src/pages/LoginPage.js ───────────────────────────────────────────────────
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import LanguageSwitcher from '../components/LanguageSwitcher';

export default function LoginPage() {
  const { t } = useTranslation();
  const ROLES = [
    { key: 'citizen', label: t('login.roles.citizen.label'), sub: t('login.roles.citizen.sub'), icon: '👤' },
    { key: 'gn',      label: t('login.roles.gn.label'),      sub: t('login.roles.gn.sub'),      icon: '🏅' },
    { key: 'admin',   label: t('login.roles.admin.label'),   sub: t('login.roles.admin.sub'),   icon: '🛡️' },
  ];
  const [selectedRole, setSelectedRole] = useState('citizen');
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(false);

  const { login, resendOtp } = useAuth();
  const navigate  = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) return setError(t('login.errorMissingFields'));
    setLoading(true); setError('');
    try {
      const result = await login(email, password);
      if (result.mfaRequired) { navigate('/verify-otp'); return; }
      const roleName = result?.role || selectedRole;
      const dest = roleName === 'citizen' ? '/citizen/dashboard'
                 : roleName === 'gn'      ? '/officer/dashboard'
                 : '/admin/dashboard';
      navigate(dest);
    } catch (err) {
      if (!err.response) {
        setError(t('login.errorServerUnreachable'));
      } else if (err.response.status === 403) {
        // Password was correct but the account was never (re-)verified —
        // the password itself isn't the problem, so send a fresh code
        // instead of leaving the citizen stuck on this screen.
        try {
          await resendOtp(email);
          navigate('/verify-otp');
          return;
        } catch {
          setError(err.response?.data?.message || t('login.errorInvalidCredentials'));
        }
      } else {
        setError(err.response?.data?.message || t('login.errorInvalidCredentials'));
      }
    } finally { setLoading(false); }
  };

  return (
    <div style={styles.root} className="grid-bg">
      {/* Top accent bar */}
      <div style={styles.topBar} />

      {/* Left Panel */}
      <div style={styles.leftPanel}>
        {/* Logo */}
        <div style={styles.logo}>
          <div style={styles.logoIcon}>🏛️</div>
          <span style={styles.logoText}>{t('common.appName')}</span>
        </div>

        <h1 style={styles.headline}>
          {t('login.headlineLine1')}<br />{t('login.headlineLine2')}<br />
          <em style={{ color: '#fe7033', fontStyle: 'italic' }}>{t('login.headlineEm')}</em>
        </h1>
        <p style={styles.tagline}>
          {t('login.taglineLine1')}<br />
          {t('login.taglineLine2')}
        </p>

        <div style={styles.featureList}>
          {[t('login.features.security'), t('login.features.archive')].map(f => (
            <div key={f} style={styles.featureItem}>
              <span style={styles.featureDot}>◆</span>
              <span style={styles.featureLabel}>{f}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Right Panel */}
      <div style={styles.rightPanel}>
        <div style={styles.card}>
          <p style={styles.cardSub}>{t('login.cardSub')}</p>

          {/* Role selector */}
          <div style={styles.roleGroup}>
            {ROLES.map(r => (
              <button
                key={r.key}
                style={{ ...styles.roleBtn, ...(selectedRole === r.key ? styles.roleBtnActive : {}) }}
                onClick={() => setSelectedRole(r.key)}
              >
                <span style={styles.roleBtnIcon}>{r.icon}</span>
                <div>
                  <div style={styles.roleBtnLabel}>{r.label}</div>
                  <div style={styles.roleBtnSub}>{r.sub}</div>
                </div>
              </button>
            ))}
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} style={{ marginTop: 20 }}>
            <div className="input-group">
              <input
                className="input"
                type="email"
                placeholder={t('login.emailPlaceholder')}
                value={email}
                onChange={e => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
            <div className="input-group">
              <input
                className="input"
                type="password"
                placeholder={t('login.passwordPlaceholder')}
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>

            {error && <div className="alert alert-error" style={{ marginBottom: 16, fontSize: 13 }}>{error}</div>}

            <button
              type="submit"
              className="btn btn-primary btn-lg btn-full"
              disabled={loading}
              style={{ letterSpacing: '0.12em', justifyContent: 'center' }}
            >
              {loading ? <><span className="spinner" /> {t('login.authenticating')}</> : t('login.submit')}
            </button>
          </form>

          <div style={styles.cardFooter}>
            <span style={styles.cardFooterLink}>{t('login.forgotPassword')}</span>
            {selectedRole === 'citizen' ? (
              <Link to="/register" style={styles.cardFooterOrange}>{t('login.requestAccess')}</Link>
            ) : (
              <span style={{ ...styles.cardFooterLink, textAlign: 'right', maxWidth: 180 }}>
                {t('login.issuedByAdmin', { role: selectedRole === 'gn' ? t('login.roles.gn.label') : t('login.roles.admin.label') })}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Bottom footer */}
      <div style={styles.footer}>
        <LanguageSwitcher variant="dark" />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={styles.footerCopy}>{t('common.footerCopyright')}</span>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e', display:'inline-block' }} />
          <span style={styles.footerCopy}>{t('common.footerInfoLine')}</span>
        </div>
      </div>
    </div>
  );
}

const styles = {
  root: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #08182e 0%, #0d2348 50%, #112d52 100%)',
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gridTemplateRows: '1fr auto',
    position: 'relative',
    overflow: 'hidden',
  },
  topBar: {
    position: 'absolute', top: 0, right: 0, left: '50%',
    height: 3, background: 'linear-gradient(90deg, transparent, #fe7033)',
    zIndex: 10,
  },
  leftPanel: {
    padding: '60px 48px',
    display: 'flex', flexDirection: 'column', justifyContent: 'center', zIndex: 1,
  },
  logo: { display: 'flex', alignItems: 'center', gap: 12, marginBottom: 40 },
  logoIcon: {
    width: 44, height: 44, background: '#fe7033', borderRadius: 8,
    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20,
  },
  logoText: {
    color: '#fff', fontFamily: "'Barlow Condensed', sans-serif",
    fontWeight: 700, fontSize: 18, letterSpacing: '0.05em',
  },
  headline: {
    fontFamily: "'Barlow Condensed', sans-serif",
    fontWeight: 900, fontSize: 68, lineHeight: 1.0,
    color: '#fff', letterSpacing: '-0.01em', marginBottom: 24,
  },
  tagline: {
    color: 'rgba(255,255,255,0.55)', fontSize: 15, lineHeight: 1.7, marginBottom: 40,
    fontFamily: "'Public Sans', sans-serif",
  },
  featureList: { display: 'flex', flexDirection: 'column', gap: 14 },
  featureItem: {
    display: 'flex', alignItems: 'center', gap: 14,
    paddingLeft: 16, borderLeft: '3px solid #fe7033',
  },
  featureDot: { color: '#fe7033', fontSize: 10 },
  featureLabel: {
    color: 'rgba(255,255,255,0.7)', fontSize: 12,
    fontWeight: 700, letterSpacing: '0.18em',
    fontFamily: "'Public Sans', sans-serif",
  },
  rightPanel: {
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '60px 48px', zIndex: 1,
  },
  card: {
    width: '100%', maxWidth: 420,
    background: 'rgba(255,255,255,0.04)',
    border: '1px solid rgba(255,255,255,0.09)',
    borderRadius: 16, padding: '36px 32px',
    backdropFilter: 'blur(10px)',
  },
  cardSub: {
    color: 'rgba(255,255,255,0.4)', fontSize: 13,
    fontFamily: "'Public Sans', sans-serif", marginBottom: 20,
    letterSpacing: '0.02em',
  },
  roleGroup: { display: 'flex', flexDirection: 'column', gap: 10 },
  roleBtn: {
    display: 'flex', alignItems: 'center', gap: 14,
    padding: '14px 18px', borderRadius: 10,
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.1)',
    cursor: 'pointer', transition: 'all 0.15s',
    textAlign: 'left', width: '100%',
  },
  roleBtnActive: {
    background: 'rgba(240,244,248,0.95)',
    border: '1px solid rgba(255,255,255,0.6)',
  },
  roleBtnIcon: { fontSize: 20 },
  roleBtnLabel: {
    fontFamily: "'Public Sans', sans-serif",
    fontWeight: 700, fontSize: 14, color: '#0d2348',
  },
  roleBtnSub: {
    fontFamily: "'Public Sans', sans-serif",
    fontWeight: 500, fontSize: 11, color: '#788bb6',
    letterSpacing: '0.08em',
  },
  cardFooter: {
    display: 'flex', justifyContent: 'space-between',
    alignItems: 'center', marginTop: 20,
  },
  cardFooterLink: {
    color: 'rgba(255,255,255,0.3)', fontSize: 12,
    fontWeight: 600, letterSpacing: '0.08em', cursor: 'pointer',
  },
  cardFooterOrange: {
    color: '#fe7033', fontSize: 12,
    fontWeight: 700, letterSpacing: '0.08em',
    textDecoration: 'none',
  },
  footer: {
    gridColumn: '1 / -1',
    padding: '16px 48px',
    borderTop: '1px solid rgba(255,255,255,0.06)',
    display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 1,
  },
  footerLang: {
    color: '#475569', fontSize: 11, fontWeight: 700,
    letterSpacing: '0.08em', cursor: 'pointer',
    fontFamily: "'Public Sans', sans-serif",
  },
  footerLangActive: {
    color: '#fff', borderBottom: '2px solid #fe7033', paddingBottom: 2,
  },
  footerCopy: { color: '#334155', fontSize: 10, letterSpacing: '0.1em' },
};
