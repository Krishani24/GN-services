// ── src/pages/RegistrationSuccessPage.js ────────────────────────────────────
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../components/LanguageSwitcher';

export default function RegistrationSuccessPage() {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  const navigate = useNavigate();

  useEffect(() => { setTimeout(() => setShow(true), 100); }, []);

  const refId = `GN/${new Date().getFullYear()}/REG/${String(Math.floor(Math.random()*99999)).padStart(6,'0')}`;
  const today = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });

  return (
    <div style={s.root} className="grid-bg">
      <style>{`
        @keyframes ringPop  { 0%{transform:scale(0.5);opacity:0} 60%{transform:scale(1.08)} 80%{transform:scale(0.97)} 100%{transform:scale(1);opacity:1} }
        @keyframes checkDraw{ from{stroke-dashoffset:200} to{stroke-dashoffset:0} }
        @keyframes fadeUp   { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:translateY(0)} }
        @keyframes floatPt  { 0%{opacity:0;transform:translateY(0) scale(0)} 20%{opacity:1;transform:translateY(-20px) scale(1)} 100%{opacity:0;transform:translateY(-100px) scale(0.3)} }
        .ring-anim   { animation: ringPop 0.7s cubic-bezier(0.34,1.56,0.64,1) 0.2s both; }
        .check-anim  { stroke-dasharray:200;stroke-dashoffset:200;animation:checkDraw 0.6s ease-out 0.8s both; }
        .s1{animation:fadeUp 0.5s ease 1.0s both;}
        .s2{animation:fadeUp 0.5s ease 1.15s both;}
        .s3{animation:fadeUp 0.5s ease 1.3s both;}
        .s4{animation:fadeUp 0.5s ease 1.45s both;}
        .s5{animation:fadeUp 0.5s ease 1.6s both;}
        .s6{animation:fadeUp 0.5s ease 1.75s both;}
        .pt{ position:absolute; border-radius:50%; animation: floatPt var(--d) var(--dl) ease-out forwards; opacity:0; }
      `}</style>

      {/* Particles */}
      {Array.from({length:22}).map((_,i)=>(
        <div key={i} className="pt" style={{
          left:`${Math.random()*100}%`, bottom:'15%',
          width: 4+Math.random()*5, height: 4+Math.random()*5,
          background: i%2===0 ? '#fe7033':'#fff',
          '--d': `${2.5+Math.random()*2}s`,
          '--dl': `${Math.random()*1.8}s`,
        }}/>
      ))}

      <div style={s.topBar}/>

      {/* Logo */}
      <div style={s.logoBar}>
        <div style={s.logoIcon}>🏛️</div>
        <span style={s.logoText}>{t('common.appName')}</span>
      </div>

      {/* Card */}
      <div style={s.center}>
        <div style={s.card}>
          {/* Checkmark */}
          <div style={s.iconWrap}>
            <div style={s.outerGlow}/>
            <div className="ring-anim" style={s.ring}>
              <svg width="44" height="44" viewBox="0 0 44 44" fill="none">
                <polyline className="check-anim" points="8,22 18,32 36,12"
                  stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
          </div>

          <p className="s1" style={s.subtitle}>{t('regSuccess.subtitle')}</p>
          <h1 className="s2" style={s.title}>
            {t('regSuccess.titleLine1')}<br/>
            <em style={{color:'#fe7033', fontStyle:'italic'}}>{t('regSuccess.titleEm')}</em>
          </h1>
          <p className="s3" style={s.desc}>
            {t('regSuccess.descLine1')}<br/>
            {t('regSuccess.descLine2')}
          </p>

          {/* Step badges */}
          <div className="s4" style={s.badges}>
            {[
              ['🛡️', t('regSuccess.badges.identity')],
              ['📱', t('regSuccess.badges.mobile')],
              ['👤', t('regSuccess.badges.profile')],
              ['🔓', t('regSuccess.badges.access')],
            ].map(([icon,label]) => (
              <div key={label} style={s.badge}>
                <span style={{fontSize:16}}>{icon}</span>
                <span style={s.badgeLabel}>{label}</span>
                <svg style={{marginLeft:'auto'}} width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <circle cx="7" cy="7" r="7" fill="rgba(34,197,94,0.2)"/>
                  <polyline points="3.5,7 6,9.5 10.5,4.5" stroke="#22c55e" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
                </svg>
              </div>
            ))}
          </div>

          {/* Info card */}
          <div className="s5" style={s.infoCard}>
            <div style={s.infoCardHead}>{t('regSuccess.infoCardHead')}</div>
            {[
              ['nic',          t('regSuccess.labels.nic'),          localStorage.getItem('nic') || '199XXXXXXXXX'],
              ['refId',        t('regSuccess.labels.refId'),        refId],
              ['registeredOn', t('regSuccess.labels.registeredOn'), today],
              ['accessLevel',  t('regSuccess.labels.accessLevel'),  t('regSuccess.accessLevelValue')],
            ].map(([id,k,v])=>(
              <div key={id} style={s.infoRow}>
                <span style={s.infoKey}>{k}</span>
                <span style={{...s.infoVal, color: id==='refId' ? '#fe7033':'#111c2c'}}>{v}</span>
              </div>
            ))}
          </div>

          {/* Buttons */}
          <div className="s6" style={{display:'flex', flexDirection:'column', gap:12}}>
            <button
              className="btn btn-secondary btn-lg btn-full"
              style={{justifyContent:'center', letterSpacing:'0.1em'}}
              onClick={() => navigate('/citizen/dashboard')}
            >
              {t('regSuccess.goToDashboard')}
            </button>
            <button
              className="btn btn-outline btn-full"
              style={{justifyContent:'center', letterSpacing:'0.08em', borderColor:'rgba(255,255,255,0.2)', color:'rgba(255,255,255,0.6)'}}
            >
              {t('regSuccess.downloadReceipt')}
            </button>
          </div>
        </div>
      </div>

      <div style={s.footer}>
        <LanguageSwitcher variant="dark" />
        <div style={{display:'flex', alignItems:'center', gap:12}}>
          <span style={{color:'#334155',fontSize:10,letterSpacing:'0.1em'}}>{t('common.footerCopyright')}</span>
          <span style={{width:6,height:6,borderRadius:'50%',background:'#22c55e',display:'inline-block'}}/>
          <span style={{color:'#475569',fontSize:10,letterSpacing:'0.1em'}}>{t('common.footerInfoLine')}</span>
        </div>
      </div>
    </div>
  );
}

