// ── src/components/Sidebar.js ────────────────────────────────────────────────
import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';

// Citizen nav is translated (v1 scope). GN/admin screens aren't translated
// yet, so their nav keeps plain English labels — no labelKey.
const NAV = {
  citizen: [
    { to: '/citizen/dashboard',    icon: '🏠', labelKey: 'nav.citizen.dashboard' },
    { to: '/citizen/applications', icon: '📋', labelKey: 'nav.citizen.applications' },
    { to: '/citizen/requests',     icon: '🗂️', labelKey: 'nav.citizen.requests' },
    { to: '/citizen/meetings', icon: '🤝', labelKey: 'meeting.title' },
    { to: '/citizen/appointments', icon: '📅', labelKey: 'nav.citizen.appointments' },
    { to: '/citizen/documents',    icon: '📁', labelKey: 'nav.citizen.documents' },
    { to: '/citizen/queue',        icon: '🔢', labelKey: 'nav.citizen.queue' },
    { to: '/citizen/profile',      icon: '👤', labelKey: 'nav.citizen.profile' },
  ],
  gn: [
    { to: '/officer/dashboard',    icon: '📊', label: 'Dashboard' },
    { to: '/officer/applications', icon: '📋', label: 'Applications' },
    { to: '/officer/requests',     icon: '🗂️', label: 'Requests Queue' },
    { to: '/officer/meetings', icon: '🤝', labelKey: 'meeting.title' },
    { to: '/officer/appointments', icon: '📅', label: 'Appointments' },
    { to: '/officer/citizens',    icon: '👥', label: 'Citizens' },
    { to: '/officer/queue',        icon: '🔢', label: 'Queue Mgmt' },
    { to: '/officer/broadcast',    icon: '📢', label: 'Broadcasts' },
    { to: '/officer/qr-scan',      icon: '📷', label: 'QR Scanner' },
    { to: '/officer/profile',      icon: '👤', label: 'My Profile' },
  ],
  admin: [
    { to: '/admin/dashboard',      icon: '🛡️', label: 'Oversight' },
    { to: '/admin/officers',       icon: '🏅', label: 'Officers' },
    { to: '/admin/citizens',       icon: '👥', label: 'Citizens' },
    { to: '/admin/reports',        icon: '📈', label: 'Reports' },
    { to: '/admin/broadcasts',     icon: '📢', label: 'Broadcasts' },
    { to: '/admin/settings',       icon: '⚙️', label: 'System Config' },
  ],
};

export default function Sidebar({ role }) {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const navigate   = useNavigate();
  const links = NAV[role] || NAV.citizen;

  const handleLogout = async () => { await logout(); navigate('/login'); };

  const portalBadge = role === 'citizen' ? t('common.portalBadge.citizen') : role === 'gn' ? t('common.portalBadge.gn') : t('common.portalBadge.admin');

  return (
    <aside style={s.sidebar}>
      {/* Logo */}
      <div style={s.logoWrap}>
        <div style={s.logoIcon}>🏛️</div>
        <div>
          <div style={s.logoName}>{t('common.appName')}</div>
          <div style={s.logoBadge}>{portalBadge}</div>
        </div>
      </div>

      <div style={s.divider}/>

      {/* Nav links */}
      <nav style={{ flex:1, padding:'8px 0' }}>
        {links.map(link => (
          <NavLink key={link.to} to={link.to} style={({isActive}) => ({
            ...s.navLink,
            ...(isActive ? s.navLinkActive : {}),
          })}>
            <span style={s.navIcon}>{link.icon}</span>
            <span>{link.labelKey ? t(link.labelKey) : link.label}</span>
            {/* Active indicator bar */}
          </NavLink>
        ))}
      </nav>

      {/* Bottom */}
      <div style={s.bottom}>
        <div style={s.divider}/>
        <div style={{padding:'0 16px 16px'}}>
          <div style={s.statusBar}>
            <span style={s.statusDot}/>
            <span style={s.statusText}>{t('common.systemOnline')}</span>
          </div>
          <button onClick={handleLogout} style={s.logoutBtn}>
            ↩ {t('common.signOut')}
          </button>
        </div>
      </div>
    </aside>
  );
}

const s = {
  sidebar: {
    width:260, minHeight:'100vh', flexShrink:0,
    background:'#000d29', display:'flex', flexDirection:'column',
    position:'sticky', top:0, height:'100vh', overflowY:'auto',
  },
  logoWrap: { display:'flex', alignItems:'center', gap:12, padding:'24px 20px 20px' },
  logoIcon: { width:40,height:40,background:'#fe7033',borderRadius:8,display:'flex',alignItems:'center',justifyContent:'center',fontSize:18,flexShrink:0 },
  logoName: { color:'#fff',fontFamily:"'Barlow Condensed', sans-serif",fontWeight:700,fontSize:16,letterSpacing:'0.05em' },
  logoBadge: { color:'rgba(255,255,255,0.3)',fontSize:9,fontWeight:700,letterSpacing:'0.15em',marginTop:2 },
  divider: { height:1, background:'rgba(255,255,255,0.06)', margin:'0 16px' },
  navLink: {
    display:'flex', alignItems:'center', gap:12,
    padding:'11px 20px', margin:'2px 8px', borderRadius:6,
    color:'rgba(255,255,255,0.45)', fontSize:14, fontWeight:500,
    textDecoration:'none', transition:'all 0.15s',
  },
  navLinkActive: {
    background:'rgba(254,112,51,0.15)', color:'#fe7033',
    fontWeight:700,
  },
  navIcon: { fontSize:17, width:20, textAlign:'center', flexShrink:0 },
  bottom: { marginTop:'auto' },
  statusBar: { display:'flex',alignItems:'center',gap:8,marginBottom:12,paddingTop:12 },
  statusDot: { width:7,height:7,borderRadius:'50%',background:'#22c55e',display:'inline-block',flexShrink:0 },
  statusText: { color:'rgba(255,255,255,0.35)',fontSize:12 },
  logoutBtn: {
    width:'100%', padding:'10px 16px',
    background:'rgba(186,26,26,0.12)', border:'1px solid rgba(186,26,26,0.2)',
    borderRadius:6, color:'#fca5a5', fontSize:13, fontWeight:600,
    cursor:'pointer', textAlign:'left', letterSpacing:'0.04em',
    transition:'all 0.15s',
  },
};
