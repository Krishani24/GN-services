// ── src/pages/officer/OfficerQueueControl.js ──────────────────────────────────
import React, { useEffect, useState } from 'react';
import { gnAPI, queueAPI } from '../../services/api';
import { getSocket } from '../../services/socket';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

const todayKey = () => new Date().toISOString().split('T')[0];

export default function OfficerQueueControl() {
  const [gnId, setGnId] = useState(null);
  const [date, setDate] = useState(todayKey());
  const [queue, setQueue] = useState({ total: 0, queue: [] });
  const [loading, setLoading] = useState(true);
  const [calling, setCalling] = useState(false);
  const [message, setMessage] = useState(null);

  const loadQueue = (id, d) => {
    if (!id) return;
    queueAPI.getStatus(id, d)
      .then(r => setQueue(r.data?.data || { total: 0, queue: [] }))
      .catch(() => setQueue({ total: 0, queue: [] }))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    gnAPI.getDashboard().then(r => {
      const id = r.data?.data?._id;
      setGnId(id);
      loadQueue(id, date);
    }).catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (gnId) loadQueue(gnId, date);
  }, [date, gnId]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket || !gnId) return;
    const handler = () => loadQueue(gnId, date);
    socket.on('queue:position_updated', handler);
    return () => socket.off('queue:position_updated', handler);
  }, [gnId, date]);

  const handleCallNext = async () => {
    if (!gnId) return;
    setCalling(true);
    setMessage(null);
    try {
      const res = await queueAPI.callNext(gnId, date);
      const d = res.data;
      setMessage({ type: 'success', text: d?.message || `Called next citizen. ${d?.data?.remainingCount ?? 0} remaining.` });
      loadQueue(gnId, date);
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Could not call next in queue.' });
    } finally {
      setCalling(false);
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
              <div style={s.pageSuper}>OFFICE FLOOR CONTROL</div>
              <h1 style={s.pageTitle}>Queue Management</h1>
            </div>
            <input type="date" className="input" style={{ width: 170 }} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>

          {message && <div className={`alert alert-${message.type}`} style={{ marginBottom: 16, fontSize: 13 }}>{message.text}</div>}

          <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 20 }}>
            <div className="card" style={{ padding: '28px 20px', textAlign: 'center' }}>
              <div style={s.superLabel}>WAITING NOW</div>
              <div style={s.bigNumber}>{loading ? '—' : queue.total}</div>
              <button className="btn btn-secondary btn-full" style={{ marginTop: 16 }} disabled={calling || !queue.total} onClick={handleCallNext}>
                {calling ? <><span className="spinner" /> Calling…</> : 'Call Next →'}
              </button>
              <div style={{ fontSize: 11, color: '#75777f', marginTop: 10 }}>
                Citizens are notified live as the queue advances.
              </div>
            </div>

            <div className="card" style={{ overflow: 'hidden' }}>
              <div style={s.tableHeader}>
                <h2 style={s.tableTitle}>Current Queue Order</h2>
              </div>
              <div className="table-wrapper">
                <table>
                  <thead><tr><th>#</th><th>Citizen</th><th>Service</th><th>Slot</th><th>Est. Wait</th></tr></thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan={5} style={s.emptyCell}>Loading queue…</td></tr>
                    ) : queue.queue.length === 0 ? (
                      <tr><td colSpan={5} style={s.emptyCell}>No citizens waiting for this date.</td></tr>
                    ) : queue.queue.map((appt, i) => (
                      <tr key={appt._id}>
                        <td style={{ fontWeight: 700, color: i === 0 ? '#fe7033' : '#111c2c' }}>{i + 1}{i === 0 ? ' (Next)' : ''}</td>
                        <td>{appt.citizenId?.fullName || '—'}</td>
                        <td style={{ textTransform: 'capitalize' }}>{(appt.documentType || '').replace(/_/g, ' ')}</td>
                        <td style={{ fontSize: 13, color: '#75777f' }}>{appt.timeSlot}</td>
                        <td style={{ fontSize: 13, color: '#75777f' }}>
                          {i === 0 ? 'Now' : `~${appt.estimatedWaitMinutes} min`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

const s = {
  pageHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 },
  pageSuper: { fontSize: 11, fontWeight: 700, letterSpacing: '0.2em', color: '#fe7033', marginBottom: 4 },
  pageTitle: { fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: 28, color: '#0d2348' },
  superLabel: { fontSize: 11, fontWeight: 700, letterSpacing: '0.18em', color: '#75777f', marginBottom: 8 },
  bigNumber: { fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 56, color: '#fe7033', lineHeight: 1 },
  tableHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px', borderBottom: '1px solid #dee8ff' },
  tableTitle: { fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: 20, color: '#0d2348' },
  emptyCell: { textAlign: 'center', padding: 40, color: '#75777f' },
};
