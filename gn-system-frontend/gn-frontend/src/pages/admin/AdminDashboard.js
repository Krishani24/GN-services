// ── src/pages/admin/AdminDashboard.js ───────────────────────────────────────
import React, { useEffect, useState } from 'react';
import { adminAPI } from '../../services/api';

const DISTRICTS = [
  { name:'Colombo',      apps:312, opacity:1.0 },
  { name:'Gampaha',      apps:245, opacity:0.85 },
  { name:'Kandy',        apps:198, opacity:0.70 },
  { name:'Galle',        apps:176, opacity:0.62 },
  { name:'Matara',       apps:134, opacity:0.50 },
  { name:'Kurunegala',   apps:121, opacity:0.44 },
  { name:'Ratnapura',    apps:98,  opacity:0.36 },
  { name:'Badulla',      apps:87,  opacity:0.32 },
  { name:'Jaffna',       apps:65,  opacity:0.26 },
];

const ALERTS = [
  { type:'error',   title:'High Queue Alert',        body:'Colombo District GN offices exceeding 50 pending.',    time:'2m ago' },
  { type:'warning', title:'Slow Processing Detected', body:'Gampaha avg. processing time above 5 days.',          time:'18m ago' },
  { type:'info',    title:'System Maintenance',       body:'Scheduled DB maintenance tonight at 02:00 AM.',       time:'1h ago' },
];

const ACTIVITY = [
  { officer:'Asanka Silva',  initials:'AS', div:'Colombo-04',  action:'Approved — Certificate of Residence', time:'Just now',  color:'#fe7033' },
  { officer:'Damith Wijeya', initials:'DW', div:'Kandy-07',    action:'Rejected — Income Certificate',       time:'4 min ago', color:'#3b82f6' },
  { officer:'Ravi Perera',   initials:'RP', div:'Galle-02',    action:'Approved — Character Certificate',    time:'11 min ago',color:'#a78bfa' },
  { officer:'Nimal Ratne',   initials:'NR', div:'Matara-01',   action:'Queue broadcast sent',                time:'22 min ago',color:'#22c55e' },
];

const humanizeDocType = (v) => (v || '—').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const formatHour = (h) => `${String(h).padStart(2, '0')}:00`;

