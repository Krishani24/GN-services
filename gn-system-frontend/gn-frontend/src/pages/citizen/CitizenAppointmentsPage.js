// ── src/pages/citizen/CitizenAppointmentsPage.js ──────────────────────────────
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { appointmentAPI } from '../../services/api';
import { getSocket } from '../../services/socket';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

const STATUS_COLORS = {
  pending: '#fe7033', confirmed: '#3b82f6', in_progress: '#a78bfa',
  completed: '#22c55e', cancelled: '#ba1a1a',
};

// Appointments can be rescheduled to any of the next N working days (Mon–Sat).
const upcomingWorkingDays = (count = 7) => {
  const days = [];
  const d = new Date();
  while (days.length < count) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) days.push(new Date(d));
  }
  return days;
};

export default function CitizenAppointmentsPage() {
  const [appts, setAppts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [qrModal, setQrModal] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const [message, setMessage] = useState(null);

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [dayOptions] = useState(() => upcomingWorkingDays(7));
  const [newDate, setNewDate] = useState(null);
  const [newSlot, setNewSlot] = useState('');
  const [availableSlots, setAvailableSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduleError, setRescheduleError] = useState('');

  const load = () => {
    appointmentAPI.getMyBookings()
      .then(r => setAppts(r.data?.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    const socket = getSocket();
    if (socket) {
      const events = ['appointment:status_updated', 'appointment:signed', 'appointment:rescheduled', 'queue:position_updated'];
      events.forEach(evt => socket.on(evt, load));
      return () => events.forEach(evt => socket.off(evt, load));
    }
  }, []);

  const handleCancel = async (id) => {
    setCancelling(id);
    setMessage(null);
    try {
      await appointmentAPI.cancel(id);
      setMessage({ type: 'success', text: 'Appointment cancelled.' });
      load();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Could not cancel appointment.' });
    } finally {
      setCancelling(null);
    }
  };

  const openReschedule = (appt) => {
    setRescheduleTarget(appt);
    setRescheduleError('');
    setNewDate(dayOptions[0]);
    setNewSlot('');
  };

  useEffect(() => {
    if (!rescheduleTarget || !newDate) return;
    setNewSlot('');
    setSlotsLoading(true);
    appointmentAPI.getSlots({ gnId: rescheduleTarget.gnId?._id || rescheduleTarget.gnId, date: newDate.toISOString() })
      .then(res => setAvailableSlots(res.data?.data?.available || []))
      .catch(() => setAvailableSlots([]))
      .finally(() => setSlotsLoading(false));
  }, [rescheduleTarget, newDate]);

  const submitReschedule = async () => {
    if (!newSlot) {
      setRescheduleError('Please select a new time slot.');
      return;
    }
    setRescheduling(true);
    setRescheduleError('');
    try {
      await appointmentAPI.reschedule(rescheduleTarget._id, {
        appointmentDate: newDate.toISOString(),
        timeSlot: newSlot,
      });
      setMessage({ type: 'success', text: 'Appointment rescheduled. It will need officer approval again.' });
      setRescheduleTarget(null);
      load();
    } catch (err) {
      setRescheduleError(err.response?.data?.message || 'Could not reschedule appointment.');
    } finally {
      setRescheduling(false);
    }
  };

  const upcoming = appts.filter(a => ['pending', 'confirmed', 'in_progress'].includes(a.status));
  const past = appts.filter(a => ['completed', 'cancelled'].includes(a.status));

  return (
    <div className="page-shell">
      <Sidebar role="citizen" />
      <div className="main-area">
        <Topbar name="Citizen" role="citizen" />
        <div className="page-content">

          <div style={s.pageHeader}>
            <div>
              <div style={s.pageSuper}>DIVISIONAL SECRETARIAT VISITS</div>
              <h1 style={s.pageTitle}>Appointments</h1>
            </div>
            <Link to="/citizen/dashboard" className="btn btn-secondary btn-sm">+ Book Appointment</Link>
          </div>

          {message && <div className={`alert alert-${message.type}`} style={{ marginBottom: 16, fontSize: 13 }}>{message.text}</div>}

          <h2 style={s.sectionTitle}>Upcoming</h2>
          <div className="card" style={{ overflow: 'hidden', marginBottom: 28 }}>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr><th>Officer / Division</th><th>Service</th><th>Date</th><th>Time Slot</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={6} style={s.emptyCell}>Loading appointments…</td></tr>
                  ) : upcoming.length === 0 ? (
                    <tr><td colSpan={6} style={s.emptyCell}>No upcoming appointments. <Link to="/citizen/dashboard" style={{ color: '#fe7033' }}>Book one →</Link></td></tr>
                  ) : upcoming.map(a => (
                    <tr key={a._id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{a.gnId?.name || 'GN Officer'}</div>
                        <div style={{ fontSize: 12, color: '#75777f' }}>{a.gnId?.divisionName || '—'}</div>
                      </td>
                      <td style={{ textTransform: 'capitalize' }}>{(a.documentType || '').replace(/_/g, ' ')}</td>
                      <td>{new Date(a.appointmentDate).toLocaleDateString()}</td>
                      <td style={{ fontFamily: 'monospace', fontSize: 13 }}>{a.timeSlot}</td>
                      <td><span className="badge" style={{ background: `${STATUS_COLORS[a.status]}20`, color: STATUS_COLORS[a.status] }}>{a.status}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: 8 }}>
                          {a.qrCode && a.status === 'confirmed' && <button className="btn btn-outline btn-sm" onClick={() => setQrModal(a)}>QR Code</button>}
                          {a.status === 'confirmed' && (
                            <Link to="/citizen/queue" className="btn btn-outline btn-sm">Queue</Link>
                          )}
                          {['pending', 'confirmed'].includes(a.status) && (
                            <button className="btn btn-outline btn-sm" onClick={() => openReschedule(a)}>Reschedule</button>
                          )}
                          {a.status === 'confirmed' && (
                            <button
                              className="btn btn-sm"
                              style={{ background: 'rgba(186,26,26,0.1)', color: '#ba1a1a', border: '1px solid rgba(186,26,26,0.2)' }}
                              disabled={cancelling === a._id}
                              onClick={() => handleCancel(a._id)}
                            >
                              {cancelling === a._id ? 'Cancelling…' : 'Cancel'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {past.length > 0 && (
            <>
              <h2 style={s.sectionTitle}>Past</h2>
              <div className="card" style={{ overflow: 'hidden' }}>
                <div className="table-wrapper">
                  <table>
                    <thead><tr><th>Officer / Division</th><th>Service</th><th>Date</th><th>Status</th></tr></thead>
                    <tbody>
                      {past.map(a => (
                        <tr key={a._id}>
                          <td>{a.gnId?.name || 'GN Officer'}</td>
                          <td style={{ textTransform: 'capitalize' }}>{(a.documentType || '').replace(/_/g, ' ')}</td>
                          <td style={{ color: '#75777f' }}>{new Date(a.appointmentDate).toLocaleDateString()}</td>
                          <td><span className="badge" style={{ background: `${STATUS_COLORS[a.status]}20`, color: STATUS_COLORS[a.status] }}>{a.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

        </div>
      </div>

      {/* QR Modal */}
      {qrModal && (
        <div style={s.modalOverlay} onClick={() => setQrModal(null)}>
          <div className="card" style={s.modal} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 800, fontSize: 18, color: '#0d2348', marginBottom: 4 }}>Appointment QR Code</div>
            <div style={{ fontSize: 12, color: '#75777f', marginBottom: 16 }}>Show this at the GN office to check in.</div>
            <img src={qrModal.qrCode} alt="Appointment QR" style={{ width: '100%', borderRadius: 8, border: '1px solid #dee8ff' }} />
            {qrModal.qrToken && <div style={{ marginTop: 12, overflowWrap: 'anywhere', fontSize: 12 }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>Code for manual check-in</div>
              <code>{qrModal.qrToken}</code>
              <button className="btn btn-outline btn-sm" style={{ marginLeft: 8 }} onClick={() => navigator.clipboard?.writeText(qrModal.qrToken)}>Copy</button>
            </div>}
            <button className="btn btn-outline btn-full" style={{ marginTop: 16 }} onClick={() => setQrModal(null)}>Close</button>
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div style={s.modalOverlay} onClick={() => setRescheduleTarget(null)}>
          <div className="card" style={{ ...s.modal, width: 420 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 800, fontSize: 18, color: '#0d2348', marginBottom: 4 }}>Reschedule Appointment</div>
            <div style={{ fontSize: 12, color: '#75777f', marginBottom: 16 }}>
              Currently {new Date(rescheduleTarget.appointmentDate).toLocaleDateString()} · {rescheduleTarget.timeSlot}.
              Moving it will need the officer's approval again.
            </div>

            {rescheduleError && <div className="alert alert-error" style={{ marginBottom: 12, fontSize: 13 }}>{rescheduleError}</div>}

            <div style={{ fontSize: 12, fontWeight: 700, color: '#75777f', marginBottom: 8 }}>NEW DATE</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              {dayOptions.map(d => (
                <button
                  key={d.toISOString()}
                  onClick={() => setNewDate(d)}
                  className="btn btn-sm"
                  style={{
                    border: `2px solid ${newDate && d.toDateString() === newDate.toDateString() ? '#fe7033' : '#dee8ff'}`,
                    background: newDate && d.toDateString() === newDate.toDateString() ? 'rgba(254,112,51,0.06)' : '#fff',
                    color: '#0d2348',
                  }}
                >
                  {d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                </button>
              ))}
            </div>

            <div style={{ fontSize: 12, fontWeight: 700, color: '#75777f', marginBottom: 8 }}>NEW TIME SLOT</div>
            {slotsLoading ? (
              <div style={{ padding: '12px 0', color: '#75777f', fontSize: 13 }}><span className="spinner" /> Loading slots…</div>
            ) : availableSlots.length === 0 ? (
              <div style={{ padding: '12px 0', color: '#75777f', fontSize: 13 }}>No available slots on this date. Try another date.</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 8, marginBottom: 16 }}>
                {availableSlots.map(slot => (
                  <div
                    key={slot}
                    onClick={() => setNewSlot(slot)}
                    style={{
                      border: `2px solid ${newSlot === slot ? '#fe7033' : '#dee8ff'}`,
                      background: newSlot === slot ? 'rgba(254,112,51,0.06)' : '#fff',
                      borderRadius: 8, padding: '8px 10px', cursor: 'pointer', textAlign: 'center',
                      fontSize: 13, fontWeight: 600, color: '#0d2348',
                    }}
                  >
                    {slot}
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-outline btn-full" onClick={() => setRescheduleTarget(null)}>Cancel</button>
              <button className="btn btn-primary btn-full" disabled={rescheduling || !newSlot} onClick={submitReschedule}>
                {rescheduling ? 'Saving…' : 'Confirm New Time'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const s = {
  pageHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 },
  pageSuper: { fontSize: 11, fontWeight: 700, letterSpacing: '0.2em', color: '#fe7033', marginBottom: 4 },
  pageTitle: { fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: 28, color: '#0d2348' },
  sectionTitle: { fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: 20, color: '#0d2348', marginBottom: 12 },
  emptyCell: { textAlign: 'center', padding: 40, color: '#75777f' },
  modalOverlay: { position: 'fixed', inset: 0, background: 'rgba(13,35,72,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  modal: { width: 340, padding: '28px 26px' },
};
