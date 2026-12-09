// ── src/pages/RegisterPage.js ────────────────────────────────────────────────
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import GNDivisionSearch from '../components/GNDivisionSearch';

export default function RegisterPage() {
  const { t } = useTranslation();
  const STEPS = [t('register.steps.personal'), t('register.steps.address'), t('register.steps.account'), t('register.steps.confirm')];
  const [step, setStep]   = useState(0);
  const [gnLabel, setGnLabel] = useState('');
  const [selectedDivision, setSelectedDivision] = useState(null);
  const [error,  setError]  = useState('');
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    fullName: '', nic: '', phone: '', email: '', password: '', confirmPassword: '',
    address: '', divisionId: '', gnId: '',
  });

  const { registerCitizen } = useAuth();
  const navigate = useNavigate();

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  const setPhone = (e) => {
    const phone = e.target.value.replace(/[^0-9]/g, '').slice(0, 10);
    setForm(f => ({ ...f, phone }));
  };

  const setProvince = (e) => {
    const province = e.target.value;
    setForm(f => ({ ...f, divisionId: province, gnId: '' }));
    setGnLabel('');
    setSelectedDivision(null);
  };

  const selectGnDivision = (id, label, division) => {
    setForm(f => ({ ...f, gnId: id }));
    setGnLabel(label);
    setSelectedDivision(division || null);
  };

  const selectedOfficer = selectedDivision?.assignedOfficerId;
  const hasAssignedOfficer = Boolean(
    selectedOfficer && !selectedOfficer.archivedAt && selectedOfficer.userId?.isActive !== false
  );

  const validateStep = () => {
    if (step === 0) {
      if (!form.fullName) return t('register.errors.fullName');
      if (!form.nic || form.nic.length < 9) return t('register.errors.nic');
      if (!form.phone) return t('register.errors.phone');
      if (!/^[0-9]{10}$/.test(form.phone)) return t('register.errors.phoneFormat');
    }
    if (step === 1) {
      if (!form.address) return t('register.errors.address');
      if (!form.divisionId) return t('register.errors.division');
      if (!form.gnId) return t('register.errors.gnDivision');
    }
    if (step === 2) {
      if (!form.email || !form.email.includes('@')) return t('register.errors.email');
      if (form.password.length < 8) return t('register.errors.passwordLength');
      if (form.password !== form.confirmPassword) return t('register.errors.passwordMismatch');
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
        fullName:     form.fullName,
        nic:          form.nic,
        phone:        form.phone,
        email:        form.email,
        password:     form.password,
        address:      form.address,
        gnDivisionId: form.gnId,
      });
      if (result.mfaRequired) {
        navigate('/verify-otp');
      } else {
        navigate('/register/success');
      }
    } catch (err) {
      setError(err.response?.data?.message || t('register.errors.submitFailed'));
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
          <span style={styles.logoText}>{t('common.appName')}</span>
        </div>
        <span style={styles.headerRight}>
          {t('register.alreadyRegistered')} <Link to="/login" style={{ color: '#fe7033', fontWeight: 700 }}>{t('register.signIn')}</Link>
        </span>
      </div>

      {/* Content */}
      <div style={styles.content}>
        {/* Left info */}
        <div style={styles.infoPanel}>
          <h2 style={styles.infoTitle}>{t('register.infoTitleLine1')}<br /><em style={{ color: '#fe7033' }}>{t('register.infoTitleEm')}</em></h2>
          <p style={styles.infoSub}>{t('register.infoSub')}</p>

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
            <span style={styles.cardStep}>{t('register.stepOf', { current: step + 1, total: STEPS.length })}</span>
            <h3 style={styles.cardTitle}>{STEPS[step]}</h3>
          </div>

          {error && <div className="alert alert-error" style={{ marginBottom: 20, fontSize: 13 }}>{error}</div>}

          {/* Step 0 — Personal Info */}
          {step === 0 && (
            <>
              <Field label={t('register.fields.fullName')} required>
                <input className="input" placeholder={t('register.placeholders.fullName')} value={form.fullName} onChange={set('fullName')} />
              </Field>
              <Field label={t('register.fields.nic')} required>
                <input className="input" placeholder={t('register.placeholders.nic')} value={form.nic} onChange={set('nic')} maxLength={12} />
              </Field>
              <Field label={t('register.fields.phone')} required>
                <input className="input" type="tel" inputMode="numeric" pattern="[0-9]{10}" minLength={10} maxLength={10} autoComplete="tel-national" placeholder={t('register.placeholders.phone')} value={form.phone} onChange={setPhone} />
              </Field>
            </>
          )}

          {/* Step 1 — Address */}
          {step === 1 && (
            <>
              <Field label={t('register.fields.address')} required>
                <textarea className="input" rows={3} placeholder={t('register.placeholders.address')} value={form.address} onChange={set('address')} style={{ resize: 'none' }} />
              </Field>
              <Field label={t('register.fields.province')} required>
                <select className="select" value={form.divisionId} onChange={setProvince}>
                  <option value="">{t('register.provinces.select')}</option>
                  <option value="Western">{t('register.provinces.western')}</option>
                  <option value="Central">{t('register.provinces.central')}</option>
                  <option value="Southern">{t('register.provinces.southern')}</option>
                  <option value="Northern">{t('register.provinces.northern')}</option>
                  <option value="Eastern">{t('register.provinces.eastern')}</option>
                  <option value="North Western">{t('register.provinces.nwp')}</option>
                  <option value="North Central">{t('register.provinces.ncp')}</option>
                  <option value="Uva">{t('register.provinces.uva')}</option>
                  <option value="Sabaragamuwa">{t('register.provinces.sabaragamuwa')}</option>
                </select>
              </Field>
              <Field label={t('register.fields.gnDivision')} required>
                <GNDivisionSearch
                  selectedLabel={gnLabel}
                  province={form.divisionId}
                  onSelect={selectGnDivision}
                  showInitialOptions
                  hint={form.divisionId ? 'Select a division below, or type its name or code to narrow the list.' : 'Select a province first, then choose your GN division.'}
                />
              </Field>
              <Field label="Assigned GN Officer">
                <input
                  className="input"
                  value={hasAssignedOfficer ? `${selectedOfficer.name} (${selectedOfficer.gnCode})` : selectedDivision ? 'No GN officer assigned yet' : ''}
                  placeholder="Select a GN division to see its assigned officer"
                  readOnly
                  aria-readonly="true"
                />
                {selectedDivision && !hasAssignedOfficer && (
                  <span className="input-hint">No GN officer assigned yet. You can continue registration; officer-dependent services will be available after assignment.</span>
                )}
              </Field>
            </>
          )}

          {/* Step 2 — Account Setup */}
          {step === 2 && (
            <>
              <Field label={t('register.fields.email')} required>
                <input className="input" type="email" placeholder={t('register.placeholders.email')} value={form.email} onChange={set('email')} />
              </Field>
              <Field label={t('register.fields.password')} required hint={t('register.passwordHint')}>
                <input className="input" type="password" placeholder={t('register.placeholders.password')} value={form.password} onChange={set('password')} />
              </Field>
              <Field label={t('register.fields.confirmPassword')} required>
                <input className="input" type="password" placeholder={t('register.placeholders.confirmPassword')} value={form.confirmPassword} onChange={set('confirmPassword')} />
              </Field>
            </>
          )}

          {/* Step 3 — Confirm */}
          {step === 3 && (
            <div>
              <p style={{ color: '#44474e', fontSize: 14, marginBottom: 20 }}>{t('register.reviewIntro')}</p>
              {[
                [t('register.reviewLabels.fullName'), form.fullName],
                [t('register.reviewLabels.nic'),       form.nic],
                [t('register.reviewLabels.phone'),     form.phone],
                [t('register.reviewLabels.email'),     form.email],
                [t('register.reviewLabels.address'),   form.address],
                [t('register.reviewLabels.division'),  form.divisionId],
                ['GN Division', selectedDivision ? `${selectedDivision.divisionName} (${selectedDivision.divisionCode})` : ''],
                ['Assigned GN Officer', hasAssignedOfficer ? selectedOfficer.name : 'No GN officer assigned yet'],
              ].map(([k, v]) => (
                <div key={k} style={styles.reviewRow}>
                  <span style={styles.reviewKey}>{k}</span>
                  <span style={styles.reviewVal}>{v || '—'}</span>
                </div>
              ))}
              <div className="alert alert-info" style={{ marginTop: 20, fontSize: 13 }}>
                A verification code will be sent to <strong>{form.email}</strong>.
              </div>
            </div>
          )}

          {/* Navigation */}
          <div style={styles.nav}>
            {step > 0 && (
              <button className="btn btn-outline" onClick={() => { setError(''); setStep(s => s - 1); }}>
                {t('common.back')}
              </button>
            )}
            <div style={{ flex: 1 }} />
            {step < 3
              ? <button className="btn btn-primary" onClick={next}>{t('common.continueArrow')}</button>
              : <button className="btn btn-secondary" disabled={loading} onClick={submit}>
                  {loading ? <><span className="spinner" /> {t('register.submitting')}</> : t('register.submit')}
                </button>
            }
          </div>
        </div>
      </div>

      {/* Footer */}
      <div style={styles.footer}>
        <span style={styles.footerCopy}>{t('common.footerCopyright')}</span>
        <span style={styles.footerCopy}>{t('common.footerInfoLine')}</span>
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
