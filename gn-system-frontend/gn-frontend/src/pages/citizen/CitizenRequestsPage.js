// ── src/pages/citizen/CitizenRequestsPage.js ─────────────────────────────────
import React, { useEffect, useState } from 'react';
import { requestAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

const REQUEST_TYPES = [
  { value: 'character_certificate', label: 'Character Certificate' },
  { value: 'address_verification',  label: 'Address Verification' },
  { value: 'income_certificate',    label: 'Income Certificate' },
  { value: 'other',                 label: 'Other' },
];

const STATUS_LABEL = {
  submitted: 'Submitted', under_review: 'Under Review',
  approved: 'Approved', rejected: 'Rejected',
};

export default function CitizenRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [loadError, setLoadError] = useState('');

  const [requestType, setRequestType] = useState(REQUEST_TYPES[0].value);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitMessage, setSubmitMessage] = useState('');

  const load = () => {
    setLoading(true);
    setLoadError('');
    requestAPI.getMine()
      .then(r => setRequests(r.data?.data || []))
      .catch(() => setLoadError('Could not load your requests. Please check your connection and try again.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!description.trim()) { setSubmitError('Please describe your request.'); return; }
    setSubmitting(true);
    setSubmitError('');
    setSubmitMessage('');
    try {
      const response = await requestAPI.create({ requestType, description: description.trim() });
      setSubmitMessage(response.data?.message || 'Your request was submitted.');
      setDescription('');
      load();
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Could not submit your request. Please try again.');
    } finally {
      setSubmitting(false);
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
              <div style={s.pageSuper}>CIVIC SENTINEL GATEWAY</div>
              <h1 style={s.pageTitle}>My Requests</h1>
            </div>
            <button className="btn btn-outline btn-sm" onClick={load} disabled={loading}>
              {loading ? 'Refreshing…' : 'Refresh ↻'}
            </button>
          </div>

          {/* New request form */}
          <div className="card" style={{ padding: '24px 28px', marginBottom: 24 }}>
            <h2 style={s.cardTitle}>Submit a New Request</h2>
            {submitError && <div className="alert alert-error" style={{ marginTop: 14, fontSize: 13 }}>{submitError}</div>}
            {submitMessage && <div className="alert alert-info" role="status" style={{ marginTop: 14, fontSize: 13 }}>{submitMessage}</div>}
            <form onSubmit={handleSubmit} style={{ marginTop: 16 }}>
              <div className="input-group">
                <label className="input-label">Request Type</label>
                <select className="select" value={requestType} onChange={(e) => setRequestType(e.target.value)}>
                  {REQUEST_TYPES.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div className="input-group">
                <label className="input-label">Description</label>
                <textarea
                  className="input" rows={3} style={{ resize: 'none' }}
                  placeholder="Briefly describe what you need…"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <button className="btn btn-secondary" type="submit" disabled={submitting}>
                {submitting ? <><span className="spinner" /> Submitting…</> : 'Submit Request'}
              </button>
            </form>
          </div>

          {/* Existing requests */}
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={s.tableHeader}>
              <h2 style={s.cardTitle}>Request History</h2>
            </div>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr><th>Reference</th><th>Type</th><th>Description</th><th>Submitted</th><th>Status</th><th>Officer Routing</th><th>Decision Note</th></tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={7} style={s.emptyCell}>Loading requests…</td></tr>
                  ) : loadError ? (
                    <tr><td colSpan={7} style={{ ...s.emptyCell, color: '#ba1a1a' }}>{loadError}</td></tr>
                  ) : requests.length === 0 ? (
                    <tr><td colSpan={7} style={s.emptyCell}>You haven't submitted any requests yet.</td></tr>
                  ) : requests.map(r => (
                    <tr key={r._id}>
                      <td style={{ fontFamily: 'monospace', color: '#fe7033' }}>{r._id.slice(-8).toUpperCase()}</td>
                      <td style={{ textTransform: 'capitalize' }}>{(r.requestType || '').replace(/_/g, ' ')}</td>
                      <td style={{ maxWidth: 260, color: '#44474e' }}>{r.description}</td>
                      <td style={{ color: '#75777f' }}>{new Date(r.createdAt).toLocaleDateString()}</td>
                      <td><span className={`badge badge-${r.status}`}>{STATUS_LABEL[r.status] || r.status}</span></td>
                      <td><span className={`badge ${r.routingStatus === 'officer_assigned' ? 'badge-approved' : 'badge-info'}`}>{r.routingStatus === 'officer_assigned' ? 'Officer assigned' : 'Waiting for officer'}</span></td>
                      <td style={{ color: '#75777f', fontSize: 13 }}>{r.decisionNote || '—'}</td>
                    </tr>
                  ))}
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
  cardTitle: { fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: 20, color: '#0d2348' },
  tableHeader: { padding: '20px 24px 0' },
  emptyCell: { textAlign: 'center', padding: 40, color: '#75777f' },
};