const s = {
  root: {
    minHeight:'100vh',
    background:'linear-gradient(135deg, #08182e 0%, #0d2348 50%, #112d52 100%)',
    display:'flex', flexDirection:'column', alignItems:'center',
    justifyContent:'center', position:'relative', overflow:'hidden',
  },
  topBar: { position:'absolute', top:0, left:'50%', transform:'translateX(-50%)', width:320, height:3, background:'linear-gradient(90deg, transparent, #fe7033, transparent)' },
  logoBar: { position:'absolute', top:20, left:32, display:'flex', alignItems:'center', gap:10 },
  logoIcon: { width:36,height:36,background:'#fe7033',borderRadius:7,display:'flex',alignItems:'center',justifyContent:'center',fontSize:17 },
  logoText: { color:'#fff',fontFamily:"'Barlow Condensed', sans-serif",fontWeight:700,fontSize:17,letterSpacing:'0.05em' },
  center: { display:'flex', alignItems:'center', justifyContent:'center', flex:1, padding:'80px 24px', zIndex:1 },
  card: {
    width:'100%', maxWidth:500,
    background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.09)',
    borderRadius:20, padding:'48px 40px', backdropFilter:'blur(10px)', textAlign:'center',
    position:'relative', overflow:'hidden',
  },
  iconWrap: { position:'relative', display:'inline-block', marginBottom:28 },
  outerGlow: { position:'absolute', inset:-24, borderRadius:'50%', background:'radial-gradient(circle, rgba(254,112,51,0.2) 0%, transparent 70%)' },
  ring: {
    width:96, height:96, borderRadius:'50%',
    background:'linear-gradient(135deg, #fe7033, #c94d16)',
    display:'flex', alignItems:'center', justifyContent:'center',
    boxShadow:'0 0 40px rgba(254,112,51,0.4)',
    position:'relative',
  },
  subtitle: { fontSize:11, fontWeight:700, letterSpacing:'0.25em', color:'#fe7033', marginBottom:8, opacity:0 },
  title: { fontFamily:"'Barlow Condensed', sans-serif", fontWeight:900, fontSize:36, color:'#fff', margin:'0 0 12px', lineHeight:1.1, opacity:0 },
  desc: { color:'rgba(255,255,255,0.45)', fontSize:14, lineHeight:1.6, marginBottom:28, opacity:0 },
  badges: { display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:24, opacity:0 },
  badge: {
    background:'rgba(254,112,51,0.08)', border:'1px solid rgba(254,112,51,0.2)',
    borderRadius:10, padding:'10px 14px', display:'flex', alignItems:'center', gap:10,
  },
  badgeLabel: { color:'#e8edf3', fontSize:12, fontWeight:600 },
  infoCard: {
    background:'rgba(13,35,72,0.6)', border:'1px solid rgba(255,255,255,0.08)',
    borderRadius:12, padding:'16px 20px', marginBottom:24, textAlign:'left', opacity:0,
  },
  infoCardHead: { fontSize:10, letterSpacing:'0.2em', color:'#fe7033', fontWeight:700, marginBottom:12 },
  infoRow: { display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 },
  infoKey: { color:'#64748b', fontSize:12 },
  infoVal: { fontSize:12, fontWeight:600, letterSpacing:'0.02em' },
  footer: {
    position:'absolute', bottom:0, left:0, right:0,
    padding:'16px 32px', borderTop:'1px solid rgba(255,255,255,0.06)',
    display:'flex', justifyContent:'space-between', alignItems:'center', zIndex:1,
  },
};
