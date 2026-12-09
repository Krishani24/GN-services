// ── src/pages/citizen/CitizenApplications.js ─────────────────────────────────
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { documentAPI } from '../../services/api';
import { getSocket } from '../../services/socket';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

const STATUS_FILTERS = ['all', 'draft', 'submitted', 'under_review', 'approved', 'rejected'];
const STATUS_LABEL = {
  draft: 'Draft', submitted: 'Submitted', under_review: 'Under Review',
  approved: 'Approved', rejected: 'Rejected',
};

export default function CitizenApplications() {
  const { t } = useTranslation();
  const [docs, setDocs] = useState([]);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [expanded, setExpanded] = useState(null);

  const load = () => {
    documentAPI.getMyDocuments()
      .then(r => setDocs(r.data?.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    const socket = getSocket();
    if (socket) {
      socket.on('document:status_updated', load);
      return () => socket.off('document:status_updated', load);
    }
  }, []);

  const filtered = filter === 'all' ? docs : docs.filter(d => d.status === filter);
  const deleteApplication = async (document) => {
    if (!window.confirm(t('applications.deleteConfirm'))) return;
    setDeletingId(document._id);
    setDeleteError('');
    try {
      await documentAPI.deleteDocument(document._id);
      setDocs(current => current.filter(item => item._id !== document._id));
      if (expanded === document._id) setExpanded(null);
    } catch (error) {
      setDeleteError(error.response?.data?.message || t('applications.deleteFailed'));
    } finally {
      setDeletingId(null);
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
              <div style={s.pageSuper}>SERVICE REQUESTS</div>
              <h1 style={s.pageTitle}>My Applications</h1>
            </div>
            <Link to="/citizen/dashboard" className="btn btn-secondary btn-sm">+ New Application</Link>
          </div>

          {/* Filter tabs */}
          {deleteError && <div className="alert alert-error" role="alert">{deleteError}</div>}
          <div style={s.tabs}>
            {STATUS_FILTERS.map(f => (
              <button key={f} onClick={() => setFilter(f)} style={{ ...s.tab, ...(filter === f ? s.tabActive : {}) }}>
                {f === 'all' ? 'All' : STATUS_LABEL[f]}
                <span style={{
                  marginLeft: 6, background: filter === f ? '#fe7033' : '#dee8ff',
                  color: filter === f ? '#fff' : '#75777f',
                  borderRadius: 99, padding: '1px 7px', fontSize: 11, fontWeight: 700,
                }}>
                  {f === 'all' ? docs.length : docs.filter(d => d.status === f).length}
                </span>
              </button>
            ))}
          </div>

          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Reference</th><th>Service</th><th>Submitted</th><th>Status</th><th>Checklist</th><th></th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={6} style={s.emptyCell}>Loading applications…</td></tr>
                  ) : filtered.length === 0 ? (
                    <tr><td colSpan={6} style={s.emptyCell}>No applications found. <Link to="/citizen/dashboard" style={{ color: '#fe7033' }}>Apply for a service →</Link></td></tr>
                  ) : filtered.map(d => {
                    const done = (d.checklist || []).filter(c => c.submitted).length;
                    const total = (d.checklist || []).length;
                    return (
                      <React.Fragment key={d._id}>
                        <tr style={{ cursor: 'pointer' }} onClick={() => setExpanded(expanded === d._id ? null : d._id)}>
                          <td style={{ fontFamily: 'monospace', color: '#fe7033' }}>{d._id.slice(-8).toUpperCase()}</td>
                          <td style={{ textTransform: 'capitalize' }}>{(d.documentType || '').replace(/_/g, ' ')}</td>
                          <td style={{ color: '#75777f' }}>{new Date(d.createdAt).toLocaleDateString()}</td>
                          <td><span className={`badge badge-${d.status === 'under_review' ? 'info' : d.status === 'submitted' ? 'info' : d.status}`}>{STATUS_LABEL[d.status] || d.status}</span></td>
                          <td style={{ color: '#75777f', fontSize: 13 }}>{done}/{total} items</td>
                          <td style={{ color: '#fe7033', fontWeight: 700, fontSize: 13 }}>
                            {expanded === d._id ? 'Hide ▲' : 'Details ▼'}
                            {d.status !== 'approved' && <button type="button" className="btn btn-outline btn-sm"
                              style={{ marginLeft: 10 }} disabled={deletingId === d._id}
                              onClick={event => { event.stopPropagation(); deleteApplication(d); }}>
                              {deletingId === d._id ? t('applications.deleting') : t('applications.delete')}
                            </button>}
                          </td>
                        </tr>
                        {expanded === d._id && (
                          <tr>
                            <td colSpan={6} style={{ background: '#f7f9ff', padding: '18px 24px' }}>
                              {d.rejectionReason && (
                                <div className="alert alert-error" style={{ marginBottom: 14, fontSize: 13 }}>
                                  Rejected: {d.rejectionReason}
                                </div>
                              )}
                              <div style={{ fontWeight: 700, fontSize: 13, color: '#0d2348', marginBottom: 10 }}>Checklist</div>
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 8, marginBottom: 14 }}>
                                {(d.checklist || []).map((c, i) => (
                                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: c.submitted ? '#15803d' : '#75777f' }}>
                                    <span>{c.submitted ? '✅' : '⬜'}</span>
                                    <span>{c.item}{c.required && !c.submitted && <span style={{ color: '#ba1a1a' }}> *</span>}</span>
                                  </div>
                                ))}
                              </div>
                              <div style={{ display: 'flex', gap: 10 }}>
                                <Link to="/citizen/documents" className="btn btn-primary btn-sm">Upload / Manage Documents →</Link>
                                <Link to="/citizen/appointments" className="btn btn-outline btn-sm">View Appointments →</Link>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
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
