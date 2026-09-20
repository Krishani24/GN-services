// ── src/pages/RegisterPage.js ────────────────────────────────────────────────
import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { gnAPI } from '../services/api';

const STEPS = ['Personal Info', 'Address & Division', 'Account Setup', 'Confirm'];

export default function RegisterPage() {
  const [step, setStep]   = useState(0);
  const [gnList, setGnList] = useState([]);
  const [error,  setError]  = useState('');
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    fullName: '', nic: '', phone: '', email: '', password: '', confirmPassword: '',
    address: '', divisionId: '', gnId: '',
  });

  const { registerCitizen } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    gnAPI.getAll().then(r => setGnList(r.data?.data || [])).catch(() => {});
  }, []);

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const validateStep = () => {
    if (step === 0) {
      if (!form.fullName) return 'Full name is required.';
      if (!form.nic || form.nic.length < 9) return 'Valid NIC number required.';
      if (!form.phone) return 'Phone number is required.';
    }
    if (step === 1) {
      if (!form.address) return 'Address is required.';
      if (!form.divisionId) return 'Divisional Secretariat is required.';
      if (!form.gnId) return 'Grama Niladhari Division is required.';
    }
    if (step === 2) {
      if (!form.email || !form.email.includes('@')) return 'Valid email is required.';
      if (form.password.length < 8) return 'Password must be at least 8 characters.';
      if (form.password !== form.confirmPassword) return 'Passwords do not match.';
    }
    return '';
  };

  const next = () => {
    const err = validateStep();
    if (err) { setError(err); return; }
    setError(''); setStep(s => s + 1);
  };

  const submit = async () => {
    setLoading(true); setError('');
    try {
      const result = await registerCitizen({
        fullName:   form.fullName,
        nic:        form.nic,
        phone:      form.phone,
        email:      form.email,
        password:   form.password,
        address:    form.address,
        divisionId: form.divisionId,
        gnId:       form.gnId,
      });
      if (result.mfaRequired) {
        navigate('/verify-otp');
      } else {
        navigate('/register/success');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
      setStep(2);
    } finally { setLoading(false); }
  };

  return (
    <div style={styles.root} className="grid-bg">
      <div style={styles.topBar} />

      {/* Header */}
      <div style={styles.header}>
        <div style={styles.logo}>
          <div style={styles.logoIcon}>🏛️</div>
          <span style={styles.logoText}>GovPortal LK</span>
        </div>
        <span style={styles.headerRight}>
          Already registered? <Link to="/login" style={{ color: '#fe7033', fontWeight: 700 }}>Sign In</Link>
        </span>
      </div>

      {/* Content */}
      <div style={styles.content}>
        {/* Left info */}
        <div style={styles.infoPanel}>
          <h2 style={styles.infoTitle}>NEW CITIZEN<br /><em style={{ color: '#fe7033' }}>Enrollment</em></h2>
          <p style={styles.infoSub}>Register for secure access to Grama Niladhari services online.</p>

          {/* Stepper */}
          <div style={{ marginTop: 40 }}>
            {STEPS.map((s, i) => (
              <div key={s} style={styles.stepItem}>
                <div style={{
                  ...styles.stepDot,
                  ...(i < step ? styles.stepDotDone : i === step ? styles.stepDotActive : {}),
                }}>
                  {i < step ? '✓' : i + 1}
                </div>
                <div>
                  <div style={{
                    ...styles.stepLabel,
                    color: i === step ? '#fe7033' : i < step ? '#fff' : 'rgba(255,255,255,0.35)',
                  }}>{s}</div>
                </div>
                {i < STEPS.length - 1 && <div style={styles.stepLine} />}
              </div>
            ))}
          </div>
        </div>

        {/* Form card */}
        <div style={styles.card}>
          <div style={styles.cardHeader}>
            <span style={styles.cardStep}>STEP {step + 1} OF {STEPS.length}</span>
            <h3 style={styles.cardTitle}>{STEPS[step]}</h3>
          </div>

          {error && <div className="alert alert-error" style={{ marginBottom: 20, fontSize: 13 }}>{error}</div>}

          {/* Step 0 — Personal Info */}
          {step === 0 && (
            <>
              <Field label="Full Name (as per NIC)" required>
                <input className="input" placeholder="e.g. Kamal Sandun Perera" value={form.fullName} onChange={set('fullName')} />
              </Field>
              <Field label="NIC Number" required>
                <input className="input" placeholder="e.g. 199012345678 or 901234567V" value={form.nic} onChange={set('nic')} maxLength={12} />
              </Field>
              <Field label="Mobile Number" required>
                <input className="input" type="tel" placeholder="+94 7X XXX XXXX" value={form.phone} onChange={set('phone')} />
              </Field>
            </>
          )}

          {/* Step 1 — Address */}
          {step === 1 && (
            <>
              <Field label="Full Address" required>
                <textarea className="input" rows={3} placeholder="No. 12, Main Street, Colombo 10" value={form.address} onChange={set('address')} style={{ resize: 'none' }} />
              </Field>
              <Field label="Province" required>
                <select className="select" value={form.divisionId} onChange={set('divisionId')}>
                  <option value="">Select Province</option>
                  <option value="western">Western Province</option>
                  <option value="central">Central Province</option>
                  <option value="southern">Southern Province</option>
                  <option value="northern">Northern Province</option>
                  <option value="eastern">Eastern Province</option>
                  <option value="nwp">North Western Province</option>
                  <option value="ncp">North Central Province</option>
                  <option value="uva">Uva Province</option>
                  <option value="sabaragamuwa">Sabaragamuwa Province</option>
                </select>
              </Field>
              <Field label="Grama Niladhari Division" required>
                <select className="select" value={form.gnId} onChange={set('gnId')}>
                  <option value="">Select GN Division</option>
                  {gnList.length > 0
                    ? gnList.map(g => <option key={g._id} value={g._id}>{g.divisionName}</option>)
                    : <option value="gn-001">Colombo GN Division 001</option>
                  }
                </select>
              </Field>
            </>
          )}

          {/* Step 2 — Account Setup */}
          {step === 2 && (
            <>
              <Field label="Email Address" required>
                <input className="input" type="email" placeholder="kamal@email.com" value={form.email} onChange={set('email')} />
              </Field>
              <Field label="Password" required hint="Minimum 8 characters">
                <input className="input" type="password" placeholder="Create a strong password" value={form.password} onChange={set('password')} />
              </Field>
              <Field label="Confirm Password" required>
                <input className="input" type="password" placeholder="Repeat your password" value={form.confirmPassword} onChange={set('confirmPassword')} />
              </Field>
            </>
          )}

          {/* Step 3 — Confirm */}
          {step === 3 && (
            <div>
              <p style={{ color: '#44474e', fontSize: 14, marginBottom: 20 }}>Please review your details before submitting.</p>
              {[
                ['Full Name',    form.fullName],
                ['NIC Number',  form.nic],
                ['Phone',       form.phone],
                ['Email',       form.email],
                ['Address',     form.address],
                ['Division',    form.divisionId],
              ].map(([k, v]) => (
                <div key={k} style={styles.reviewRow}>
                  <span style={styles.reviewKey}>{k}</span>
                  <span style={styles.reviewVal}>{v || '—'}</span>
                </div>
              ))}
              <div className="alert alert-info" style={{ marginTop: 20, fontSize: 13 }}>
                📱 An OTP will be sent to <strong>{form.phone}</strong> to verify your mobile number.
              </div>
            </div>
          )}

          {/* Navigation */}
          <div style={styles.nav}>
            {step > 0 && (
              <button className="btn btn-outline" onClick={() => { setError(''); setStep(s => s - 1); }}>
                ← Back
              </button>
            )}
            <div style={{ flex: 1 }} />
            {step < 3
              ? <button className="btn btn-primary" onClick={next}>Continue →</button>
              : <button className="btn btn-secondary" disabled={loading} onClick={submit}>
                  {loading ? <><span className="spinner" /> Submitting…</> : 'SUBMIT & VERIFY →'}
                </button>
            }
          </div>
        </div>
      </div>

      {/* Footer */}
      <div style={styles.footer}>
        <span style={styles.footerCopy}>© 2024 DEMOCRATIC SOCIALIST REPUBLIC OF SRI LANKA</span>
        <span style={styles.footerCopy}>INFORMATION: 1919</span>
      </div>
    </div>
  );
}

