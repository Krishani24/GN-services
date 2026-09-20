// ── src/components/Topbar.js ─────────────────────────────────────────────────
import React from 'react';

export default function Topbar({ name, role }) {
  const initials = name ? name.split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase() : '??';
  const roleColor = role === 'citizen' ? '#3b82f6' : role === 'gn' ? '#22c55e' : '#a78bfa';
  const roleLabel = role === 'citizen' ? 'Citizen' : role === 'gn' ? 'GN Officer' : 'Admin';

  return (
    <div className="topbar">
      {/* Left: breadcrumb / page title slot */}
      <div style={{ display:'flex', alignItems:'center', gap:12 }}>
        <div style={s.accentLine}/>
        <span style={s.portalLabel}>CIVIC SENTINEL GATEWAY</span>
      </div>

      {/* Right: user info + notification */}
      <div style={s.right}>
        {/* Live status */}
        <div style={s.liveChip}>
          <span style={{width:6,height:6,borderRadius:'50%',background:'#22c55e',display:'inline-block'}}/>
          <span style={{fontSize:11,fontWeight:700,color:'#15803d',letterSpacing:'0.06em'}}>SYSTEM LIVE</span>
        </div>

        {/* Notification bell */}
        <button style={s.iconBtn} title="Notifications">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path d="M9 2a5 5 0 0 1 5 5v3l2 2H2l2-2V7a5 5 0 0 1 5-5Z" stroke="#75777f" strokeWidth="1.5"/>
            <path d="M7 14a2 2 0 0 0 4 0" stroke="#75777f" strokeWidth="1.5"/>
          </svg>
        </button>

        {/* Profile chip */}
        <div style={s.profileChip}>
          <div style={{...s.avatar, background:`linear-gradient(135deg, ${roleColor}, #0d2348)`}}>
            {initials}
          </div>
          <div>
            <div style={s.profileName}>{name || 'User'}</div>
            <div style={{...s.profileRole, color:roleColor}}>{roleLabel}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

const s = {
  accentLine: { width:3, height:20, background:'#fe7033', borderRadius:2 },
  portalLabel: { fontSize:11, fontWeight:700, letterSpacing:'0.18em', color:'#75777f' },
  right: { display:'flex', alignItems:'center', gap:16 },
  liveChip: {
    display:'flex', alignItems:'center', gap:6,
    background:'rgba(34,197,94,0.08)', border:'1px solid rgba(34,197,94,0.2)',
    borderRadius:99, padding:'4px 12px',
  },
  iconBtn: {
    width:36, height:36, borderRadius:8, border:'1px solid #dee8ff',
    background:'transparent', cursor:'pointer', display:'flex',
    alignItems:'center', justifyContent:'center',
  },
  profileChip: { display:'flex', alignItems:'center', gap:10 },
  avatar: {
    width:36, height:36, borderRadius:'50%',
    display:'flex', alignItems:'center', justifyContent:'center',
    fontSize:13, fontWeight:800, color:'#fff',
  },
  profileName: { fontSize:13, fontWeight:700, color:'#111c2c', lineHeight:1.2 },
  profileRole: { fontSize:11, fontWeight:600, letterSpacing:'0.06em' },
};
