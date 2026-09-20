// ── src/pages/LoginPage.js ───────────────────────────────────────────────────
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ROLES = [
  { key: 'citizen', label: 'Citizen',  sub: 'SERVICES & TAXES',      icon: '👤' },
  { key: 'gn',      label: 'Officer',  sub: 'SERVICE FULFILLMENT',    icon: '🏅' },
  { key: 'admin',   label: 'Admin',    sub: 'SYSTEM OVERSIGHT',       icon: '🛡️' },
];

export default function LoginPage() {
  const [selectedRole, setSelectedRole] = useState('citizen');
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(false);

  const { login } = useAuth();
  const navigate  = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) return setError('Please enter your email and password.');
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
      setError(err.response?.data?.message || 'Invalid credentials. Please try again.');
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
          <span style={styles.logoText}>GovPortal LK</span>
        </div>

        <h1 style={styles.headline}>
          CIVIC<br />SENTINEL<br />
          <em style={{ color: '#fe7033', fontStyle: 'italic' }}>Gateway</em>
        </h1>
        <p style={styles.tagline}>
          Secure, sovereign access to state services.<br />
          Modern infrastructure for the Democratic Socialist Republic of Sri Lanka.
        </p>

        <div style={styles.featureList}>
          {['BIOMETRIC GRADE SECURITY', 'HERITAGE ARCHIVE ACCESS'].map(f => (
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
          <p style={styles.cardSub}>Choose your credentials level to proceed.</p>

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
                placeholder="Email address"
                value={email}
                onChange={e => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
            <div className="input-group">
              <input
                className="input"
                type="password"
                placeholder="Password"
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
              {loading ? <><span className="spinner" /> AUTHENTICATING…</> : 'INITIALIZE AUTH →'}
            </button>
          </form>

          <div style={styles.cardFooter}>
            <span style={styles.cardFooterLink}>FORGOT PASSWORD?</span>
            {selectedRole === 'citizen' ? (
              <Link to="/register" style={styles.cardFooterOrange}>REQUEST ACCESS</Link>
            ) : (
              <span style={{ ...styles.cardFooterLink, textAlign: 'right', maxWidth: 180 }}>
                {selectedRole === 'gn' ? 'Officer' : 'Admin'} accounts are issued by your system administrator
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Bottom footer */}
      <div style={styles.footer}>
        <div style={{ display: 'flex', gap: 20 }}>
          {['ENGLISH', 'සිංහල', 'தமிழ்'].map((l, i) => (
            <span key={l} style={{ ...styles.footerLang, ...(i === 0 ? styles.footerLangActive : {}) }}>{l}</span>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={styles.footerCopy}>© 2024 DEMOCRATIC SOCIALIST REPUBLIC OF SRI LANKA</span>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e', display:'inline-block' }} />
          <span style={styles.footerCopy}>INFORMATION: 1919</span>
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
