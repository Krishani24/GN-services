// ── src/components/LanguageSwitcher.js ──────────────────────────────────────
import React from 'react';
import { useTranslation } from 'react-i18next';

const LANGS = ['en', 'si', 'ta'];

// variant="dark"   — for the dark hero footers (Login/Register/OTP/Success)
// variant="light"  — for the Topbar used across citizen/officer pages
export default function LanguageSwitcher({ variant = 'dark' }) {
  const { i18n, t } = useTranslation();
  const current = i18n.language;

  const styles = variant === 'dark' ? darkStyles : lightStyles;

  return (
    <div style={styles.group} role="group" aria-label={t('common.languageSwitcherLabel')}>
      {LANGS.map((lng) => (
        <span
          key={lng}
          onClick={() => i18n.changeLanguage(lng)}
          style={{ ...styles.item, ...(current === lng ? styles.itemActive : {}) }}
        >
          {t(`common.language.${lng}`)}
        </span>
      ))}
    </div>
  );
}

const darkStyles = {
  group: { display: 'flex', gap: 20 },
  item: {
    color: '#475569', fontSize: 11, fontWeight: 700,
    letterSpacing: '0.08em', cursor: 'pointer',
    fontFamily: "'Public Sans', sans-serif",
  },
  itemActive: { color: '#fff', borderBottom: '2px solid #fe7033', paddingBottom: 2 },
};

const lightStyles = {
  group: {
    display: 'flex', alignItems: 'center', gap: 4,
    background: 'rgba(13,35,72,0.04)', border: '1px solid #dee8ff',
    borderRadius: 99, padding: '4px 6px',
  },
  item: {
    fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', color: '#75777f',
    cursor: 'pointer', padding: '4px 8px', borderRadius: 99,
  },
  itemActive: { background: '#0d2348', color: '#fff' },
};
