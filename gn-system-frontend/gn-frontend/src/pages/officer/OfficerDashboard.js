// ── src/pages/officer/OfficerDashboard.js ───────────────────────────────────
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { appointmentAPI, documentAPI, gnAPI } from '../../services/api';
import { getSocket } from '../../services/socket';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

const WORKLOAD_COLORS = { LOW:'#22c55e', MED:'#fe7033', HIGH:'#ba1a1a' };
const DUTY_TYPE_COLORS = { office:'#3b82f6', field:'#a78bfa', leave:'#ba1a1a', meeting:'#fe7033' };
const DUTY_DAYS = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const todayKey = () => new Date().toISOString().split('T')[0];

export default function OfficerDashboard() {
  const navigate = useNavigate();
  const [appointments, setAppts] = useState([]);
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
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
      gnAPI.getDashboard(),
    ]).then(([a, d, g]) => {
      setAppts(a.data?.data || []);
      setDocs(d.data?.data || []);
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

  const pending   = appointments.filter(a => a.status === 'pending');
  const confirmed = appointments.filter(a => a.status === 'confirmed');
  const completed = appointments.filter(a => a.status === 'completed');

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
              <button className="btn btn-outline btn-sm" onClick={() => navigate('/officer/qr-scan')}>📷 Scan QR</button>
              <button className="btn btn-secondary btn-sm" onClick={() => navigate('/officer/broadcast')}>📢 Broadcast</button>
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
            {message && <div style={{ fontSize:12, color:'#75777f' }}>{message}</div>}
          </div>

          {/* Weekly duty schedule */}
          <div className="card" style={{ padding:'20px 24px' }}>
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

        </div>
      </div>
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
};
