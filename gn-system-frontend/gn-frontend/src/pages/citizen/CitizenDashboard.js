// ── src/pages/citizen/CitizenDashboard.js ───────────────────────────────────
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { citizenAPI, documentAPI, appointmentAPI, broadcastAPI, serviceCatalogAPI } from '../../services/api';
import { getSocket } from '../../services/socket';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

const CATEGORY_ICONS = { certificate: '📜', recommendation: '📝', verification: '✅', registration: '📋', permit: '📄' };
const translated = (service, language, field) => service.translations?.[language]?.[field] || service.translations?.en?.[field] || '';

export default function CitizenDashboard() {
  const { i18n, t } = useTranslation();
  const language = i18n.language.split('-')[0];
  const [services, setServices] = useState([]);
  const [servicesError, setServicesError] = useState('');
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [docs, setDocs] = useState([]);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [appointments, setAppts] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);

  useEffect(() => {
    serviceCatalogAPI.list().then(r => setServices(r.data?.data || [])).catch(() => setServicesError('Unable to load services. Please refresh.'));
    citizenAPI.getProfile()
      .then(r => setProfile(r.data?.data || null))
      .catch(() => setProfile(null))
      .finally(() => setProfileLoading(false));
    documentAPI.getMyDocuments().then(r => setDocs(r.data?.data || [])).catch(()=>{});
    appointmentAPI.getMyBookings().then(r => setAppts(r.data?.data || [])).catch(()=>{});
    broadcastAPI.getMine().then(r => setBroadcasts(r.data?.data || [])).catch(()=>{});

    // Live updates: refresh appointments/broadcasts as GN officers act on them.
    const socket = getSocket();
    if (socket) {
      const refreshAppts = () => appointmentAPI.getMyBookings().then(r => setAppts(r.data?.data || [])).catch(()=>{});
      const refreshBroadcasts = () => broadcastAPI.getMine().then(r => setBroadcasts(r.data?.data || [])).catch(()=>{});
      socket.on('appointment:status_updated', refreshAppts);
      socket.on('appointment:signed', refreshAppts);
      socket.on('queue:position_updated', refreshAppts);
      socket.on('broadcast:new', refreshBroadcasts);
      return () => {
        socket.off('appointment:status_updated', refreshAppts);
        socket.off('appointment:signed', refreshAppts);
        socket.off('queue:position_updated', refreshAppts);
        socket.off('broadcast:new', refreshBroadcasts);
      };
    }
  }, []);

  const pendingDocs  = docs.filter(d => d.status === 'pending').length;
  const activeAppts  = appointments.filter(a => a.status === 'confirmed').length;
  const deleteApplication = async (document) => {
    if (!window.confirm(t('applications.deleteConfirm'))) return;
    setDeletingId(document._id);
    setDeleteError('');
    try {
      await documentAPI.deleteDocument(document._id);
      setDocs(current => current.filter(item => item._id !== document._id));
    } catch (error) {
      setDeleteError(error.response?.data?.message || t('applications.deleteFailed'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="page-shell">
      <Sidebar role="citizen" />
      <div className="main-area">
        <Topbar name={profile?.fullName || 'Citizen'} role="citizen" />
        <div className="page-content">

          {/* Welcome banner */}
          <div style={s.banner}>
            <div>
              <div style={s.bannerSub}>WELCOME BACK</div>
              <div style={s.bannerName}>{profile?.fullName || 'Citizen'}</div>
              <div style={s.bannerNic}>NIC: {profile?.nic || '—'}</div>
            </div>
            <div style={s.bannerBadge}>
              <span style={{fontSize:11,fontWeight:700,letterSpacing:'0.1em',color:'rgba(255,255,255,0.6)'}}>VERIFICATION STATUS</span>
              <div style={{display:'flex',alignItems:'center',gap:8,marginTop:6}}>
                <span style={{width:8,height:8,borderRadius:'50%',background:'#22c55e',display:'inline-block'}}/>
                <span style={{color:'#fff',fontWeight:700}}>VERIFIED CITIZEN</span>
              </div>
            </div>
          </div>

          {/* Assigned division — read-only from the citizen profile response. */}
          <div className="card" style={{ padding: '18px 22px', marginBottom: 28, display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 42, height: 42, borderRadius: 10, background: 'rgba(254,112,51,0.12)', display: 'grid', placeItems: 'center', fontSize: 20 }}>📍</div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: '#75777f', marginBottom: 3 }}>YOUR GN DIVISION · READ ONLY</div>
              {profileLoading ? (
                <div style={{ color: '#75777f' }}>Loading your assigned division…</div>
              ) : profile?.gnDivisionId ? (
                <div style={{ color: '#0d2348', fontWeight: 700 }}>
                  {profile.gnDivisionId.divisionName || 'Division name unavailable'} ({profile.gnDivisionId.divisionCode || '—'})
                  <span style={{ color: '#75777f', fontWeight: 400 }}> · Officer: {profile.gnId?.name || 'No GN officer assigned'}</span>
                </div>
              ) : <div style={{ color: '#75777f' }}>No GN division is currently recorded for your account.</div>}
            </div>
          </div>

          {/* Stats */}
          <div style={s.statsGrid}>
            {[
              { label:'Active Applications', value: pendingDocs || 0,  color:'#fe7033', icon:'📋' },
              { label:'Appointments Booked', value: activeAppts || 0,  color:'#3b82f6', icon:'📅' },
              { label:'Documents Ready',     value: docs.filter(d=>d.status==='approved').length, color:'#22c55e', icon:'✅' },
              { label:'Pending Payments',    value: 0,                 color:'#a78bfa', icon:'💳' },
            ].map(stat=>(
              <div key={stat.label} className="card" style={s.statCard}>
                <div style={{fontSize:28,marginBottom:8}}>{stat.icon}</div>
                <div style={{...s.statValue, color:stat.color}}>{stat.value}</div>
                <div style={s.statLabel}>{stat.label}</div>
              </div>
            ))}
          </div>

          {/* Services Grid */}
          <h2 style={s.sectionTitle}>Available Services</h2>
          <div style={s.servicesGrid}>
            {servicesError && <div className="alert alert-error" role="alert">{servicesError}</div>}
            {services.map(sv=>(
              <Link key={sv.key} to={`/citizen/apply/${sv.key}`} style={{textDecoration:'none'}}>
                <div className="card" style={s.serviceCard}>
                  <div style={s.serviceIcon}>{CATEGORY_ICONS[sv.category] || '📄'}</div>
                  <div style={s.serviceLabel}>{translated(sv, language, 'name')}</div>
                  <div style={{ fontSize:12, color:'#75777f', marginBottom:12 }}>{translated(sv, language, 'gnRole')}</div>
                  <div style={s.serviceArrow}>Apply Now →</div>
                </div>
              </Link>
            ))}
          </div>

          {/* Recent Activity */}
          <div style={{ display:'grid', gridTemplateColumns:'1.4fr 0.9fr', gap:20 }}>
            <div>
              {docs.length > 0 && (
                <>
                  <h2 style={s.sectionTitle}>Recent Applications</h2>
                  {deleteError && <div className="alert alert-error" role="alert">{deleteError}</div>}
                  <div className="card" style={{padding:0, overflow:'hidden'}}>
                    <div className="table-wrapper">
                      <table>
                        <thead>
                          <tr>
                            <th>Reference</th><th>Service</th><th>Submitted</th><th>Status</th><th>{t('applications.actions')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {docs.slice(0,5).map(d=>(
                            <tr key={d._id}>
                              <td style={{fontFamily:'monospace', color:'#fe7033'}}>{d.referenceNo || 'GN/—'}</td>
                              <td>{d.documentType}</td>
                              <td style={{color:'#75777f'}}>{new Date(d.createdAt).toLocaleDateString()}</td>
                              <td><span className={`badge badge-${d.status}`}>{d.status}</span></td>
                              <td>{d.status !== 'approved' && <button type="button" className="btn btn-outline btn-sm"
                                disabled={deletingId === d._id} onClick={() => deleteApplication(d)}>
                                {deletingId === d._id ? t('applications.deleting') : t('applications.delete')}
                              </button>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
            <div>
              <h2 style={s.sectionTitle}>Notifications</h2>
              <div className="card" style={{ padding:'18px 20px' }}>
                {broadcasts.length === 0 ? (
                  <div style={{ color:'#75777f', fontSize:13 }}>No announcements yet.</div>
                ) : broadcasts.slice(0,4).map(b => (
                  <div key={b._id} style={{ padding:'10px 0', borderBottom:'1px solid #f0f3ff' }}>
                    <div style={{ fontWeight:700, color:'#0d2348', marginBottom:4 }}>{b.title}</div>
                    <div style={{ fontSize:12, color:'#75777f', lineHeight:1.5 }}>{b.message}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const s = {
  banner: {
    background:'linear-gradient(135deg, #0d2348, #1e3a6e)',
    borderRadius:12, padding:'28px 32px', marginBottom:28,
    display:'flex', justifyContent:'space-between', alignItems:'center',
    color:'#fff',
  },
  bannerSub: { fontSize:11, fontWeight:700, letterSpacing:'0.2em', color:'#fe7033', marginBottom:4 },
  bannerName: { fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, fontSize:32, lineHeight:1 },
  bannerNic:  { color:'rgba(255,255,255,0.45)', fontSize:13, marginTop:4 },
  bannerBadge: { textAlign:'right' },
  statsGrid: { display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:16, marginBottom:32 },
  statCard:  { padding:'24px 20px', textAlign:'center' },
  statValue: { fontSize:36, fontWeight:800, fontFamily:"'Barlow Condensed', sans-serif", lineHeight:1 },
  statLabel: { fontSize:13, color:'#75777f', fontWeight:600, marginTop:4 },
  sectionTitle: { fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, fontSize:22, color:'#0d2348', marginBottom:16, letterSpacing:'0.02em' },
  servicesGrid: { display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:16, marginBottom:32 },
  serviceCard: { padding:'24px 20px', cursor:'pointer', transition:'all 0.18s', ':hover':{transform:'translateY(-2px)'} },
  serviceIcon: { fontSize:32, marginBottom:12 },
  serviceLabel: { fontWeight:700, fontSize:15, color:'#111c2c', marginBottom:10, lineHeight:1.3 },
  serviceMeta: { display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 },
  serviceTime: { fontSize:12, color:'#75777f' },
  serviceArrow: { fontSize:13, color:'#fe7033', fontWeight:700, letterSpacing:'0.04em' },
};
