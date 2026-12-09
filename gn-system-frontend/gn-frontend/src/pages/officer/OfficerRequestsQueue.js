// ── src/pages/officer/OfficerRequestsQueue.js ────────────────────────────────
import React, { useEffect, useState } from 'react';
import { requestAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

const STATUS_FILTERS = ['all', 'submitted', 'under_review', 'approved', 'rejected'];
const STATUS_LABEL = {
  submitted: 'Submitted', under_review: 'Under Review',
  approved: 'Approved', rejected: 'Rejected',
};

export default function OfficerRequestsQueue() {
  const [requests, setRequests] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [loadError, setLoadError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [notes,    setNotes]    = useState({});   // { [requestId]: draftNote }
  const [actingId, setActingId] = useState(null);
  const [message,  setMessage]  = useState(null);

  const load = (status) => {
    setLoading(true);
    setLoadError('');
    requestAPI.getQueue(status && status !== 'all' ? { status } : undefined)
      .then(r => setRequests(r.data?.data || []))
      .catch(() => setLoadError('Could not load the requests queue. Please check your connection and try again.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(statusFilter); }, [statusFilter]);

  const decide = async (id, status) => {
    setActingId(id);
    setMessage(null);
    try {
      await requestAPI.updateStatus(id, { status, decisionNote: notes[id]?.trim() || undefined });
      setMessage({ type: 'success', text: `Request marked as ${STATUS_LABEL[status].toLowerCase()}.` });
      load(statusFilter);
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Could not update this request.' });
    } finally {
      setActingId(null);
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
              <div style={s.pageSuper}>CIVIC SENTINEL GATEWAY</div>
              <h1 style={s.pageTitle}>Requests Queue</h1>
            </div>
          </div>

          {message && <div className={`alert alert-${message.type}`} style={{ marginBottom: 16, fontSize: 13 }}>{message.text}</div>}

          {/* Filter tabs */}
          <div style={s.tabs}>
            {STATUS_FILTERS.map(f => (
              <button key={f} onClick={() => setStatusFilter(f)} style={{ ...s.tab, ...(statusFilter === f ? s.tabActive : {}) }}>
                {f === 'all' ? 'All' : STATUS_LABEL[f]}
              </button>
            ))}
          </div>

          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr><th>Reference</th><th>Citizen</th><th>Type</th><th>Description</th><th>Submitted</th><th>Status</th><th>Decision Note</th><th></th></tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={8} style={s.emptyCell}>Loading requests…</td></tr>
                  ) : loadError ? (
                    <tr><td colSpan={8} style={{ ...s.emptyCell, color: '#ba1a1a' }}>{loadError}</td></tr>
                  ) : requests.length === 0 ? (
                    <tr><td colSpan={8} style={s.emptyCell}>No requests in this view.</td></tr>
                  ) : requests.map(r => {
                    const resolved = r.status === 'approved' || r.status === 'rejected';
                    return (
                      <tr key={r._id}>
                        <td style={{ fontFamily: 'monospace', color: '#fe7033' }}>{r._id.slice(-8).toUpperCase()}</td>
                        <td>{r.citizenId?.fullName || '—'}</td>
                        <td style={{ textTransform: 'capitalize' }}>{(r.requestType || '').replace(/_/g, ' ')}</td>
                        <td style={{ maxWidth: 220, color: '#44474e' }}>{r.description}</td>
                        <td style={{ color: '#75777f' }}>{new Date(r.createdAt).toLocaleDateString()}</td>
                        <td><span className={`badge badge-${r.status}`}>{STATUS_LABEL[r.status] || r.status}</span></td>
                        <td>
                          {resolved ? (
                            <span style={{ color: '#75777f', fontSize: 13 }}>{r.decisionNote || '—'}</span>
                          ) : (
                            <input
                              className="input" style={{ minWidth: 160, padding: '6px 10px', fontSize: 13 }}
                              placeholder="Optional note…"
                              value={notes[r._id] || ''}
                              onChange={(e) => setNotes(n => ({ ...n, [r._id]: e.target.value }))}
                            />
                          )}
                        </td>
                        <td>
                          {!resolved && (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {r.status === 'submitted' && (
                                <button
                                  className="btn btn-outline btn-sm"
                                  disabled={actingId === r._id}
                                  onClick={() => decide(r._id, 'under_review')}
                                >
                                  {actingId === r._id ? '…' : 'Start Review'}
                                </button>
                              )}
                              <button
                                className="btn btn-secondary btn-sm"
                                disabled={actingId === r._id}
                                onClick={() => decide(r._id, 'approved')}
                              >
                                {actingId === r._id ? '…' : 'Approve'}
                              </button>
                              <button
                                className="btn btn-outline btn-sm"
                                disabled={actingId === r._id}
                                onClick={() => decide(r._id, 'rejected')}
                              >
                                {actingId === r._id ? '…' : 'Reject'}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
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
  tabs: { display: 'flex', gap: 4, background: '#f0f3ff', borderRadius: 8, padding: 4, marginBottom: 20, flexWrap: 'wrap' },
  tab: { padding: '6px 14px', borderRadius: 6, border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#75777f' },
  tabActive: { background: '#fff', color: '#0d2348', boxShadow: '0 1px 4px rgba(13,35,72,0.1)' },
  emptyCell: { textAlign: 'center', padding: 40, color: '#75777f' },
};
