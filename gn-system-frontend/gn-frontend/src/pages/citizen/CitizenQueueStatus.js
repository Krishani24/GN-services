// ── src/pages/citizen/CitizenQueueStatus.js ───────────────────────────────────
import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { appointmentAPI, queueAPI } from '../../services/api';
import { getSocket } from '../../services/socket';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

export default function CitizenQueueStatus() {
  const [appts, setAppts] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [queueInfo, setQueueInfo] = useState(null); // { inQueue, position, total, estimatedWaitMinutes }
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [message, setMessage] = useState(null);

  const selected = appts.find(a => a._id === selectedId);

  const refreshPosition = useCallback((appointmentId) => {
    if (!appointmentId) return;
    queueAPI.getMyPosition(appointmentId)
      .then(r => setQueueInfo(r.data?.data || null))
      .catch(() => setQueueInfo(null));
  }, []);

  useEffect(() => {
    appointmentAPI.getMyBookings().then(r => {
      const confirmed = (r.data?.data || []).filter(a => a.status === 'confirmed');
      setAppts(confirmed);
      const first = confirmed[0];
      if (first) {
        setSelectedId(first._id);
        refreshPosition(first._id);
      }
    }).catch(() => {}).finally(() => setLoading(false));
  }, [refreshPosition]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const handler = (payload) => {
      if (payload?.appointmentId === selectedId) {
        setQueueInfo(prev => ({ ...prev, inQueue: true, position: payload.position, total: payload.total, message: payload.message }));
      }
    };
    socket.on('queue:position_updated', handler);
    return () => socket.off('queue:position_updated', handler);
  }, [selectedId]);

  const handleSelect = (id) => {
    setSelectedId(id);
    setMessage(null);
    refreshPosition(id);
  };

  const handleJoin = async () => {
    if (!selected) return;
    setJoining(true);
    setMessage(null);
    try {
      const res = await queueAPI.joinQueue({ appointmentId: selected._id });
      const d = res.data?.data;
      setQueueInfo({ inQueue: true, position: d?.position, total: d?.total, estimatedWaitMinutes: d?.estimatedWaitMinutes });
      setMessage({ type: 'success', text: 'You have joined the queue.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Could not join the queue. Redis may be offline.' });
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="page-shell">
      <Sidebar role="citizen" />
      <div className="main-area">
        <Topbar name="Citizen" role="citizen" />
        <div className="page-content">

          <div style={s.pageHeader}>
            <div>
              <div style={s.pageSuper}>LIVE OFFICE QUEUE</div>
              <h1 style={s.pageTitle}>Queue Status</h1>
            </div>
          </div>

          {loading ? (
            <div className="card" style={{ padding: 40, textAlign: 'center', color: '#75777f' }}>Loading…</div>
          ) : appts.length === 0 ? (
            <div className="card" style={{ padding: 40, textAlign: 'center', color: '#75777f' }}>
              You have no confirmed appointments to queue for. <Link to="/citizen/dashboard" style={{ color: '#fe7033' }}>Book one →</Link>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 20 }}>
              {/* Appointment picker */}
              <div className="card" style={{ padding: 8, height: 'fit-content' }}>
                {appts.map(a => (
                  <div
                    key={a._id}
                    onClick={() => handleSelect(a._id)}
                    style={{
                      padding: '12px 14px', borderRadius: 8, cursor: 'pointer', marginBottom: 4,
                      background: selectedId === a._id ? 'rgba(254,112,51,0.1)' : 'transparent',
                      border: selectedId === a._id ? '1px solid rgba(254,112,51,0.3)' : '1px solid transparent',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13, color: '#111c2c', textTransform: 'capitalize' }}>
                      {(a.documentType || '').replace(/_/g, ' ')}
                    </div>
                    <div style={{ fontSize: 11, color: '#75777f', marginTop: 2 }}>
                      {new Date(a.appointmentDate).toLocaleDateString()} · {a.timeSlot}
                    </div>
                  </div>
                ))}
              </div>

              {/* Queue panel */}
              <div className="card" style={{ padding: '32px 28px', textAlign: 'center' }}>
                {message && <div className={`alert alert-${message.type}`} style={{ marginBottom: 20, fontSize: 13, textAlign: 'left' }}>{message.text}</div>}

                {queueInfo?.inQueue ? (
                  <>
                    <div style={s.superLabel}>YOUR POSITION</div>
                    <div style={s.bigNumber}>{queueInfo.position === 1 ? "You're next!" : `#${queueInfo.position}`}</div>
                    <div style={{ color: '#75777f', fontSize: 14, marginBottom: 24 }}>
                      {queueInfo.total != null ? `${queueInfo.total} people in queue` : ''}
                      {queueInfo.estimatedWaitMinutes != null && queueInfo.estimatedWaitMinutes > 0 && (
                        <> · Est. wait ~{queueInfo.estimatedWaitMinutes} min</>
                      )}
                    </div>
                    {queueInfo.message && (
                      <div className="alert alert-info" style={{ display: 'inline-block', fontSize: 13 }}>{queueInfo.message}</div>
                    )}
                    <div style={{ marginTop: 24, fontSize: 12, color: '#75777f' }}>
                      This updates live — no need to refresh.
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 40, marginBottom: 12 }}>🔢</div>
                    <div style={{ fontWeight: 700, fontSize: 16, color: '#0d2348', marginBottom: 6 }}>Not currently in the queue</div>
                    <div style={{ color: '#75777f', fontSize: 13, marginBottom: 24 }}>
                      Join the virtual queue for your selected appointment to track your live position.
                    </div>
                    <button className="btn btn-secondary" disabled={!selected || joining} onClick={handleJoin}>
                      {joining ? <><span className="spinner" /> Joining…</> : 'Join Queue →'}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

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
  bigNumber: { fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 56, color: '#fe7033', lineHeight: 1, marginBottom: 8 },
};
