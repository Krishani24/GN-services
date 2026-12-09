// ── src/components/Topbar.js ─────────────────────────────────────────────────
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from './LanguageSwitcher';
import { notificationAPI } from '../services/api';
import { useTheme } from '../context/ThemeContext';

const NOTIFICATION_POLL_MS = 30000;

export default function Topbar({ name, role }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const initials = name ? name.split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase() : '??';
  const roleColor = role === 'citizen' ? '#3b82f6' : role === 'gn' ? '#22c55e' : '#a78bfa';
  const roleLabel = role === 'citizen' ? t('common.role.citizen') : role === 'gn' ? t('common.role.gn') : t('common.role.admin');

  const [notifications, setNotifications] = useState([]);
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef(null);

  const loadNotifications = () => {
    notificationAPI.getMine().then(r => setNotifications(r.data?.data || [])).catch(() => {});
  };

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, NOTIFICATION_POLL_MS);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!bellOpen) return;
    const handleOutsideClick = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) setBellOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [bellOpen]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const handleNotificationClick = async (n) => {
    setBellOpen(false);
    if (!n.read) {
      try {
        await notificationAPI.markRead(n._id);
        setNotifications(prev => prev.map(x => x._id === n._id ? { ...x, read: true } : x));
      } catch {}
    }
    if (n.link) navigate(n.link);
  };

  return (
    <div className="topbar">
      {/* Left: breadcrumb / page title slot */}
      <div style={{ display:'flex', alignItems:'center', gap:12 }}>
        <div style={s.accentLine}/>
        <span style={s.portalLabel}>{t('common.portalTag')}</span>
      </div>

      {/* Right: user info + notification */}
      <div style={s.right}>
        <LanguageSwitcher variant="light" />

        {/* Theme toggle */}
        <button
          style={s.iconBtn}
          title={theme === 'dark' ? t('common.lightMode', 'Switch to light mode') : t('common.darkMode', 'Switch to dark mode')}
          onClick={toggleTheme}
        >
          {theme === 'dark' ? (
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <circle cx="9" cy="9" r="4" stroke="var(--on-surface-variant)" strokeWidth="1.5"/>
              <path d="M9 1v2M9 15v2M1 9h2M15 9h2M3.5 3.5l1.5 1.5M13 13l1.5 1.5M3.5 14.5l1.5-1.5M13 5l1.5-1.5" stroke="var(--on-surface-variant)" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <path d="M15 10.5A6.5 6.5 0 0 1 7.5 3 6.5 6.5 0 1 0 15 10.5Z" stroke="var(--on-surface-variant)" strokeWidth="1.5" strokeLinejoin="round"/>
            </svg>
          )}
        </button>

        {/* Live status */}
        <div style={s.liveChip}>
          <span style={{width:6,height:6,borderRadius:'50%',background:'#22c55e',display:'inline-block'}}/>
          <span style={{fontSize:11,fontWeight:700,color:'#15803d',letterSpacing:'0.06em'}}>{t('common.systemLive')}</span>
        </div>

        {/* Notification bell */}
        <div style={{ position: 'relative' }} ref={bellRef}>
          <button style={s.iconBtn} title={t('common.notifications')} onClick={() => setBellOpen(o => !o)}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <path d="M9 2a5 5 0 0 1 5 5v3l2 2H2l2-2V7a5 5 0 0 1 5-5Z" stroke="#75777f" strokeWidth="1.5"/>
              <path d="M7 14a2 2 0 0 0 4 0" stroke="#75777f" strokeWidth="1.5"/>
            </svg>
            {unreadCount > 0 && (
              <span style={s.unreadBadge}>{unreadCount > 9 ? '9+' : unreadCount}</span>
            )}
          </button>

          {bellOpen && (
            <div style={s.dropdown}>
              <div style={s.dropdownHeader}>{t('common.notifications')}</div>
              {notifications.length === 0 ? (
                <div style={s.dropdownEmpty}>No notifications yet</div>
              ) : (
                notifications.slice(0, 20).map(n => (
                  <div
                    key={n._id}
                    onClick={() => handleNotificationClick(n)}
                    style={{ ...s.dropdownItem, background: n.read ? 'var(--surface-container-lowest)' : 'rgba(254,112,51,0.06)' }}
                  >
                    <div style={{ fontSize: 13, color: 'var(--on-surface)', fontWeight: n.read ? 500 : 700 }}>{n.message}</div>
                    <div style={{ fontSize: 11, color: 'var(--outline)', marginTop: 2 }}>{new Date(n.createdAt).toLocaleString()}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Profile chip */}
        <div style={s.profileChip}>
          <div style={{...s.avatar, background:`linear-gradient(135deg, ${roleColor}, #0d2348)`}}>
            {initials}
          </div>
          <div>
            <div style={s.profileName}>{name || t('common.user')}</div>
            <div style={{...s.profileRole, color:roleColor}}>{roleLabel}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

const s = {
  accentLine: { width:3, height:20, background:'#fe7033', borderRadius:2 },
  portalLabel: { fontSize:11, fontWeight:700, letterSpacing:'0.18em', color:'var(--outline)' },
  right: { display:'flex', alignItems:'center', gap:16 },
  liveChip: {
    display:'flex', alignItems:'center', gap:6,
    background:'rgba(34,197,94,0.08)', border:'1px solid rgba(34,197,94,0.2)',
    borderRadius:99, padding:'4px 12px',
  },
  iconBtn: {
    position:'relative', width:36, height:36, borderRadius:8, border:'1px solid var(--outline-variant)',
    background:'transparent', cursor:'pointer', display:'flex',
    alignItems:'center', justifyContent:'center',
  },
  unreadBadge: {
    position:'absolute', top:-5, right:-5, minWidth:16, height:16, borderRadius:99,
    background:'#ba1a1a', color:'#fff', fontSize:10, fontWeight:800,
    display:'flex', alignItems:'center', justifyContent:'center', padding:'0 3px',
  },
  dropdown: {
    position:'absolute', top:44, right:0, width:320, maxHeight:360, overflowY:'auto',
    background:'var(--surface-container-lowest)', border:'1px solid var(--outline-variant)', borderRadius:10,
    boxShadow:'0 8px 24px rgba(13,35,72,0.15)', zIndex:1000,
  },
  dropdownHeader: {
    fontSize:11, fontWeight:700, letterSpacing:'0.1em', color:'var(--outline)',
    padding:'10px 14px', borderBottom:'1px solid var(--outline-variant)',
  },
  dropdownEmpty: { padding:'20px 14px', fontSize:13, color:'var(--outline)', textAlign:'center' },
  dropdownItem: {
    padding:'10px 14px', borderBottom:'1px solid var(--outline-variant)', cursor:'pointer',
  },
  profileChip: { display:'flex', alignItems:'center', gap:10 },
  avatar: {
    width:36, height:36, borderRadius:'50%',
    display:'flex', alignItems:'center', justifyContent:'center',
    fontSize:13, fontWeight:800, color:'#fff',
  },
  profileName: { fontSize:13, fontWeight:700, color:'var(--on-surface)', lineHeight:1.2 },
  profileRole: { fontSize:11, fontWeight:600, letterSpacing:'0.06em' },
};
