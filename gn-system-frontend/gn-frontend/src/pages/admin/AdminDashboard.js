// ── src/pages/admin/AdminDashboard.js ───────────────────────────────────────
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import GNDivisionSearch from '../../components/GNDivisionSearch';

const humanizeDocType = (v) => (v || '—').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const hasValidGnAccount = (officer) => officer?.userId?.role === 'gn';
const isActiveGnOfficer = (officer) => hasValidGnAccount(officer) && officer.userId.isActive === true && !officer.archivedAt;
const formatHour = (h) => `${String(h).padStart(2, '0')}:00`;
const STATUS_COLORS = { draft:'#9ca3af', submitted:'#3b82f6', under_review:'#f59e0b', approved:'#22c55e', rejected:'#ef4444' };

export default function AdminDashboard() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const handleLogout = async () => { await logout(); navigate('/login'); };
  const [period, setPeriod] = useState('today');
  const [overview, setOverview] = useState(null);
  const [overviewError, setOverviewError] = useState('');
  const [officerCountStatus, setOfficerCountStatus] = useState('loading');
  const [locationOverview, setLocationOverview] = useState(null);
  const [districtOptions, setDistrictOptions] = useState([]);
  const [selectedDistrict, setSelectedDistrict] = useState('All Districts');
  const [locationStatus, setLocationStatus] = useState('loading');
  const [locationError, setLocationError] = useState('');
  const [citizens, setCitizens] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [activeTab, setActiveTab] = useState('citizens');
  const [showAddOfficer, setShowAddOfficer] = useState(false);
  const [officerForm, setOfficerForm] = useState({ gnDivisionId: '', name: '', email: '', password: '' });
  const [officerDivision, setOfficerDivision] = useState(null);
  const [divisionAssignments, setDivisionAssignments] = useState([]);
  const [assignmentSearch, setAssignmentSearch] = useState('');
  const [assignmentPage, setAssignmentPage] = useState(1);
  const [assignmentPagination, setAssignmentPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [assignmentSelections, setAssignmentSelections] = useState({});
  const [assignmentError, setAssignmentError] = useState('');
  const [savingAssignmentId, setSavingAssignmentId] = useState('');
  const [officerError, setOfficerError] = useState('');
  const [officerActionError, setOfficerActionError] = useState('');
  const [officerActionMessage, setOfficerActionMessage] = useState('');
  const [deletingOfficerId, setDeletingOfficerId] = useState('');
  const [creatingOfficer, setCreatingOfficer] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');
  const [reportsSummary, setReportsSummary] = useState(null);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState('');

  const loadData = () => {
    setOfficerCountStatus('loading');
    setOverviewError('');
    const overviewLoad = adminAPI.getOverview()
      .then(response => {
        setOverview(response.data?.data || null);
        setOfficerCountStatus(typeof response.data?.data?.stats?.officers === 'number' ? 'success' : 'error');
      })
      .catch(error => {
        setOverview(null);
        setOfficerCountStatus('error');
        setOverviewError(error.response?.data?.message || (error.code === 'ECONNABORTED' ? 'Dashboard request timed out. Please retry.' : 'Could not reach the backend. Please retry.'));
      });
    const citizensLoad = adminAPI.getCitizens().then(response => setCitizens(response.data?.data || [])).catch(() => {});
    const officersLoad = adminAPI.getOfficers().then(response => setOfficers(response.data?.data || [])).catch(() => {});
    return Promise.all([overviewLoad, citizensLoad, officersLoad]);
  };

  const loadAssignments = useCallback(() => {
    setAssignmentLoading(true);
    return adminAPI.getDivisionAssignments({ search: assignmentSearch || undefined, page: assignmentPage, limit: 50 })
      .then(response => {
        const nextAssignments = response.data?.data?.divisions || [];
        setDivisionAssignments(nextAssignments);
        setAssignmentPagination(response.data?.pagination || { page: 1, pages: 1, total: nextAssignments.length });
        setAssignmentSelections(current => {
          const next = { ...current };
          nextAssignments.forEach(division => {
            next[division._id] = isActiveGnOfficer(division.assignedOfficerId)
              ? (division.assignedOfficerId?._id || (division.legacyCandidates?.length === 1 ? division.legacyCandidates[0]._id : ''))
              : (division.legacyCandidates?.length === 1 ? division.legacyCandidates[0]._id : '');
          });
          return next;
        });
        setAssignmentError('');
      })
      .catch(error => {
        setDivisionAssignments([]);
        setAssignmentError(error.response?.data?.message || 'Unable to load GN divisions.');
      })
      .finally(() => setAssignmentLoading(false));
  }, [assignmentPage, assignmentSearch]);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    let currentRequest = true;
    setLocationStatus('loading');
    setLocationOverview(null);
    setLocationError('');
    adminAPI.getDistrictOverview(selectedDistrict, { summaryOnly: selectedDistrict === 'All Districts' })
      .then(response => {
        if (!currentRequest) return;
        const data = response.data?.data;
        setLocationOverview(data || null);
        setDistrictOptions(data?.districts || []);
        setLocationStatus(data ? 'success' : 'error');
      })
      .catch(error => {
        if (!currentRequest) return;
        setLocationError(error.response?.data?.message || 'Unable to load location overview.');
        setLocationStatus('error');
      });
    return () => { currentRequest = false; };
  }, [selectedDistrict]);

  useEffect(() => {
    if (activeTab === 'officers') loadAssignments();
  }, [activeTab, loadAssignments]);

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

  useEffect(() => {
    if (activeTab !== 'reports') return;
    setReportsLoading(true);
    setReportsError('');
    adminAPI.getReportsSummary()
      .then(r => setReportsSummary(r.data?.data || null))
      .catch(err => setReportsError(err.response?.data?.message || 'Could not load reports summary.'))
      .finally(() => setReportsLoading(false));
  }, [activeTab]);

  const stats = overview?.stats || {};
  const divisions = overview?.divisions || [];
  const locationDivisions = locationOverview?.divisions || [];
  const locationDistrictSummaries = locationOverview?.districtSummaries || [];
  const services = overview?.services || [];
  const recentAppointments = overview?.recentAppointments || [];

  const toggleCitizenStatus = async (id, isActive) => {
    await adminAPI.updateCitizenStatus(id, isActive);
    loadData();
  };

  const toggleOfficerStatus = async (id, isActive) => {
    setOfficerActionError('');
    setOfficerActionMessage('');
    try {
      await adminAPI.updateOfficerStatus(id, isActive);
      await Promise.all([loadData(), loadAssignments()]);
    } catch (error) {
      setOfficerActionError(error.response?.data?.message || 'Unable to update officer status.');
    }
  };

  const handleDeleteOfficer = async (officer) => {
    const assignedDivision = officer.gnDivisionId || officer.legacyDivisionId;
    const confirmed = window.confirm(
      `Remove ${officer.name}${assignedDivision ? ` from ${assignedDivision.divisionName}` : ''}? Historical records will be preserved and the account will be deactivated or deleted as appropriate.`
    );
    if (!confirmed) return;

    setOfficerActionError('');
    setOfficerActionMessage('');
    setDeletingOfficerId(officer._id);
    try {
      const response = await adminAPI.deleteOfficer(officer._id);
      setOfficerActionMessage(response.data?.message || 'Officer removed from division.');
      await Promise.all([loadData(), loadAssignments()]);
    } catch (error) {
      setOfficerActionError(error.response?.data?.message || 'Unable to remove this officer.');
    } finally {
      setDeletingOfficerId('');
    }
  };

  const handleCreateOfficer = async () => {
    setOfficerError('');
    if (!officerForm.gnDivisionId || !officerForm.name || !officerForm.email || !officerForm.password) {
      setOfficerError('Please fill in all required fields.');
      return;
    }
    const assigned = officerDivision?.assignedOfficerId;
    if (assigned) {
      setOfficerError(`This division is already assigned to ${assigned.name}. Replace or remove that assignment first.`);
      return;
    }
    setCreatingOfficer(true);
    try {
      await adminAPI.createOfficer(officerForm);
      setShowAddOfficer(false);
      setOfficerForm({ gnDivisionId: '', name: '', email: '', password: '' });
      setOfficerDivision(null);
      await Promise.all([loadData(), loadAssignments()]);
    } catch (err) {
      setOfficerError(err.response?.data?.message || 'Could not create officer account.');
    } finally {
      setCreatingOfficer(false);
    }
  };

  const saveDivisionAssignment = async (divisionId) => {
    const officerId = assignmentSelections[divisionId];
    if (!officerId) {
      setAssignmentError('Select an active GN officer before saving the assignment.');
      return;
    }
    setAssignmentError('');
    setSavingAssignmentId(divisionId);
    try {
      await adminAPI.assignDivisionOfficer(divisionId, officerId);
      await loadData();
      await loadAssignments();
    } catch (error) {
      setAssignmentError(error.response?.data?.message || 'Unable to save this division assignment.');
    } finally {
      setSavingAssignmentId('');
    }
  };

  return (
    <div className="page-shell" style={{ background:'var(--surface-dim)' }}>
      {/* Custom sidebar for admin */}
      <aside style={sidebarStyle}>
        <div style={{ padding:'24px 20px 20px', display:'flex', alignItems:'center', gap:12, borderBottom:'1px solid var(--outline-variant)', marginBottom:8 }}>
          <div style={{ width:40,height:40,background:'#fe7033',borderRadius:8,display:'flex',alignItems:'center',justifyContent:'center',fontSize:18 }}>🏛️</div>
          <div>
            <div style={{ color:'var(--on-surface)',fontFamily:"'Barlow Condensed', sans-serif",fontWeight:700,fontSize:16,letterSpacing:'0.05em' }}>GovPortal LK</div>
            <div style={{ color:'var(--outline)',fontSize:9,fontWeight:700,letterSpacing:'0.15em' }}>ADMIN OVERSIGHT</div>
          </div>
        </div>
        {[
          { icon:'📊', label:'Oversight Command', tab: null },
          { icon:'🗺️', label:'District Overview', tab: null, route:'/admin/gn-map' },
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
              onClick={() => { if (item.route) navigate(item.route); else if (item.tab) setActiveTab(item.tab); }}
              style={{
                display:'flex', alignItems:'center', gap:12,
                padding:'11px 20px', margin:'2px 8px', borderRadius:6, cursor: (item.tab || item.route) ? 'pointer' : 'default',
                background: isActive ? 'rgba(254,112,51,0.15)' : 'transparent',
                color: isActive ? '#fe7033' : 'var(--on-surface-variant)',
                fontSize:14, fontWeight: isActive ? 700 : 500,
              }}
            >
              <span style={{ fontSize:17 }}>{item.icon}</span>{item.label}
            </div>
          );
        })}
        <div style={{ marginTop:'auto', padding:'16px 16px', borderTop:'1px solid var(--outline-variant)' }}>
          <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:12 }}>
            <span style={{ width:7,height:7,borderRadius:'50%',background:'#22c55e',display:'inline-block' }}/>
            <span style={{ color:'var(--outline)',fontSize:12 }}>All systems operational</span>
          </div>
          <button onClick={handleLogout} style={{ width:'100%',padding:'9px',background:'var(--error-container)',border:'1px solid var(--error)',borderRadius:6,color:'var(--on-error-container)',fontSize:13,fontWeight:600,cursor:'pointer' }}>
            ↩ Sign Out
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="main-area" style={{ background:'var(--surface-dim)' }}>
        {/* Topbar */}
        <div style={darkTopbar}>
          <div style={{ display:'flex',alignItems:'center',gap:12 }}>
            <div style={{ width:3,height:20,background:'#fe7033',borderRadius:2 }}/>
            <span style={{ fontSize:11,fontWeight:700,letterSpacing:'0.18em',color:'var(--outline)' }}>CIVIC SENTINEL GATEWAY</span>
          </div>
          <div style={{ display:'flex',alignItems:'center',gap:16 }}>
            {/* Theme toggle */}
            <button
              style={themeToggleBtn}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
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
              <h1 style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:900,fontSize:36,color:'var(--on-surface)',lineHeight:1 }}>
                Command Dashboard
              </h1>
            </div>
            <div style={{ display:'flex',gap:8 }}>
              {['today','week','month'].map(p=>(
                <button key={p} onClick={()=>setPeriod(p)} style={{
                  padding:'7px 16px', borderRadius:6, border:'1px solid var(--outline-variant)',
                  background: period===p ? '#fe7033' : 'var(--surface-container)',
                  color: period===p ? '#fff' : 'var(--outline)',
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
              { label:'Active Officers', value: officerCountStatus === 'loading' ? 'Loading…' : officerCountStatus === 'error' ? 'Unable to load' : stats.officers, delta:'Accounts', icon:'🏅', color:'#22c55e' },
              { label:'Appointments', value: stats.appointments || 0, delta:'Tracked', icon:'📅', color:'#3b82f6' },
              { label:'Pending Reviews', value: stats.pendingDocuments || 0, delta:'Action', icon:'🚨', color:'#f59e0b' },
            ].map(stat => (
              <div key={stat.label} style={darkCard}>
                <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:12 }}>
                  <span style={{ fontSize:22 }}>{stat.icon}</span>
                  <span style={{ fontSize:11,fontWeight:700,color:stat.color,background:`${stat.color}20`,padding:'3px 10px',borderRadius:99 }}>{stat.delta}</span>
                </div>
                <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:900,fontSize:42,color:'var(--on-surface)',lineHeight:1,marginBottom:4 }}>{stat.value}</div>
                <div style={{ fontSize:12,color:'var(--outline)',fontWeight:600 }}>{stat.label}</div>
              </div>
            ))}
          </div>

          {/* Bento: heatmap + alerts */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 360px', gap:20, marginBottom:24 }}>

            {/* Existing dashboard heatmap, backed by overview API data */}
            <div style={darkCard}>
              <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20 }}>
                <h3 style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:800,fontSize:20,color:'var(--on-surface)' }}>
                  District Application Heatmap
                </h3>
                <div style={{ display:'flex',gap:6,alignItems:'center' }}>
                  {[0.1,0.3,0.5,0.7,1.0].map(opacity => <div key={opacity} style={{ width:20,height:20,borderRadius:4,background:`rgba(254,112,51,${opacity})` }} />)}
                  <span style={{ color:'var(--outline)',fontSize:11 }}>Low → High</span>
                </div>
              </div>
              {officerCountStatus === 'loading' ? (
                <div role="status" style={{ ...tableCell, textAlign:'center' }}>Loading district data…</div>
              ) : officerCountStatus === 'error' ? (
                <div role="alert" className="alert alert-error">Unable to load dashboard data. {overviewError}</div>
              ) : divisions.length === 0 ? (
                <div role="status" style={{ ...tableCell, textAlign:'center' }}>No location data available.</div>
              ) : (
                <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:10 }}>
                  {divisions.map(division => (
                    <div key={division.id} style={{ background:'rgba(254,112,51,0.2)', border:'1px solid rgba(254,112,51,0.35)', borderRadius:8, padding:'16px 14px', display:'flex', flexDirection:'column', alignItems:'center' }}>
                      <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:800,fontSize:24,color:'var(--on-surface)' }}>{division.citizens}</div>
                      <div style={{ fontSize:11,color:'var(--on-surface-variant)',fontWeight:600,marginTop:2 }}>{division.name}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Alerts panel */}
            <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
              <div style={darkCard}>
                <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16 }}>
                  <h3 style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:800,fontSize:18,color:'var(--on-surface)' }}>System Alerts</h3>
                  <span style={{ background:'var(--error-container)',color:'var(--on-error-container)',borderRadius:99,padding:'2px 10px',fontSize:12,fontWeight:700 }}>3 Active</span>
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
                      <span style={{ fontWeight:700,fontSize:13,color:'var(--on-surface)' }}>{a.title}</span>
                      <span style={{ fontSize:11,color:'var(--outline)' }}>{a.time}</span>
                    </div>
                    <div style={{ fontSize:12,color:'var(--on-surface-variant)',lineHeight:1.4 }}>{a.body}</div>
                  </div>
                ))}
              </div>

              {/* Quick stats card */}
              <div style={{...darkCard, background:'linear-gradient(135deg,rgba(254,112,51,0.15),rgba(13,35,72,0.8))', position:'relative', overflow:'hidden', border:'1px solid rgba(254,112,51,0.3)'}}>
                <div style={{ position:'absolute',bottom:-20,right:-20,fontSize:80,opacity:0.08 }}>🏛️</div>
                <div style={{ fontSize:11,fontWeight:700,letterSpacing:'0.18em',color:'#fe7033',marginBottom:8 }}>HOTLINE</div>
                <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:900,fontSize:40,color:'#fff' }}>1919</div>
                <div style={{ fontSize:12,color:'rgba(255,255,255,0.7)',marginTop:4 }}>National Citizen Information Line</div>
              </div>
            </div>
          </div>

          <div style={{ display:'flex', gap:8, marginBottom:16 }}>
            {['citizens','officers','activity','analytics','reports','audit'].map(tab => (
              <button key={tab} onClick={() => setActiveTab(tab)} style={{ padding:'8px 14px', borderRadius:6, background: activeTab===tab ? '#fe7033' : 'var(--surface-container)', color: activeTab===tab ? '#fff' : 'var(--outline)', border:'1px solid var(--outline-variant)', cursor:'pointer', textTransform:'capitalize' }}>{tab === 'audit' ? 'Audit Logs' : tab === 'analytics' ? 'Reports & Analytics' : tab === 'reports' ? 'Applications Report' : tab}</button>
            ))}
          </div>

          {activeTab === 'citizens' && (
            <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
              <div style={darkCard}>
                <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20 }}>
                  <h3 style={{ ...darkTitle, marginBottom:0 }}>Location Overview</h3>
                  <label style={{ display:'flex',alignItems:'center',gap:8,fontSize:12,color:'var(--outline)' }}>
                    Location
                    <select
                      className="select"
                      aria-label="Select location for Citizen Registry overview"
                      value={selectedDistrict}
                      onChange={event => {
                        setLocationOverview(null);
                        setLocationStatus('loading');
                        setLocationError('');
                        setSelectedDistrict(event.target.value);
                      }}
                      style={{ minWidth:170 }}
                    >
                      <option value="All Districts">All Districts</option>
                      {districtOptions.map(district => <option key={district} value={district}>{district}</option>)}
                    </select>
                  </label>
                </div>
                {locationStatus === 'loading' && <div role="status" style={{ ...tableCell, textAlign:'center' }}>Loading {selectedDistrict} locations…</div>}
                {locationStatus === 'error' && <div role="alert" className="alert alert-error">{locationError || 'Unable to load location overview.'}</div>}
                {locationStatus === 'success' && selectedDistrict === 'All Districts' && (
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:10 }}>
                    {locationDistrictSummaries.map(item => (
                      <button key={item.district} onClick={() => setSelectedDistrict(item.district)} style={{ ...darkCard, cursor:'pointer', textAlign:'left', color:'var(--on-surface)' }}>
                        <strong>{item.district}</strong>
                        <div style={{ fontSize:12, color:'var(--outline)', marginTop:4 }}>{item.totalDivisions.toLocaleString()} GN divisions</div>
                      </button>
                    ))}
                  </div>
                )}
                {locationStatus === 'success' && selectedDistrict !== 'All Districts' && locationDivisions.length === 0 && (
                  <div role="status" style={{ ...tableCell, textAlign:'center' }}>No location records found for {selectedDistrict}.</div>
                )}
                {locationStatus === 'success' && selectedDistrict !== 'All Districts' && locationDivisions.length > 0 && (
                  <>
                    {locationOverview.summary.unmappedDivisionCount > 0 && (
                      <div role="status" style={{ fontSize:11,color:'var(--outline)',marginBottom:12 }}>
                        {locationOverview.summary.unmappedDivisionCount} division(s) have no district mapping and are excluded.
                      </div>
                    )}
                    <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:10 }}>
                      {locationDivisions.map(division => {
                        const maxCitizens = Math.max(1, ...locationDivisions.map(item => item.citizens || 0));
                        const opacity = 0.12 + ((division.citizens || 0) / maxCitizens) * 0.38;
                        return (
                          <div key={division._id} style={{ background:`rgba(254,112,51,${opacity})`, border:'1px solid rgba(254,112,51,0.35)', borderRadius:8, padding:'16px 14px', display:'flex', flexDirection:'column', alignItems:'center', textAlign:'center' }}>
                            <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:800,fontSize:24,color:'var(--on-surface)' }}>{division.citizens}</div>
                            <div style={{ fontSize:11,color:'var(--on-surface-variant)',fontWeight:600,marginTop:2 }}>{division.divisionName}</div>
                            <div style={{ fontSize:10,color:'var(--outline)',marginTop:3 }}>{division.activeOfficer ? division.officerName || 'Active GN' : 'No active GN'}</div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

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
                    {citizens.length === 0 && <tr><td colSpan={4} style={{ ...tableCell, textAlign:'center' }}>No citizens found.</td></tr>}
                  </tbody>
                </table>
              </div>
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
                <div style={{ background:'var(--surface-container)', border:'1px solid var(--outline-variant)', borderRadius:10, padding:'18px 20px', marginBottom:18 }}>
                  <div style={{ fontSize:11, color:'var(--on-surface-variant)', marginBottom:14, lineHeight:1.5 }}>
                    Officer accounts are provisioned by admins only — there is no public self-registration for GN Officers.
                  </div>
                  {officerError && <div className="alert alert-error" style={{ marginBottom:14, fontSize:13 }}>{officerError}</div>}
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:12, marginBottom:12 }}>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <label className="input-label">GN Division *</label>
                      <GNDivisionSearch
                        selectedLabel={officerDivision?.divisionName || ''}
                        onSelect={(id, label, division) => {
                          setOfficerForm(current => ({ ...current, gnDivisionId: id }));
                          setOfficerDivision(division || null);
                          setOfficerError('');
                        }}
                      />
                      {officerDivision?.assignedOfficerId && (
                        <div className="alert alert-warning" style={{ marginTop: 8, fontSize: 12 }}>
                          Currently assigned to {officerDivision.assignedOfficerId.name}{officerDivision.assignedOfficerId.userId?.isActive === false ? ' (inactive)' : ''}. Use Replace or Remove from Division below first.
                        </div>
                      )}
                    </div>
                    <input className="input" placeholder="Full Name" value={officerForm.name} onChange={e => setOfficerForm(f => ({ ...f, name: e.target.value }))} />
                    <input className="input" placeholder="Email" type="email" value={officerForm.email} onChange={e => setOfficerForm(f => ({ ...f, email: e.target.value }))} />
                    <input className="input" placeholder="Temporary Password (min 8 chars)" type="password" value={officerForm.password} onChange={e => setOfficerForm(f => ({ ...f, password: e.target.value }))} />
                  </div>
                  <button className="btn btn-secondary btn-sm" disabled={creatingOfficer || !officerDivision?.divisionCode || Boolean(officerDivision?.assignedOfficerId)} onClick={handleCreateOfficer}>
                    {creatingOfficer ? 'Creating…' : 'Create Officer Account'}
                  </button>
                  <div style={{ fontSize: 12, color: 'var(--outline)', marginTop: 10 }}>The selected division will be assigned to this new account after creation.</div>
                </div>
              )}

              {officerActionError && <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{officerActionError}</div>}
              {officerActionMessage && <div className="alert alert-success" role="status" style={{ marginBottom: 14 }}>{officerActionMessage}</div>}

              <table style={{ width:'100%', borderCollapse:'collapse' }}>
                <thead><tr>{['Name','Email','Assigned GN Division','Division Code','Status','Actions'].map(h => <th key={h} style={tableHead}>{h}</th>)}</tr></thead>
                <tbody>
                  {officers.map(o => {
                    const activeOfficer = isActiveGnOfficer(o);
                    const validAccount = hasValidGnAccount(o);
                    const assignedDivision = o.gnDivisionId || o.legacyDivisionId;
                    return (
                      <tr key={o._id}>
                        <td style={tableCell}>{o.name}</td>
                        <td style={tableCell}>{o.userId?.email || '—'}</td>
                        <td style={tableCell}>{o.gnDivisionId?.divisionName || (o.legacyDivisionId ? `Legacy link: ${o.legacyDivisionId.divisionName}` : 'Not assigned')}</td>
                        <td style={{ ...tableCell, fontFamily: 'monospace' }}>{o.gnDivisionId?.divisionCode || o.legacyDivisionId?.divisionCode || '—'}</td>
                        <td style={tableCell}>
                          <button
                            disabled={!validAccount}
                            onClick={() => toggleOfficerStatus(o._id, !activeOfficer)}
                            style={{ ...actionBtn, background: activeOfficer ? 'rgba(34,197,94,0.12)' : 'rgba(186,26,26,0.15)', color: activeOfficer ? '#22c55e' : '#fca5a5', cursor: validAccount ? 'pointer' : 'not-allowed' }}
                          >
                            {activeOfficer ? 'Active' : validAccount ? 'Inactive' : 'Invalid account'}
                          </button>
                        </td>
                        <td style={tableCell}>
                          <button
                            type="button"
                            disabled={deletingOfficerId === o._id}
                            onClick={() => handleDeleteOfficer(o)}
                            title="Remove this officer; history is preserved"
                            style={{ ...actionBtn, background: 'rgba(186,26,26,0.15)', color: '#fca5a5', cursor: 'pointer' }}
                          >
                            {deletingOfficerId === o._id ? 'Removing…' : 'Remove Officer'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {officers.length === 0 && <tr><td colSpan={6} style={{ ...tableCell, textAlign:'center' }}>No GN officer accounts found.</td></tr>}
                </tbody>
              </table>

              <div style={{ marginTop: 28, paddingTop: 22, borderTop: '1px solid var(--outline-variant)' }}>
                <h3 style={{ ...darkTitle, marginBottom: 8 }}>GN Division Assignments</h3>
                <p style={{ color: 'var(--outline)', fontSize: 12, marginBottom: 14 }}>Each actual GN division can have one current officer. Reassignment updates current citizen and resident visibility; existing appointments and document records retain their original officer.</p>
                {assignmentError && <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{assignmentError}</div>}
                <input
                  className="input"
                  aria-label="Search GN divisions by name or code"
                  placeholder="Search division name or code"
                  value={assignmentSearch}
                  onChange={event => { setAssignmentSearch(event.target.value); setAssignmentPage(1); }}
                  style={{ maxWidth: 420, marginBottom: 14 }}
                />
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width:'100%', borderCollapse:'collapse' }}>
                    <thead><tr>{['GN Division','Code','Current Officer','Assign / Replace',''].map((h, i) => <th key={`${h}-${i}`} style={tableHead}>{h}</th>)}</tr></thead>
                    <tbody>
                      {divisionAssignments.map(division => {
                        const assignedOfficer = division.assignedOfficerId;
                        const assignedActive = isActiveGnOfficer(assignedOfficer);
                        const legacyCandidates = division.legacyCandidates || [];
                        return (
                          <tr key={division._id}>
                            <td style={tableCell}>{division.divisionName}</td>
                            <td style={{ ...tableCell, fontFamily: 'monospace' }}>{division.divisionCode}</td>
                            <td style={tableCell}>
                              {assignedActive ? `${assignedOfficer.name} (${assignedOfficer.gnCode})` : (
                                <span style={{ color: '#fca5a5' }}>
                                  {legacyCandidates.length
                                    ? `Legacy link awaiting confirmation: ${legacyCandidates.map(candidate => `${candidate.name} (${candidate.gnCode})`).join(', ')}`
                                    : `No GN officer assigned${assignedOfficer ? ` · Previous: ${assignedOfficer.name} (inactive)` : ''}`}
                                </span>
                              )}
                            </td>
                            <td style={{ ...tableCell, minWidth: 250 }}>
                              <select
                                className="select"
                                aria-label={`Assign officer to ${division.divisionName}`}
                                value={assignmentSelections[division._id] || ''}
                                onChange={event => setAssignmentSelections(current => ({ ...current, [division._id]: event.target.value }))}
                              >
                                <option value="">Select GN officer</option>
                                {officers.filter(isActiveGnOfficer).map(officer => (
                                  <option key={officer._id} value={officer._id}>{officer.name} ({officer.gnCode})</option>
                                ))}
                              </select>
                            </td>
                            <td style={tableCell}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                disabled={!assignmentSelections[division._id] || savingAssignmentId === division._id}
                                onClick={() => saveDivisionAssignment(division._id)}
                              >
                                {savingAssignmentId === division._id ? 'Saving…' : assignedActive || legacyCandidates.length ? 'Replace / Confirm' : 'Assign'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {assignmentLoading && <tr><td colSpan={5} style={{ ...tableCell, textAlign:'center' }}>Loading GN divisions…</td></tr>}
                      {!assignmentLoading && !divisionAssignments.length && <tr><td colSpan={5} style={{ ...tableCell, textAlign:'center' }}>No matching GN divisions found.</td></tr>}
                    </tbody>
                  </table>
                </div>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:14, color:'var(--outline)', fontSize:12 }}>
                  <span>{assignmentPagination.total || 0} GN division(s)</span>
                  <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                    <button className="btn btn-ghost btn-sm" type="button" disabled={assignmentPage <= 1 || assignmentLoading} onClick={() => setAssignmentPage(page => Math.max(1, page - 1))}>Previous</button>
                    <span>Page {assignmentPagination.page || assignmentPage} of {Math.max(1, assignmentPagination.pages || 1)}</span>
                    <button className="btn btn-ghost btn-sm" type="button" disabled={assignmentPage >= (assignmentPagination.pages || 1) || assignmentLoading} onClick={() => setAssignmentPage(page => page + 1)}>Next</button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'activity' && (
            <div style={darkCard}>
              <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',padding:'0 0 16px',borderBottom:'1px solid var(--outline-variant)',marginBottom:0 }}>
                <h3 style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:800,fontSize:20,color:'var(--on-surface)' }}>Recent Activity</h3>
              </div>
              <table style={{ width:'100%',borderCollapse:'collapse' }}>
                <thead>
                  <tr>
                    {['Officer','Division','Action','Time'].map(h=>(
                      <th key={h} style={{ padding:'12px 16px',textAlign:'left',fontSize:11,fontWeight:700,letterSpacing:'0.1em',color:'var(--outline)',borderBottom:'1px solid var(--outline-variant)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {recentAppointments.map((row,i)=>(
                    <tr key={i}>
                      <td style={{ padding:'14px 16px',borderBottom:'1px solid var(--outline-variant)' }}>
                        <div style={{ display:'flex',alignItems:'center',gap:10 }}>
                          <div style={{ width:32,height:32,borderRadius:'50%',background:'linear-gradient(135deg,#fe7033,#0d2348)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:11,fontWeight:800,color:'#fff' }}>{(row.gnId?.name || 'GN').split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase()}</div>
                          <span style={{ fontSize:14,fontWeight:600,color:'var(--on-surface)' }}>{row.gnId?.name || 'Unassigned officer'}</span>
                        </div>
                      </td>
                      <td style={{ padding:'14px 16px',fontSize:13,color:'var(--on-surface-variant)',borderBottom:'1px solid var(--outline-variant)' }}>{row.gnId?.divisionName || '—'}</td>
                      <td style={{ padding:'14px 16px',fontSize:13,color:'var(--on-surface-variant)',borderBottom:'1px solid var(--outline-variant)' }}>{humanizeDocType(row.documentType)}</td>
                      <td style={{ padding:'14px 16px',fontSize:12,color:'var(--outline)',borderBottom:'1px solid var(--outline-variant)' }}>{row.createdAt ? new Date(row.createdAt).toLocaleString() : '—'}</td>
                    </tr>
                  ))}
                  {recentAppointments.length === 0 && <tr><td colSpan={4} style={{ ...tableCell, textAlign:'center' }}>No recent activity found.</td></tr>}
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
                        <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:900,fontSize:36,color:'var(--on-surface)',lineHeight:1,marginBottom:4 }}>{stat.value}</div>
                        <div style={{ fontSize:12,color:'var(--outline)',fontWeight:600 }}>{stat.label}</div>
                      </div>
                    ))}
                  </div>

                  {/* Rate cards */}
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:16 }}>
                    <div style={darkCard}>
                      <div style={{ fontSize:12,color:'var(--outline)',fontWeight:600,marginBottom:6 }}>Document Rejection Rate</div>
                      <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:900,fontSize:32,color:'var(--on-surface)' }}>{analytics.docRejectionRate}%</div>
                      <div style={{ fontSize:12,color:'var(--outline)',marginTop:4 }}>{analytics.docApproved} approved · {analytics.docRejected} rejected</div>
                    </div>
                    <div style={darkCard}>
                      <div style={{ fontSize:12,color:'var(--outline)',fontWeight:600,marginBottom:6 }}>Cancellation Rate</div>
                      <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:900,fontSize:32,color:'var(--on-surface)' }}>{analytics.cancellationRate}%</div>
                      <div style={{ fontSize:12,color:'var(--outline)',marginTop:4 }}>{analytics.requestStats?.cancelled || 0} of {analytics.requestStats?.total || 0} requests</div>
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

          {activeTab === 'reports' && (
            <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
              {reportsLoading ? (
                <div style={darkCard}><div style={{ ...tableCell, textAlign:'center', padding:'32px' }}>Loading reports…</div></div>
              ) : reportsError ? (
                <div style={darkCard}><div className="alert alert-error">{reportsError}</div></div>
              ) : !reportsSummary ? (
                <div style={darkCard}><div style={{ ...tableCell, textAlign:'center', padding:'32px' }}>No reports data available.</div></div>
              ) : (
                <>
                  {/* By status */}
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:16 }}>
                    {(reportsSummary.byStatus || []).map(s => (
                      <div key={s.status} style={darkCard}>
                        <div style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:900,fontSize:36,color: STATUS_COLORS[s.status] || 'var(--on-surface)',lineHeight:1,marginBottom:4 }}>{s.count}</div>
                        <div style={{ fontSize:12,color:'var(--outline)',fontWeight:600,textTransform:'capitalize' }}>{(s.status || '').replace(/_/g, ' ')}</div>
                      </div>
                    ))}
                  </div>

                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
                    {/* By service type */}
                    <div style={darkCard}>
                      <h3 style={{ ...darkTitle, marginBottom:12 }}>Applications by Service Type</h3>
                      <table style={{ width:'100%', borderCollapse:'collapse' }}>
                        <thead><tr>{['Service','Applications'].map(h => <th key={h} style={tableHead}>{h}</th>)}</tr></thead>
                        <tbody>
                          {(reportsSummary.byServiceType || []).length === 0 ? (
                            <tr><td colSpan={2} style={{...tableCell, textAlign:'center', padding:'24px'}}>No applications yet.</td></tr>
                          ) : reportsSummary.byServiceType.map(s => (
                            <tr key={s.documentType}>
                              <td style={tableCell}>{humanizeDocType(s.documentType)}</td>
                              <td style={tableCell}>{s.count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Daily time series, last 30 days */}
                    <div style={darkCard}>
                      <h3 style={{ ...darkTitle, marginBottom:12 }}>Applications Created — Last 30 Days</h3>
                      <div style={{ display:'flex', alignItems:'flex-end', gap:2, height:140 }}>
                        {(reportsSummary.timeSeries || []).map(d => {
                          const max = Math.max(1, ...reportsSummary.timeSeries.map(x => x.count));
                          return (
                            <div key={d.date} title={`${d.date}: ${d.count}`} style={{
                              flex:1, background:'#fe7033', opacity:0.85, borderRadius:'2px 2px 0 0',
                              height: `${Math.max(2, (d.count / max) * 100)}%`,
                            }} />
                          );
                        })}
                      </div>
                      <div style={{ display:'flex', justifyContent:'space-between', marginTop:8, fontSize:11, color:'var(--outline)' }}>
                        <span>{reportsSummary.timeSeries?.[0]?.date}</span>
                        <span>{reportsSummary.timeSeries?.[reportsSummary.timeSeries.length - 1]?.date}</span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'audit' && (
            <div style={darkCard}>
              <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',padding:'0 0 16px',borderBottom:'1px solid var(--outline-variant)',marginBottom:0 }}>
                <h3 style={{ fontFamily:"'Barlow Condensed', sans-serif",fontWeight:800,fontSize:20,color:'var(--on-surface)' }}>System Audit Trail</h3>
                <span style={{ fontSize:11, color:'var(--outline)' }}>Every state-changing action, most recent first</span>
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
                      <td style={{...tableCell, fontSize:12, color:'var(--outline)'}}>{new Date(log.createdAt).toLocaleString()}</td>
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
  background:'var(--surface-container-low)', display:'flex', flexDirection:'column',
  position:'sticky', top:0, height:'100vh', overflowY:'auto',
  borderRight:'1px solid var(--outline-variant)',
};
const darkTopbar = {
  height:64, background:'var(--surface-container-lowest)', borderBottom:'1px solid var(--outline-variant)',
  display:'flex', alignItems:'center', justifyContent:'space-between',
  padding:'0 32px', position:'sticky', top:0, zIndex:100, backdropFilter:'blur(10px)',
};
const darkCard = {
  background:'var(--surface-container-low)', border:'1px solid var(--outline-variant)',
  borderRadius:12, padding:'24px',
};
const darkTitle = { fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, fontSize:20, color:'var(--on-surface)' };
const tableHead = { padding:'12px 16px', textAlign:'left', fontSize:11, fontWeight:700, letterSpacing:'0.1em', color:'var(--outline)', background:'var(--surface-container)', borderBottom:'1px solid var(--outline-variant)' };
const tableCell = { padding:'14px 16px', fontSize:13, color:'var(--on-surface-variant)', borderBottom:'1px solid var(--outline-variant)' };
const actionBtn = { padding:'7px 12px', borderRadius:6, border:'none', fontSize:12, fontWeight:700, cursor:'pointer' };
const themeToggleBtn = {
  position:'relative', width:36, height:36, borderRadius:8, border:'1px solid var(--outline-variant)',
  background:'transparent', cursor:'pointer', display:'flex',
  alignItems:'center', justifyContent:'center',
};
