// ── src/pages/officer/OfficerDashboard.js ───────────────────────────────────
import React, { useEffect, useState } from 'react';
import { appointmentAPI, documentAPI, broadcastAPI, gnAPI } from '../../services/api';
import { getSocket } from '../../services/socket';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

const STATUS_COLORS = { pending:'#fe7033', confirmed:'#3b82f6', completed:'#22c55e', cancelled:'#ba1a1a' };
const READINESS_COLORS = { Ready:'#22c55e', 'Almost Ready':'#fe7033', Incomplete:'#ba1a1a' };
const WORKLOAD_COLORS = { LOW:'#22c55e', MED:'#fe7033', HIGH:'#ba1a1a' };
const DUTY_TYPE_COLORS = { office:'#3b82f6', field:'#a78bfa', leave:'#ba1a1a', meeting:'#fe7033' };
const DUTY_DAYS = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const todayKey = () => new Date().toISOString().split('T')[0];

export default function OfficerDashboard() {
  const [appointments, setAppts] = useState([]);
  const [docs, setDocs] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setTab] = useState('pending');
  const [status, setStatus] = useState('offline');
  const [message, setMessage] = useState('');
  const [workload, setWorkload] = useState(null);
  const [dutySchedule, setDutySchedule] = useState([]);
  const [newSlot, setNewSlot] = useState({ day: 'monday', start: '09:00', end: '17:00', type: 'office' });
  const [scheduleSaving, setScheduleSaving] = useState(false);

  const refresh = () => {
    // NOTE: the backend requires a `date` query param to build its day-range
    // query — without it, `new Date(undefined)` produces an Invalid Date and
    // the appointment list comes back empty. Default to today.
    appointmentAPI.getGNQueue({ date: todayKey() }).then(a => setAppts(a.data?.data || [])).catch(()=>{});
  };

  useEffect(() => {
    Promise.all([
      appointmentAPI.getGNQueue({ date: todayKey() }),
      documentAPI.getGNDocuments(),
      broadcastAPI.getAll(),
      gnAPI.getDashboard(),
    ]).then(([a, d, b, g]) => {
      setAppts(a.data?.data || []);
      setDocs(d.data?.data || []);
      setBroadcasts(b.data?.data || []);
      setStatus(g.data?.data?.status || 'offline');
      setWorkload(g.data?.data?.workload || null);
      setDutySchedule(g.data?.data?.dutySchedule || []);
    }).catch(()=>{}).finally(()=>setLoading(false));

    // Live updates: refresh the appointment list whenever something changes.
    const socket = getSocket();
    if (socket) {
      const events = ['appointment:new', 'appointment:cancelled', 'qr:scanned', 'queue:position_updated'];
      events.forEach(evt => socket.on(evt, refresh));
      return () => events.forEach(evt => socket.off(evt, refresh));
    }
  }, []);

  const pending = appointments.filter(a => a.status === 'pending');
  const confirmed = appointments.filter(a => a.status === 'confirmed');
  const completed = appointments.filter(a => a.status === 'completed');
  const filtered = activeTab === 'pending' ? pending : activeTab === 'confirmed' ? confirmed : completed;

  const handleStatusChange = async () => {
    try {
      await gnAPI.toggleStatus(status);
      setMessage('Availability updated');
    } catch {
      setMessage('Unable to update status');
    }
  };

  const saveDutySchedule = async (updated) => {
    setScheduleSaving(true);
    try {
      const res = await gnAPI.updateDutySchedule(updated);
      setDutySchedule(res.data?.data || updated);
    } catch {
      setMessage('Unable to update duty schedule');
    } finally {
      setScheduleSaving(false);
    }
  };

  const handleAddDutySlot = () => {
    saveDutySchedule([...dutySchedule, newSlot]);
  };

  const handleRemoveDutySlot = (idx) => {
    saveDutySchedule(dutySchedule.filter((_, i) => i !== idx));
  };

  const handleBroadcast = async () => {
    if (!message) return;
    try {
      await broadcastAPI.send({ title: 'Office Update', message, type: 'general' });
      setMessage('');
    } catch {}
  };

  const handleAppointmentAction = async (appointmentId, action) => {
    try {
      await appointmentAPI.updateStatus(appointmentId, { status: action, notes: `${action} via officer dashboard` });
      const refreshed = await appointmentAPI.getGNQueue({ date: todayKey() });
      setAppts(refreshed.data?.data || []);
    } catch {}
  };

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [rejectError, setRejectError] = useState('');

  const submitReject = async () => {
    if (!rejectReason.trim()) {
      setRejectError('Please provide a reason for the citizen.');
      return;
    }
    setRejecting(true);
    setRejectError('');
    try {
      await appointmentAPI.reject(rejectTarget._id, rejectReason);
      setRejectTarget(null);
      setRejectReason('');
      const refreshed = await appointmentAPI.getGNQueue({ date: todayKey() });
      setAppts(refreshed.data?.data || []);
    } catch (err) {
      setRejectError(err.response?.data?.message || 'Could not reject appointment.');
    } finally {
      setRejecting(false);
    }
  };

  const handleDocumentReview = async (documentId, decision) => {
    try {
      let rejectionReason;
      if (decision === 'rejected') {
        rejectionReason = window.prompt('Reason for rejecting this document (sent to the citizen by email):');
        if (!rejectionReason || !rejectionReason.trim()) return; // cancelled
      }
      await documentAPI.reviewDocument(documentId, { status: decision, rejectionReason });
      const refreshed = await documentAPI.getGNDocuments();
      setDocs(refreshed.data?.data || []);
    } catch {}
  };

  return (
    <div className="page-shell">
      <Sidebar role="gn" />
      <div className="main-area">
        <Topbar name="GN Officer" role="gn" />
        <div className="page-content">

          {/* Header */}
          <div style={s.pageHeader}>
            <div>
              <div style={s.pageSuper}>SERVICE FULFILLMENT</div>
              <h1 style={s.pageTitle}>Officer Dashboard</h1>
            </div>
            <div style={{ display:'flex', gap:12 }}>
              <button className="btn btn-outline btn-sm">📷 Scan QR</button>
              <button className="btn btn-secondary btn-sm">📢 Broadcast</button>
            </div>
          </div>

          {/* Stats row */}
          <div style={s.statsRow}>
            {[
              { label:"Today's Pending",      value: pending.length,   color:'#fe7033', bg:'rgba(254,112,51,0.08)',   border:'rgba(254,112,51,0.2)' },
              { label:'Confirmed Today',       value: confirmed.length, color:'#3b82f6', bg:'rgba(59,130,246,0.08)',  border:'rgba(59,130,246,0.2)' },
              { label:'Completed This Week',   value: completed.length, color:'#22c55e', bg:'rgba(34,197,94,0.08)',   border:'rgba(34,197,94,0.2)' },
              { label:'Pending Documents',     value: docs.filter(d=>d.status==='submitted').length, color:'#a78bfa', bg:'rgba(167,139,250,0.08)', border:'rgba(167,139,250,0.2)' },
            ].map(stat => (
              <div key={stat.label} style={{...s.statCard, background:stat.bg, border:`1px solid ${stat.border}`}}>
                <div style={{...s.statValue, color:stat.color}}>{loading ? '—' : stat.value}</div>
                <div style={s.statLabel}>{stat.label}</div>
              </div>
            ))}
          </div>

          <div className="card" style={{ padding:'20px 24px', marginBottom:24 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 }}>
              <div>
                <div style={{ fontSize:12, fontWeight:700, letterSpacing:'0.15em', color:'#fe7033' }}>OFFICE STATUS</div>
                <div style={{ fontWeight:700, color:'#0d2348', display:'flex', alignItems:'center', gap:10 }}>
                  Current availability: {status}
                  {workload && (
                    <span title={`${workload.appointmentsToday} appointment(s) today + ${workload.docsToVerify} doc(s) to verify`} style={{
                      fontSize:11, fontWeight:700, borderRadius:99, padding:'3px 10px',
                      background: `${WORKLOAD_COLORS[workload.band] || '#75777f'}20`,
                      color: WORKLOAD_COLORS[workload.band] || '#75777f',
                    }}>
                      Workload: {workload.band}
                    </span>
                  )}
                </div>
              </div>
              <div style={{ display:'flex', gap:10 }}>
                <select value={status} onChange={(e) => setStatus(e.target.value)} className="select" style={{ minWidth:140 }}>
                  <option value="available">Available</option>
                  <option value="away">Away</option>
                  <option value="offline">Offline</option>
                </select>
                <button className="btn btn-primary btn-sm" onClick={handleStatusChange}>Update</button>
              </div>
            </div>
            <div style={{ display:'flex', gap:10 }}>
              <input className="input" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Send a quick broadcast to your division" />
              <button className="btn btn-secondary btn-sm" onClick={handleBroadcast}>Send</button>
            </div>
          </div>

          {/* Weekly duty schedule */}
          <div className="card" style={{ padding:'20px 24px', marginBottom:24 }}>
            <div style={{ fontSize:12, fontWeight:700, letterSpacing:'0.15em', color:'#fe7033', marginBottom:12 }}>WEEKLY DUTY SCHEDULE</div>
            {dutySchedule.length === 0 ? (
              <div style={{ fontSize:13, color:'#75777f', marginBottom:12 }}>No duty slots set yet.</div>
            ) : (
              <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginBottom:12 }}>
                {dutySchedule.map((slot, idx) => (
                  <span key={slot._id || idx} style={{
                    display:'inline-flex', alignItems:'center', gap:8,
                    fontSize:12, borderRadius:8, padding:'6px 10px',
                    background: `${DUTY_TYPE_COLORS[slot.type] || '#75777f'}15`,
                    border: `1px solid ${DUTY_TYPE_COLORS[slot.type] || '#75777f'}40`,
                    color:'#0d2348', textTransform:'capitalize',
                  }}>
                    {slot.day} {slot.start}–{slot.end} · <span style={{ color: DUTY_TYPE_COLORS[slot.type] || '#75777f', fontWeight:700 }}>{slot.type}</span>
                    <button onClick={() => handleRemoveDutySlot(idx)} disabled={scheduleSaving} style={{ border:'none', background:'transparent', color:'#ba1a1a', cursor:'pointer', fontWeight:700 }}>×</button>
                  </span>
                ))}
              </div>
            )}
            <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
              <select className="select" value={newSlot.day} onChange={(e) => setNewSlot({ ...newSlot, day: e.target.value })}>
                {DUTY_DAYS.map(d => <option key={d} value={d}>{d.charAt(0).toUpperCase()+d.slice(1)}</option>)}
              </select>
              <input className="input" type="time" style={{ width:110 }} value={newSlot.start} onChange={(e) => setNewSlot({ ...newSlot, start: e.target.value })} />
              <input className="input" type="time" style={{ width:110 }} value={newSlot.end} onChange={(e) => setNewSlot({ ...newSlot, end: e.target.value })} />
              <select className="select" value={newSlot.type} onChange={(e) => setNewSlot({ ...newSlot, type: e.target.value })}>
                <option value="office">Office</option>
                <option value="field">Field</option>
                <option value="leave">Leave</option>
                <option value="meeting">Meeting</option>
              </select>
              <button className="btn btn-primary btn-sm" disabled={scheduleSaving} onClick={handleAddDutySlot}>+ Add Slot</button>
            </div>
          </div>

          {/* Appointment queue */}
          <div className="card" style={{ overflow:'hidden' }}>
            <div style={s.tableHeader}>
              <h2 style={s.tableTitle}>Appointment Queue</h2>
              <div style={s.tabs}>
                {['pending','confirmed','completed'].map(t => (
                  <button key={t} onClick={() => setTab(t)} style={{
                    ...s.tab, ...(activeTab === t ? s.tabActive : {}),
                  }}>
                    {t.charAt(0).toUpperCase()+t.slice(1)}
                    <span style={{
                      marginLeft:6, background: activeTab===t ? '#fe7033':'#dee8ff',
                      color: activeTab===t ? '#fff':'#75777f',
                      borderRadius:99, padding:'1px 7px', fontSize:11, fontWeight:700,
                    }}>
                      {t==='pending' ? pending.length : t==='confirmed' ? confirmed.length : completed.length}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Citizen</th>
                    <th>Service</th>
                    <th>Time Slot</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={5} style={{textAlign:'center',padding:'40px',color:'#75777f'}}>Loading appointments…</td></tr>
                  ) : filtered.length === 0 ? (
                    <tr><td colSpan={5} style={{textAlign:'center',padding:'40px',color:'#75777f'}}>No {activeTab} appointments</td></tr>
                  ) : filtered.map(appt => (
                    <tr key={appt._id}>
                      <td>
                        <div style={{ fontWeight:600, color:'#111c2c' }}>{appt.citizenId?.fullName || 'Citizen'}</div>
                        <div style={{ fontSize:12, color:'#75777f' }}>{appt.citizenId?.nic}</div>
                      </td>
                      <td style={{ color:'#44474e', textTransform:'capitalize' }}>{(appt.documentType || '').replace(/_/g, ' ') || '—'}</td>
                      <td style={{ color:'#44474e', fontFamily:'monospace', fontSize:13 }}>
                        {appt.timeSlot || '—'}
                      </td>
                      <td>
                        <span className="badge" style={{
                          background: `${STATUS_COLORS[appt.status]}20`,
                          color: STATUS_COLORS[appt.status],
                        }}>
                          {appt.status}
                        </span>
                      </td>
                      <td>
                        <div style={{ display:'flex', gap:8 }}>
                          <button className="btn btn-primary btn-sm" onClick={() => handleAppointmentAction(appt._id, 'confirmed')}>Approve</button>
                          <button className="btn btn-sm" style={{background:'rgba(186,26,26,0.1)',color:'#ba1a1a',border:'1px solid rgba(186,26,26,0.2)'}} onClick={() => { setRejectTarget(appt); setRejectReason(''); setRejectError(''); }}>Reject</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Document review section */}
          {docs.filter(d=>d.status==='submitted').length > 0 && (
            <>
              <h2 style={{...s.pageTitle, fontSize:20, marginTop:32, marginBottom:16}}>Pending Document Reviews</h2>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(300px,1fr))', gap:16 }}>
                {docs.filter(d=>d.status==='submitted').slice(0,6).map(doc => {
                  const suspiciousFiles = (doc.uploadedFiles || []).filter(f => f.authenticityFlag === 'suspicious');
                  const suspiciousReasons = suspiciousFiles.flatMap(f => f.authenticityReasons || []);
                  return (
                  <div key={doc._id} className="card" style={{ padding:'20px 24px' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', marginBottom:12 }}>
                      <div>
                        <span style={{ fontWeight:700, fontSize:14, color:'#111c2c', textTransform:'capitalize' }}>{(doc.documentType || 'Document').replace(/_/g, ' ')}</span>
                        <div style={{ fontSize:12, color:'#75777f', marginTop:2 }}>{doc.citizenId?.fullName || 'Citizen'}</div>
                      </div>
                      <span className="badge badge-pending">Pending Review</span>
                    </div>
                    <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:12 }}>
                      <span style={{
                        fontSize:11, fontWeight:700, borderRadius:99, padding:'3px 10px',
                        background: `${READINESS_COLORS[doc.band] || '#75777f'}20`,
                        color: READINESS_COLORS[doc.band] || '#75777f',
                      }}>
                        {doc.band || 'Incomplete'} · {doc.readiness ?? 0}%
                      </span>
                    </div>
                    {suspiciousFiles.length > 0 && (
                      <div
                        title={suspiciousReasons.join('; ')}
                        style={{ fontSize:12, color:'#a83900', background:'rgba(168,57,0,0.08)', border:'1px solid rgba(168,57,0,0.25)', borderRadius:6, padding:'6px 10px', marginBottom:12, cursor:'help' }}
                      >
                        ⚠ Review closely — possible tampering signs
                        {suspiciousReasons.length > 0 && (
                          <div style={{ fontSize:11, color:'#8a5a3a', marginTop:2 }}>{suspiciousReasons.join('; ')}</div>
                        )}
                      </div>
                    )}
                    <div style={{ fontSize:13, color:'#75777f', marginBottom:16 }}>
                      Submitted: {new Date(doc.createdAt).toLocaleDateString()}
                    </div>
                    <div style={{ display:'flex', gap:8 }}>
                      <button className="btn btn-primary btn-sm" style={{flex:1}} onClick={() => handleDocumentReview(doc._id, 'approved')}>✓ Approve</button>
                      <button className="btn btn-sm" style={{flex:1, background:'rgba(186,26,26,0.1)', color:'#ba1a1a', border:'1px solid rgba(186,26,26,0.2)'}} onClick={() => handleDocumentReview(doc._id, 'rejected')}>✗ Reject</button>
                    </div>
                  </div>
                  );
                })}
              </div>
            </>
          )}

          {broadcasts.length > 0 && (
            <>
              <h2 style={{...s.pageTitle, fontSize:20, marginTop:32, marginBottom:16}}>Recent Broadcasts</h2>
              <div className="card" style={{ padding:'20px 24px' }}>
                {broadcasts.slice(0,4).map(b => (
                  <div key={b._id} style={{ padding:'10px 0', borderBottom:'1px solid #f0f3ff' }}>
                    <div style={{ fontWeight:700, color:'#0d2348' }}>{b.title}</div>
                    <div style={{ color:'#75777f', fontSize:13, marginTop:4 }}>{b.message}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Reject reason modal */}
      {rejectTarget && (
        <div style={s.modalOverlay} onClick={() => setRejectTarget(null)}>
          <div className="card" style={s.modal} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 800, fontSize: 18, color: '#0d2348', marginBottom: 4 }}>Reject Appointment</div>
            <div style={{ fontSize: 12, color: '#75777f', marginBottom: 16 }}>
              {rejectTarget.citizenId?.fullName || 'This citizen'} will be notified by email with the reason you give below.
            </div>
            {rejectError && <div className="alert alert-error" style={{ marginBottom: 12, fontSize: 13 }}>{rejectError}</div>}
            <textarea
              className="input"
              style={{ width: '100%', minHeight: 90, marginBottom: 16, resize: 'vertical' }}
              placeholder="e.g. Missing required supporting documents"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-outline btn-full" onClick={() => setRejectTarget(null)}>Cancel</button>
              <button
                className="btn btn-sm btn-full"
                style={{ background: '#ba1a1a', color: '#fff', border: 'none' }}
                disabled={rejecting}
                onClick={submitReject}
              >
                {rejecting ? 'Rejecting…' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const s = {
  pageHeader: { display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:24 },
  pageSuper: { fontSize:11, fontWeight:700, letterSpacing:'0.2em', color:'#fe7033', marginBottom:4 },
  pageTitle: { fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, fontSize:28, color:'#0d2348' },
  statsRow: { display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:16, marginBottom:24 },
  statCard: { borderRadius:10, padding:'20px 24px' },
  statValue: { fontSize:40, fontWeight:900, fontFamily:"'Barlow Condensed', sans-serif", lineHeight:1 },
  statLabel: { fontSize:12, color:'#75777f', fontWeight:600, marginTop:4 },
  tableHeader: { display:'flex', justifyContent:'space-between', alignItems:'center', padding:'20px 24px', borderBottom:'1px solid #dee8ff' },
  tableTitle: { fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, fontSize:20, color:'#0d2348' },
  tabs: { display:'flex', gap:4, background:'#f0f3ff', borderRadius:8, padding:4 },
  tab: { padding:'6px 14px', borderRadius:6, border:'none', background:'transparent', cursor:'pointer', fontSize:13, fontWeight:600, color:'#75777f', transition:'all 0.15s' },
  tabActive: { background:'#fff', color:'#0d2348', boxShadow:'0 1px 4px rgba(13,35,72,0.1)' },
  modalOverlay: { position: 'fixed', inset: 0, background: 'rgba(13,35,72,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  modal: { width: 380, padding: '28px 26px' },
};