export default function AdminDashboard() {
  const [period, setPeriod] = useState('today');
  const [overview, setOverview] = useState(null);
  const [citizens, setCitizens] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [activeTab, setActiveTab] = useState('citizens');
  const [showAddOfficer, setShowAddOfficer] = useState(false);
  const [officerForm, setOfficerForm] = useState({ name: '', email: '', password: '', phone: '', gnCode: '', divisionId: '', divisionName: '' });
  const [officerError, setOfficerError] = useState('');
  const [creatingOfficer, setCreatingOfficer] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');

  const loadData = () => {
    Promise.all([adminAPI.getOverview(), adminAPI.getCitizens(), adminAPI.getOfficers()]).then(([o, c, r]) => {
      setOverview(o.data?.data);
      setCitizens(c.data?.data || []);
      setOfficers(r.data?.data || []);
    }).catch(()=>{});
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (activeTab !== 'audit') return;
    setAuditLoading(true);
    adminAPI.getAuditLogs({ limit: 50 })
      .then(r => setAuditLogs(r.data?.data || []))
      .catch(() => setAuditLogs([]))
      .finally(() => setAuditLoading(false));
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'analytics') return;
    setAnalyticsLoading(true);
    setAnalyticsError('');
    adminAPI.getAnalytics()
      .then(r => setAnalytics(r.data?.data || null))
      .catch(err => setAnalyticsError(err.response?.data?.message || 'Could not load analytics.'))
      .finally(() => setAnalyticsLoading(false));
  }, [activeTab]);

  const stats = overview?.stats || {};
  const divisions = overview?.divisions || [];
  const services = overview?.services || [];
  const recentAppointments = overview?.recentAppointments || [];

  const toggleCitizenStatus = async (id, isActive) => {
    await adminAPI.updateCitizenStatus(id, isActive);
    loadData();
  };

  const toggleOfficerStatus = async (id, isActive) => {
    await adminAPI.updateOfficerStatus(id, isActive);
    loadData();
  };

  const handleCreateOfficer = async () => {
    setOfficerError('');
    if (!officerForm.name || !officerForm.email || !officerForm.password || !officerForm.gnCode || !officerForm.divisionId || !officerForm.divisionName) {
      setOfficerError('Please fill in all required fields.');
      return;
    }
    setCreatingOfficer(true);
    try {
      await adminAPI.createOfficer(officerForm);
      setShowAddOfficer(false);
      setOfficerForm({ name: '', email: '', password: '', phone: '', gnCode: '', divisionId: '', divisionName: '' });
      loadData();
    } catch (err) {
      setOfficerError(err.response?.data?.message || 'Could not create officer account.');
    } finally {
      setCreatingOfficer(false);
    }
  };

  return (
    <div className="page-shell" style={{ background:'#08182e' }}>
      {/* Custom dark sidebar for admin */}
      <aside style={sidebarStyle}>
        <div style={{ padding:'24px 20px 20px', display:'flex', alignItems:'center', gap:12, borderBottom:'1px solid rgba(255,255,255,0.06)', marginBottom:8 }}>
          <div style={{ width:40,height:40,background:'#fe7033',borderRadius:8,display:'flex',alignItems:'center',justifyContent:'center',fontSize:18 }}>🏛️</div>
          <div>
            <div style={{ color:'#fff',fontFamily:"'Barlow Condensed', sans-serif",fontWeight:700,fontSize:16,letterSpacing:'0.05em' }}>GovPortal LK</div>
            <div style={{ color:'rgba(255,255,255,0.25)',fontSize:9,fontWeight:700,letterSpacing:'0.15em' }}>ADMIN OVERSIGHT</div>
          </div>
        </div>
        {[
          { icon:'📊', label:'Oversight Command', tab: null },
          { icon:'🗺️', label:'District Overview', tab: null },
          { icon:'🏅', label:'Officer Accounts', tab:'officers' },
          { icon:'👥', label:'Citizen Registry', tab:'citizens' },
          { icon:'📈', label:'Reports & Analytics', tab:'analytics' },
          { icon:'📋', label:'Audit Logs', tab:'audit' },
          { icon:'⚙️', label:'System Config', tab: null },
        ].map(item => {
          const isActive = item.tab ? activeTab === item.tab : item.label === 'Oversight Command' && !['officers','citizens','audit','analytics'].includes(activeTab);
          return (
            <div
              key={item.label}
              onClick={() => item.tab && setActiveTab(item.tab)}
              style={{
                display:'flex', alignItems:'center', gap:12,
                padding:'11px 20px', margin:'2px 8px', borderRadius:6, cursor: item.tab ? 'pointer' : 'default',
                background: isActive ? 'rgba(254,112,51,0.15)' : 'transparent',
                color: isActive ? '#fe7033' : 'rgba(255,255,255,0.4)',
                fontSize:14, fontWeight: isActive ? 700 : 500,
              }}
            >
              <span style={{ fontSize:17 }}>{item.icon}</span>{item.label}
            </div>
          );
        })}
        <div style={{ marginTop:'auto', padding:'16px 16px', borderTop:'1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:12 }}>
            <span style={{ width:7,height:7,borderRadius:'50%',background:'#22c55e',display:'inline-block' }}/>
            <span style={{ color:'rgba(255,255,255,0.3)',fontSize:12 }}>All systems operational</span>
          </div>
          <button style={{ width:'100%',padding:'9px',background:'rgba(186,26,26,0.15)',border:'1px solid rgba(186,26,26,0.25)',borderRadius:6,color:'#fca5a5',fontSize:13,fontWeight:600,cursor:'pointer' }}>
            ↩ Sign Out
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="main-area" style={{ background:'#08182e' }}>
        {/* Dark topbar */}
        <div style={darkTopbar}>
          <div style={{ display:'flex',alignItems:'center',gap:12 }}>
            <div style={{ width:3,height:20,background:'#fe7033',borderRadius:2 }}/>
            <span style={{ fontSize:11,fontWeight:700,letterSpacing:'0.18em',color:'rgba(255,255,255,0.3)' }}>CIVIC SENTINEL GATEWAY</span>
          </div>
          <div style={{ display:'flex',alignItems:'center',gap:16 }}>
            <div style={{ display:'flex',alignItems:'center',gap:6,background:'rgba(34,197,94,0.1)',border:'1px solid rgba(34,197,94,0.2)',borderRadius:99,padding:'4px 12px' }}>
              <span style={{ width:6,height:6,borderRadius:'50%',background:'#22c55e',display:'inline-block' }}/>
              <span style={{ fontSize:11,fontWeight:700,color:'#22c55e',letterSpacing:'0.06em' }}>SYSTEM LIVE</span>
            </div>
            <div style={{ width:36,height:36,borderRadius:'50%',background:'linear-gradient(135deg,#fe7033,#0d2348)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:13,fontWeight:800,color:'#fff' }}>A</div>
          </div>
        </div>

        <div className="page-content">
          {/* Header */}
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:28 }}>
            <div>
              <div style={{ fontSize:11,fontWeight:700,letterSpacing:'0.2em',color:'#fe7033',marginBottom:4 }}>SYSTEM OVERSIGHT</div>
              <h1 style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:900,fontSize:36,color:'#fff',lineHeight:1 }}>
                Command Dashboard
              </h1>
            </div>
            <div style={{ display:'flex',gap:8 }}>
              {['today','week','month'].map(p=>(
                <button key={p} onClick={()=>setPeriod(p)} style={{
                  padding:'7px 16px', borderRadius:6, border:'1px solid rgba(255,255,255,0.1)',
                  background: period===p ? '#fe7033' : 'rgba(255,255,255,0.05)',
                  color: period===p ? '#fff' : 'rgba(255,255,255,0.4)',
                  fontSize:12, fontWeight:700, cursor:'pointer', letterSpacing:'0.06em', textTransform:'uppercase',
                }}>
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Big stats */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:16, marginBottom:28 }}>
            {[
              { label:'Citizens Registered', value: stats.citizens || 0, delta:'+Live', icon:'👥', color:'#fe7033' },
              { label:'Active Officers', value: stats.officers || 0, delta:'Online', icon:'🏅', color:'#22c55e' },
              { label:'Appointments', value: stats.appointments || 0, delta:'Tracked', icon:'📅', color:'#3b82f6' },
              { label:'Pending Reviews', value: stats.pendingDocuments || 0, delta:'Action', icon:'🚨', color:'#f59e0b' },
            ].map(stat => (
              <div key={stat.label} style={darkCard}>
                <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:12 }}>
                  <span style={{ fontSize:22 }}>{stat.icon}</span>
                  <span style={{ fontSize:11,fontWeight:700,color:stat.color,background:`${stat.color}20`,padding:'3px 10px',borderRadius:99 }}>{stat.delta}</span>
                </div>
                <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:900,fontSize:42,color:'#fff',lineHeight:1,marginBottom:4 }}>{stat.value}</div>
                <div style={{ fontSize:12,color:'rgba(255,255,255,0.35)',fontWeight:600 }}>{stat.label}</div>
              </div>
            ))}
          </div>

          {/* Bento: heatmap + alerts */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 360px', gap:20, marginBottom:24 }}>

            {/* District Heatmap */}
            <div style={darkCard}>
              <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20 }}>
                <h3 style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:800,fontSize:20,color:'#fff' }}>
                  District Application Heatmap
                </h3>
                <div style={{ display:'flex',gap:6,alignItems:'center' }}>
                  {[0.1,0.3,0.5,0.7,1.0].map(o=>(
                    <div key={o} style={{ width:20,height:20,borderRadius:4,background:`rgba(254,112,51,${o})` }}/>
                  ))}
                  <span style={{ color:'rgba(255,255,255,0.3)',fontSize:11 }}>Low → High</span>
                </div>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:10 }}>
                {divisions.map(d=>(
                  <div key={d.id} style={{
                    background:'rgba(254,112,51,0.2)',
                    border:'1px solid rgba(254,112,51,0.35)',
                    borderRadius:8, padding:'16px 14px',
                    display:'flex', flexDirection:'column', alignItems:'center',
                    cursor:'pointer',
                  }}>
                    <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:800,fontSize:24,color:'#fff' }}>{d.citizens}</div>
                    <div style={{ fontSize:11,color:'rgba(255,255,255,0.5)',fontWeight:600,marginTop:2 }}>{d.name}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Alerts panel */}
            <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
              <div style={darkCard}>
                <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16 }}>
                  <h3 style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:800,fontSize:18,color:'#fff' }}>System Alerts</h3>
                  <span style={{ background:'rgba(186,26,26,0.2)',color:'#fca5a5',borderRadius:99,padding:'2px 10px',fontSize:12,fontWeight:700 }}>3 Active</span>
                </div>
                {[
                  { type:'warning', title:'Pending Reviews', body:`${stats.pendingDocuments || 0} documents awaiting officer action`, time:'Now' },
                  { type:'info', title:'System Services', body:`${services.length} service types and ${overview?.documentTypes?.length || 0} document types are configured`, time:'Live' },
                ].map((a,i)=>(
                  <div key={i} style={{
                    padding:'12px 14px', borderRadius:8, marginBottom:10,
                    background: a.type==='warning' ? 'rgba(254,112,51,0.1)' : 'rgba(59,130,246,0.1)',
                    borderLeft:`3px solid ${a.type==='warning'?'#fe7033':'#3b82f6'}`,
                  }}>
                    <div style={{ display:'flex',justifyContent:'space-between',marginBottom:4 }}>
                      <span style={{ fontWeight:700,fontSize:13,color:'#fff' }}>{a.title}</span>
                      <span style={{ fontSize:11,color:'rgba(255,255,255,0.3)' }}>{a.time}</span>
                    </div>
                    <div style={{ fontSize:12,color:'rgba(255,255,255,0.4)',lineHeight:1.4 }}>{a.body}</div>
                  </div>
                ))}
              </div>

              {/* Quick stats card */}
              <div style={{...darkCard, background:'linear-gradient(135deg,rgba(254,112,51,0.15),rgba(13,35,72,0.8))', position:'relative', overflow:'hidden'}}>
                <div style={{ position:'absolute',bottom:-20,right:-20,fontSize:80,opacity:0.08 }}>🏛️</div>
                <div style={{ fontSize:11,fontWeight:700,letterSpacing:'0.18em',color:'#fe7033',marginBottom:8 }}>HOTLINE</div>
                <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:900,fontSize:40,color:'#fff' }}>1919</div>
                <div style={{ fontSize:12,color:'rgba(255,255,255,0.4)',marginTop:4 }}>National Citizen Information Line</div>
              </div>
            </div>
          </div>

          <div style={{ display:'flex', gap:8, marginBottom:16 }}>
            {['citizens','officers','activity','analytics','audit'].map(tab => (
              <button key={tab} onClick={() => setActiveTab(tab)} style={{ padding:'8px 14px', borderRadius:6, background: activeTab===tab ? '#fe7033' : 'rgba(255,255,255,0.06)', color: activeTab===tab ? '#fff' : 'rgba(255,255,255,0.45)', border:'1px solid rgba(255,255,255,0.08)', cursor:'pointer', textTransform:'capitalize' }}>{tab === 'audit' ? 'Audit Logs' : tab === 'analytics' ? 'Reports & Analytics' : tab}</button>
            ))}
          </div>

          {activeTab === 'citizens' && (
            <div style={darkCard}>
              <h3 style={{ ...darkTitle, marginBottom:12 }}>Citizen Management</h3>
              <table style={{ width:'100%', borderCollapse:'collapse' }}>
                <thead><tr>{['Name','NIC','Division','Status'].map(h => <th key={h} style={tableHead}>{h}</th>)}</tr></thead>
                <tbody>
                  {citizens.map(c => (
                    <tr key={c._id}>
                      <td style={tableCell}>{c.fullName}</td>
                      <td style={tableCell}>{c.nic}</td>
                      <td style={tableCell}>{c.divisionId}</td>
                      <td style={tableCell}><button onClick={() => toggleCitizenStatus(c._id, !(c.userId?.isActive ?? true))} style={{ ...actionBtn, background: (c.userId?.isActive ?? true) ? 'rgba(34,197,94,0.12)' : 'rgba(186,26,26,0.15)', color: (c.userId?.isActive ?? true) ? '#22c55e' : '#fca5a5' }}>{(c.userId?.isActive ?? true) ? 'Active' : 'Inactive'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'officers' && (
            <div style={darkCard}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 }}>
                <h3 style={darkTitle}>Officer Management</h3>
                <button
                  onClick={() => setShowAddOfficer(v => !v)}
                  style={{ padding:'8px 16px', borderRadius:6, background:'#fe7033', color:'#fff', border:'none', fontSize:13, fontWeight:700, cursor:'pointer' }}
                >
                  {showAddOfficer ? 'Cancel' : '+ Add Officer'}
                </button>
              </div>

              {showAddOfficer && (
                <div style={{ background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.08)', borderRadius:10, padding:'18px 20px', marginBottom:18 }}>
                  <div style={{ fontSize:11, color:'rgba(255,255,255,0.4)', marginBottom:14, lineHeight:1.5 }}>
                    Officer accounts are provisioned by admins only — there is no public self-registration for GN Officers.
                  </div>
                  {officerError && <div className="alert alert-error" style={{ marginBottom:14, fontSize:13 }}>{officerError}</div>}
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:12, marginBottom:12 }}>
                    <input className="input" placeholder="Full Name" value={officerForm.name} onChange={e => setOfficerForm(f => ({ ...f, name: e.target.value }))} />
                    <input className="input" placeholder="Email" type="email" value={officerForm.email} onChange={e => setOfficerForm(f => ({ ...f, email: e.target.value }))} />
                    <input className="input" placeholder="Temporary Password (min 8 chars)" type="password" value={officerForm.password} onChange={e => setOfficerForm(f => ({ ...f, password: e.target.value }))} />
                    <input className="input" placeholder="Phone" value={officerForm.phone} onChange={e => setOfficerForm(f => ({ ...f, phone: e.target.value }))} />
                    <input className="input" placeholder="GN Code (e.g. COL-002)" value={officerForm.gnCode} onChange={e => setOfficerForm(f => ({ ...f, gnCode: e.target.value }))} />
                    <input className="input" placeholder="Division ID (e.g. COL-01)" value={officerForm.divisionId} onChange={e => setOfficerForm(f => ({ ...f, divisionId: e.target.value }))} />
                    <input className="input" placeholder="Division Name (e.g. Colombo 01)" value={officerForm.divisionName} onChange={e => setOfficerForm(f => ({ ...f, divisionName: e.target.value }))} />
                  </div>
                  <button className="btn btn-secondary btn-sm" disabled={creatingOfficer} onClick={handleCreateOfficer}>
                    {creatingOfficer ? 'Creating…' : 'Create Officer Account'}
                  </button>
                </div>
              )}

              <table style={{ width:'100%', borderCollapse:'collapse' }}>
                <thead><tr>{['Name','Division','Phone','Status'].map(h => <th key={h} style={tableHead}>{h}</th>)}</tr></thead>
                <tbody>
                  {officers.map(o => (
                    <tr key={o._id}>
                      <td style={tableCell}>{o.name}</td>
                      <td style={tableCell}>{o.divisionName}</td>
                      <td style={tableCell}>{o.phone || '—'}</td>
                      <td style={tableCell}><button onClick={() => toggleOfficerStatus(o._id, !(o.userId?.isActive ?? true))} style={{ ...actionBtn, background: (o.userId?.isActive ?? true) ? 'rgba(34,197,94,0.12)' : 'rgba(186,26,26,0.15)', color: (o.userId?.isActive ?? true) ? '#22c55e' : '#fca5a5' }}>{(o.userId?.isActive ?? true) ? 'Active' : 'Inactive'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'activity' && (
            <div style={darkCard}>
              <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',padding:'0 0 16px',borderBottom:'1px solid rgba(255,255,255,0.06)',marginBottom:0 }}>
                <h3 style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:800,fontSize:20,color:'#fff' }}>Recent Activity</h3>
              </div>
              <table style={{ width:'100%',borderCollapse:'collapse' }}>
                <thead>
                  <tr>
                    {['Officer','Division','Action','Time'].map(h=>(
                      <th key={h} style={{ padding:'12px 16px',textAlign:'left',fontSize:11,fontWeight:700,letterSpacing:'0.1em',color:'rgba(255,255,255,0.25)',borderBottom:'1px solid rgba(255,255,255,0.06)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(recentAppointments.length ? recentAppointments : ACTIVITY).map((row,i)=>(
                    <tr key={i}>
                      <td style={{ padding:'14px 16px',borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
                        <div style={{ display:'flex',alignItems:'center',gap:10 }}>
                          <div style={{ width:32,height:32,borderRadius:'50%',background:'linear-gradient(135deg,#fe7033,#0d2348)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:11,fontWeight:800,color:'#fff' }}>{(row.citizenId?.fullName || row.officer || 'A').split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase()}</div>
                          <span style={{ fontSize:14,fontWeight:600,color:'#fff' }}>{row.citizenId?.fullName || row.officer}</span>
                        </div>
                      </td>
                      <td style={{ padding:'14px 16px',fontSize:13,color:'rgba(255,255,255,0.4)',borderBottom:'1px solid rgba(255,255,255,0.04)' }}>{row.gnId?.divisionName || row.div || '—'}</td>
                      <td style={{ padding:'14px 16px',fontSize:13,color:'rgba(255,255,255,0.6)',borderBottom:'1px solid rgba(255,255,255,0.04)' }}>{row.documentType || row.action || 'Appointment recorded'}</td>
                      <td style={{ padding:'14px 16px',fontSize:12,color:'rgba(255,255,255,0.25)',borderBottom:'1px solid rgba(255,255,255,0.04)' }}>{row.createdAt ? new Date(row.createdAt).toLocaleString() : row.time}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {activeTab === 'analytics' && (
            <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
              {analyticsLoading ? (
                <div style={darkCard}><div style={{ ...tableCell, textAlign:'center', padding:'32px' }}>Loading analytics…</div></div>
              ) : analyticsError ? (
                <div style={darkCard}><div className="alert alert-error">{analyticsError}</div></div>
              ) : !analytics ? (
                <div style={darkCard}><div style={{ ...tableCell, textAlign:'center', padding:'32px' }}>No analytics data available.</div></div>
              ) : (
                <>
                  {/* Request stats */}
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:16 }}>
                    {[
                      { label:'Total Requests', value: analytics.requestStats?.total || 0, icon:'📥', color:'#fe7033' },
                      { label:'Completed', value: analytics.requestStats?.completed || 0, icon:'✅', color:'#22c55e' },
                      { label:'Pending', value: analytics.requestStats?.pending || 0, icon:'⏳', color:'#f59e0b' },
                      { label:'Cancelled', value: analytics.requestStats?.cancelled || 0, icon:'✖️', color:'#ef4444' },
                    ].map(stat => (
                      <div key={stat.label} style={darkCard}>
                        <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:12 }}>
                          <span style={{ fontSize:22 }}>{stat.icon}</span>
                        </div>
                        <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:900,fontSize:36,color:'#fff',lineHeight:1,marginBottom:4 }}>{stat.value}</div>
                        <div style={{ fontSize:12,color:'rgba(255,255,255,0.35)',fontWeight:600 }}>{stat.label}</div>
                      </div>
                    ))}
                  </div>

                  {/* Rate cards */}
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:16 }}>
                    <div style={darkCard}>
                      <div style={{ fontSize:12,color:'rgba(255,255,255,0.35)',fontWeight:600,marginBottom:6 }}>Document Rejection Rate</div>
                      <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:900,fontSize:32,color:'#fff' }}>{analytics.docRejectionRate}%</div>
                      <div style={{ fontSize:12,color:'rgba(255,255,255,0.3)',marginTop:4 }}>{analytics.docApproved} approved · {analytics.docRejected} rejected</div>
                    </div>
                    <div style={darkCard}>
                      <div style={{ fontSize:12,color:'rgba(255,255,255,0.35)',fontWeight:600,marginBottom:6 }}>Cancellation Rate</div>
                      <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:900,fontSize:32,color:'#fff' }}>{analytics.cancellationRate}%</div>
                      <div style={{ fontSize:12,color:'rgba(255,255,255,0.3)',marginTop:4 }}>{analytics.requestStats?.cancelled || 0} of {analytics.requestStats?.total || 0} requests</div>
                    </div>
                  </div>

                  {/* Avg processing time + most requested services */}
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
                    <div style={darkCard}>
                      <h3 style={{ ...darkTitle, marginBottom:12 }}>Avg. Processing Time per Service</h3>
                      <table style={{ width:'100%', borderCollapse:'collapse' }}>
                        <thead><tr>{['Service','Avg Days','Completed'].map(h => <th key={h} style={tableHead}>{h}</th>)}</tr></thead>
                        <tbody>
                          {(analytics.avgProcessingTimePerService || []).length === 0 ? (
                            <tr><td colSpan={3} style={{...tableCell, textAlign:'center', padding:'24px'}}>No completed requests yet.</td></tr>
                          ) : analytics.avgProcessingTimePerService.map(s => (
                            <tr key={s.documentType}>
                              <td style={tableCell}>{humanizeDocType(s.documentType)}</td>
                              <td style={tableCell}>{s.avgProcessingDays}d</td>
                              <td style={tableCell}>{s.count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div style={darkCard}>
                      <h3 style={{ ...darkTitle, marginBottom:12 }}>Most Requested Services</h3>
                      <table style={{ width:'100%', borderCollapse:'collapse' }}>
                        <thead><tr>{['Service','Requests'].map(h => <th key={h} style={tableHead}>{h}</th>)}</tr></thead>
                        <tbody>
                          {(analytics.mostRequestedServices || []).map(s => (
                            <tr key={s.documentType}>
                              <td style={tableCell}>{humanizeDocType(s.documentType)}</td>
                              <td style={tableCell}>{s.count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Requests per division + peak hours */}
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
                    <div style={darkCard}>
                      <h3 style={{ ...darkTitle, marginBottom:12 }}>Requests per Division</h3>
                      <table style={{ width:'100%', borderCollapse:'collapse' }}>
                        <thead><tr>{['Division','Requests'].map(h => <th key={h} style={tableHead}>{h}</th>)}</tr></thead>
                        <tbody>
                          {(analytics.requestsPerDivision || []).map(d => (
                            <tr key={d.division}>
                              <td style={tableCell}>{d.division}</td>
                              <td style={tableCell}>{d.count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div style={darkCard}>
                      <h3 style={{ ...darkTitle, marginBottom:12 }}>Peak Hours</h3>
                      <table style={{ width:'100%', borderCollapse:'collapse' }}>
                        <thead><tr>{['Hour','Bookings'].map(h => <th key={h} style={tableHead}>{h}</th>)}</tr></thead>
                        <tbody>
                          {(analytics.peakHours || []).length === 0 ? (
                            <tr><td colSpan={2} style={{...tableCell, textAlign:'center', padding:'24px'}}>No booking data yet.</td></tr>
                          ) : analytics.peakHours.map(h => (
                            <tr key={h.hour}>
                              <td style={tableCell}>{formatHour(h.hour)}</td>
                              <td style={tableCell}>{h.count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'audit' && (
            <div style={darkCard}>
              <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',padding:'0 0 16px',borderBottom:'1px solid rgba(255,255,255,0.06)',marginBottom:0 }}>
                <h3 style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:800,fontSize:20,color:'#fff' }}>System Audit Trail</h3>
                <span style={{ fontSize:11, color:'rgba(255,255,255,0.3)' }}>Every state-changing action, most recent first</span>
              </div>
              <table style={{ width:'100%',borderCollapse:'collapse' }}>
                <thead>
                  <tr>
                    {['Actor','Role','Action','Description','When'].map(h=>(
                      <th key={h} style={tableHead}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {auditLoading ? (
                    <tr><td colSpan={5} style={{...tableCell, textAlign:'center', padding:'32px'}}>Loading audit logs…</td></tr>
                  ) : auditLogs.length === 0 ? (
                    <tr><td colSpan={5} style={{...tableCell, textAlign:'center', padding:'32px'}}>No audit events recorded yet.</td></tr>
                  ) : auditLogs.map(log => (
                    <tr key={log._id}>
                      <td style={tableCell}>{log.actorEmail || 'System'}</td>
                      <td style={{...tableCell, textTransform:'capitalize'}}>{log.actorRole || '—'}</td>
                      <td style={tableCell}><code style={{ fontSize:12, color:'#fe7033' }}>{log.action}</code></td>
                      <td style={{...tableCell, maxWidth:360}}>{log.description}</td>
                      <td style={{...tableCell, fontSize:12, color:'rgba(255,255,255,0.4)'}}>{new Date(log.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const sidebarStyle = {
  width:260, minHeight:'100vh', flexShrink:0,
  background:'#050f22', display:'flex', flexDirection:'column',
  position:'sticky', top:0, height:'100vh', overflowY:'auto',
  borderRight:'1px solid rgba(255,255,255,0.05)',
};
const darkTopbar = {
  height:64, background:'rgba(0,0,0,0.4)', borderBottom:'1px solid rgba(255,255,255,0.05)',
  display:'flex', alignItems:'center', justifyContent:'space-between',
  padding:'0 32px', position:'sticky', top:0, zIndex:100, backdropFilter:'blur(10px)',
};
const darkCard = {
  background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.07)',
  borderRadius:12, padding:'24px',
};
const darkTitle = { fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, fontSize:20, color:'#fff' };
const tableHead = { padding:'12px 16px', textAlign:'left', fontSize:11, fontWeight:700, letterSpacing:'0.1em', color:'rgba(255,255,255,0.25)', borderBottom:'1px solid rgba(255,255,255,0.06)' };
const tableCell = { padding:'14px 16px', fontSize:13, color:'rgba(255,255,255,0.75)', borderBottom:'1px solid rgba(255,255,255,0.04)' };
const actionBtn = { padding:'7px 12px', borderRadius:6, border:'none', fontSize:12, fontWeight:700, cursor:'pointer' };