function Field({ label, children, required, hint }) {
  return (
    <div className="input-group">
      <label className="input-label" style={{ color: '#44474e' }}>
        {label}{required && <span style={{ color: '#fe7033', marginLeft: 3 }}>*</span>}
      </label>
      {children}
      {hint && <span className="input-hint">{hint}</span>}
    </div>
  );
}

const styles = {
  root: {
    minHeight: '100vh', background: '#f0f3ff',
    display: 'flex', flexDirection: 'column',
  },
  topBar: { height: 4, background: 'linear-gradient(90deg, #0d2348, #fe7033)' },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '16px 48px', background: '#0d2348',
    borderBottom: '1px solid rgba(255,255,255,0.08)',
  },
  logo: { display: 'flex', alignItems: 'center', gap: 12 },
  logoIcon: {
    width: 36, height: 36, background: '#fe7033', borderRadius: 7,
    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17,
  },
  logoText: {
    color: '#fff', fontFamily: "'Barlow Condensed', sans-serif",
    fontWeight: 700, fontSize: 17, letterSpacing: '0.05em',
  },
  headerRight: { color: 'rgba(255,255,255,0.5)', fontSize: 13 },
  content: {
    flex: 1, display: 'flex', gap: 0,
    maxWidth: 1100, margin: '0 auto', width: '100%', padding: '48px 32px',
    alignItems: 'flex-start',
  },
  infoPanel: {
    width: 260, flexShrink: 0, padding: '0 40px 0 0',
  },
  infoTitle: {
    fontFamily: "'Barlow Condensed', sans-serif",
    fontWeight: 900, fontSize: 40, lineHeight: 1.05,
    color: '#0d2348', marginBottom: 12,
  },
  infoSub: { color: '#44474e', fontSize: 14, lineHeight: 1.6 },
  stepItem: { display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 8, position: 'relative' },
  stepDot: {
    width: 32, height: 32, borderRadius: '50%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontWeight: 700, fontSize: 13, flexShrink: 0,
    background: 'rgba(13,35,72,0.08)', color: '#788bb6',
  },
  stepDotDone:   { background: '#0d2348', color: '#fff' },
  stepDotActive: { background: '#fe7033', color: '#fff' },
  stepLabel: { fontSize: 13, fontWeight: 600, paddingTop: 6 },
  stepLine: {
    position: 'absolute', left: 16, top: 32,
    width: 2, height: 20, background: 'rgba(13,35,72,0.12)',
  },
  card: {
    flex: 1, background: '#fff',
    border: '1px solid #dee8ff', borderRadius: 12,
    padding: '36px 40px',
    boxShadow: '0 4px 24px rgba(13,35,72,0.06)',
  },
  cardHeader: { marginBottom: 28 },
  cardStep: {
    fontSize: 11, fontWeight: 700, letterSpacing: '0.18em',
    color: '#fe7033', display: 'block', marginBottom: 6,
  },
  cardTitle: {
    fontFamily: "'Barlow Condensed', sans-serif",
    fontWeight: 800, fontSize: 26, color: '#0d2348',
  },
  reviewRow: {
    display: 'flex', justifyContent: 'space-between',
    padding: '10px 0', borderBottom: '1px solid #e7eeff',
  },
  reviewKey: { fontSize: 13, color: '#75777f', fontWeight: 600 },
  reviewVal: { fontSize: 13, color: '#111c2c', fontWeight: 600, textAlign: 'right', maxWidth: '60%', wordBreak: 'break-all' },
  nav: { display: 'flex', alignItems: 'center', marginTop: 32, gap: 12 },
  footer: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '14px 48px', background: '#0d2348',
    borderTop: '1px solid rgba(255,255,255,0.06)',
  },
  footerCopy: { color: '#334155', fontSize: 10, letterSpacing: '0.1em' },
};
