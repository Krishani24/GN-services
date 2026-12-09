// ── src/components/GNDivisionSearch.js ───────────────────────────────────────
// Debounced search-as-you-type combobox for picking a GN division without
// rendering a <select> with (potentially) thousands of <option>s.
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { gnAPI } from '../services/api';

const DEBOUNCE_MS = 300;
const MIN_QUERY_LENGTH = 2;

export default function GNDivisionSearch({ selectedLabel, province, district, onSelect, appearance = 'default', hint, inputId, showInitialOptions = false }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState(selectedLabel || '');
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [status, setStatus] = useState('idle'); // idle | loading | success | error
  const debounceRef = useRef(null);
  const wrapRef = useRef(null);
  const requestIdRef = useRef(0);
  const ignoreNextLabelSync = useRef(false);
  const dark = appearance === 'dark';

  useEffect(() => {
    if (ignoreNextLabelSync.current) {
      ignoreNextLabelSync.current = false;
      return;
    }
    setQuery(selectedLabel || '');
  }, [selectedLabel]);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  useEffect(() => () => { clearTimeout(debounceRef.current); requestIdRef.current += 1; }, []);

  const runSearch = useCallback((search) => {
    const requestId = ++requestIdRef.current;
    setOptions([]);
    setStatus('loading');
    gnAPI.search({ search, province: province || undefined, district: district || undefined })
      .then((r) => {
        if (requestId !== requestIdRef.current) return;
        setOptions(r.data?.data || []);
        setStatus('success');
      })
      .catch(() => {
        if (requestId !== requestIdRef.current) return;
        setOptions([]);
        setStatus('error');
      });
  }, [province, district]);

  const handleInput = (e) => {
    const next = e.target.value;
    setQuery(next);
    setActiveIndex(-1);
    ignoreNextLabelSync.current = true;
    requestIdRef.current += 1;
    setOpen(true);
    onSelect('', '');
    clearTimeout(debounceRef.current);
    if (next.trim().length < MIN_QUERY_LENGTH && !(showInitialOptions && province)) {
      setStatus('idle');
      setOptions([]);
      return;
    }
    debounceRef.current = setTimeout(() => runSearch(next.trim()), DEBOUNCE_MS);
  };

  const handleSelect = (division) => {
    // Third arg (full division incl. centerLat/centerLon) is optional —
    // RegisterPage's 2-arg onSelect still works unchanged.
    requestIdRef.current += 1;
    ignoreNextLabelSync.current = false;
    onSelect(division._id, division.divisionName, division);
    setQuery(division.divisionName);
    setActiveIndex(-1);
    setOpen(false);
  };

  const clearSearch = () => {
    clearTimeout(debounceRef.current);
    requestIdRef.current += 1;
    setQuery('');
    setOptions([]);
    setStatus('idle');
    setActiveIndex(-1);
    setOpen(Boolean(showInitialOptions && province));
    onSelect('', '');
    if (showInitialOptions && province) runSearch('');
  };

  return (
    <div ref={wrapRef} className={dark ? 'gn-division-search-dark' : undefined} style={{ position: 'relative' }}>
      <div className="gn-division-search-control">
      <input
        id={inputId}
        className="input"
        style={dark ? {
          boxSizing: 'border-box',
          minHeight: 47,
          padding: '10px 12px',
          background: '#10233e',
          border: '1px solid rgba(255,255,255,0.18)',
          borderRadius: 7,
          color: '#fff',
          fontSize: 14,
        } : undefined}
        role="combobox"
        aria-label="Find GN division"
        aria-expanded={open}
        aria-autocomplete="list"
        aria-controls={inputId ? `${inputId}-results` : undefined}
        aria-activedescendant={activeIndex >= 0 && inputId ? `${inputId}-option-${activeIndex}` : undefined}
        value={query}
        onChange={handleInput}
        onFocus={() => {
          if (showInitialOptions && province) {
            setOpen(true);
            runSearch(query.trim());
          } else if (query.trim().length >= MIN_QUERY_LENGTH) {
            setOpen(true);
          }
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') { setOpen(false); setActiveIndex(-1); }
          if (event.key === 'ArrowDown' && options.length) {
            event.preventDefault(); setOpen(true); setActiveIndex(index => (index + 1) % options.length);
          }
          if (event.key === 'ArrowUp' && options.length) {
            event.preventDefault(); setOpen(true); setActiveIndex(index => (index - 1 + options.length) % options.length);
          }
          if (event.key === 'Enter' && open && activeIndex >= 0 && options[activeIndex]) {
            event.preventDefault(); handleSelect(options[activeIndex]);
          }
        }}
        placeholder={dark ? 'Search by GN division name or code…' : t('register.gnDivision.searchPlaceholder')}
        autoComplete="off"
      />
      {query && <button type="button" className="gn-division-search-clear" onClick={clearSearch} aria-label="Clear GN division search">×</button>}
      </div>
      <div style={dark ? s.darkHint : s.hint}>{hint || t('register.gnDivision.hint')}</div>

      {open && (
        <div id={inputId ? `${inputId}-results` : undefined} role="listbox" style={dark ? { ...s.dropdown, ...s.darkDropdown } : s.dropdown}>
          {status === 'loading' && <div style={dark ? s.darkStatusRow : s.statusRow}>{t('register.gnDivision.searching')}</div>}
          {status === 'error' && <div style={{ ...(dark ? s.darkStatusRow : s.statusRow), color: dark ? '#fca5a5' : '#dc2626' }}>{t('register.gnDivision.error')}</div>}
          {status === 'idle' && query.trim().length < MIN_QUERY_LENGTH && (
            <div style={dark ? s.darkStatusRow : s.statusRow}>{t('register.gnDivision.minChars')}</div>
          )}
          {status === 'success' && options.length === 0 && (
            <div style={dark ? s.darkStatusRow : s.statusRow}>{t('register.gnDivision.noResults')}</div>
          )}
          {status === 'success' && options.map((g, index) => (
            <button type="button" key={g._id} id={inputId ? `${inputId}-option-${index}` : undefined} role="option" aria-selected={index === activeIndex} className="gn-division-search-option" onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActiveIndex(index)} onClick={() => handleSelect(g)}>
              <div style={{ fontWeight: 600, fontSize: 13, color: dark ? '#f7f9ff' : '#111c2c' }}>{g.divisionName}</div>
              <div style={{ fontSize: 11, color: dark ? '#a9bad4' : '#75777f', marginTop: 2 }}>
                {[g.divisionCode, g.dsDivision, g.district].filter(Boolean).join(' · ')}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const s = {
  hint: { fontSize: 11, color: '#75777f', marginTop: 4 },
  darkHint: { fontSize: 11, color: '#a9bad4', marginTop: 7 },
  dropdown: {
    position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50,
    background: '#fff', border: '1px solid #dee8ff', borderRadius: 8,
    marginTop: 4, maxHeight: 240, overflowY: 'auto',
    boxShadow: '0 8px 24px rgba(13,35,72,0.12)',
  },
  darkDropdown: { background: '#10233e', border: '1px solid #38516f', boxShadow: '0 12px 28px rgba(0,0,0,0.35)' },
  statusRow: { padding: '10px 12px', fontSize: 13, color: '#75777f' },
  darkStatusRow: { padding: '10px 12px', fontSize: 13, color: '#a9bad4' },
};
