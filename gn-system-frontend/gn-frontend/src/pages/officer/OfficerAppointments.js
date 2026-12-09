// ── src/pages/officer/OfficerAppointments.js ─────────────────────────────────
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { appointmentAPI } from '../../services/api';
import { getSocket } from '../../services/socket';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

const STATUS_COLORS = { pending:'#fe7033', confirmed:'#3b82f6', completed:'#22c55e', cancelled:'#ba1a1a' };

export default function OfficerAppointments() {
  const navigate = useNavigate();
  const [appointments, setAppts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setTab] = useState('pending');
  const [actionError, setActionError] = useState('');

  const refresh = () => {
    appointmentAPI.getGNQueue({}).then(response => {
      setAppts(response.data?.data || []);
      setActionError('');
    }).catch(err => setActionError(err.response?.data?.message || 'Could not load appointments.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    refresh();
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
  const filtered = activeTab === 'pending' ? pending : activeTab === 'confirmed' ? confirmed : completed;

  const handleAppointmentAction = async (appointmentId, action) => {
    try {
      await appointmentAPI.updateStatus(appointmentId, { status: action, notes: `${action} via officer dashboard` });
      refresh();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Could not approve appointment.');
    }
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
      refresh();
    } catch (err) {
      setRejectError(err.response?.data?.message || 'Could not reject appointment.');
    } finally {
      setRejecting(false);
    }
  };

  return (
    <div className="page-shell">
      <Sidebar role="gn" />
      <div className="main-area">
        <Topbar name="GN Officer" role="gn" />
        <div className="page-content">

          <div style={s.pageHeader}>
            <div>
              <div style={s.pageSuper}>SERVICE FULFILLMENT</div>
              <h1 style={s.pageTitle}>Appointment Queue</h1>
            </div>
          </div>

          <div className="card" style={{ overflow:'hidden' }}>
            <div style={s.tableHeader}>
              <h2 style={s.tableTitle}>{activeTab === 'pending' ? 'Appointment Requests' : 'Appointments'}</h2>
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

            {actionError && <div className="alert alert-error" style={{ margin: 16 }}>{actionError}</div>}

            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Citizen</th>
                    <th>Service</th>
                    <th>Date</th>
                    <th>Time Slot</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={6} style={{textAlign:'center',padding:'40px',color:'#75777f'}}>Loading appointments…</td></tr>
                  ) : filtered.length === 0 ? (
                    <tr><td colSpan={6} style={{textAlign:'center',padding:'40px',color:'#75777f'}}>No {activeTab} appointments</td></tr>
                  ) : filtered.map(appt => (
                    <tr key={appt._id}>
                      <td>
                        <div style={{ fontWeight:600, color:'#111c2c' }}>{appt.citizenId?.fullName || 'Citizen'}</div>
                        <div style={{ fontSize:12, color:'#75777f' }}>{appt.citizenId?.nic}</div>
                      </td>
                      <td style={{ color:'#44474e', textTransform:'capitalize' }}>{(appt.documentType || '').replace(/_/g, ' ') || '—'}</td>
                      <td style={{ color:'#44474e' }}>{new Date(appt.appointmentDate).toLocaleDateString()}</td>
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
                          {appt.status === 'pending' && <>
                            {appt.documentId && <button className="btn btn-outline btn-sm" onClick={() => navigate(`/officer/applications?documentId=${appt.documentId}`)}>Review NIC</button>}
                            <button className="btn btn-primary btn-sm" onClick={() => handleAppointmentAction(appt._id, 'confirmed')}>Approve</button>
                            <button className="btn btn-sm" style={{background:'rgba(186,26,26,0.1)',color:'#ba1a1a',border:'1px solid rgba(186,26,26,0.2)'}} onClick={() => { setRejectTarget(appt); setRejectReason(''); setRejectError(''); }}>Reject</button>
                          </>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      </div>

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
              placeholder="e.g. The uploaded NIC is unclear"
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
  tableHeader: { display:'flex', justifyContent:'space-between', alignItems:'center', padding:'20px 24px', borderBottom:'1px solid #dee8ff' },
  tableTitle: { fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, fontSize:20, color:'#0d2348' },
  tabs: { display:'flex', gap:4, background:'#f0f3ff', borderRadius:8, padding:4 },
  tab: { padding:'6px 14px', borderRadius:6, border:'none', background:'transparent', cursor:'pointer', fontSize:13, fontWeight:600, color:'#75777f', transition:'all 0.15s' },
  tabActive: { background:'#fff', color:'#0d2348', boxShadow:'0 1px 4px rgba(13,35,72,0.1)' },
  modalOverlay: { position: 'fixed', inset: 0, background: 'rgba(13,35,72,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  modal: { width: 380, padding: '28px 26px' },
};
