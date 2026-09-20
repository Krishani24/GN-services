// ── src/pages/citizen/CitizenDocuments.js ─────────────────────────────────────
import React, { useEffect, useState } from 'react';
import { documentAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

export default function CitizenDocuments() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [uploading, setUploading] = useState(null); // fieldName currently uploading
  const [message, setMessage] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null); // fileId or 'certificate' currently downloading

  const load = (keepSelection) => {
    documentAPI.getMyDocuments().then(r => {
      const data = r.data?.data || [];
      setDocs(data);
      if (!keepSelection) {
        const firstOpen = data.find(d => d.status === 'draft') || data[0];
        setSelectedId(firstOpen?._id || null);
      }
    }).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { load(false); }, []);

  const selected = docs.find(d => d._id === selectedId);

  const handleUpload = async (fieldName, file) => {
    if (!file || !selected) return;
    setUploading(fieldName);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append('documentFile', file);
      formData.append('documentId', selected._id);
      formData.append('fieldName', fieldName);
      const res = await documentAPI.uploadAndValidate(formData);
      const v = res.data?.data?.validationResult;
      setMessage({
        type: v?.isValid === false ? 'warning' : 'success',
        text: v?.summary || (v?.isValid ? 'Document looks good.' : 'Uploaded — please double check clarity.'),
      });
      load(true);
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Upload failed. Please try again.' });
    } finally {
      setUploading(null);
    }
  };

  const handleSubmit = async () => {
    if (!selected) return;
    setMessage(null);
    try {
      await documentAPI.submitDocument(selected._id);
      setMessage({ type: 'success', text: 'Application submitted to your GN officer for review.' });
      load(true);
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Could not submit. Check all required items are uploaded.' });
    }
  };

  const handleDownloadFile = async (fileId, fileName) => {
    if (!selected) return;
    setDownloadingId(fileId);
    setMessage(null);
    try {
      await documentAPI.downloadFile(selected._id, fileId, fileName);
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Could not download file.' });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadCertificate = async () => {
    if (!selected) return;
    setDownloadingId('certificate');
    setMessage(null);
    try {
      const safeName = `${(selected.documentType || 'document')}-${selected._id.slice(-8)}.pdf`;
      await documentAPI.downloadCertificate(selected._id, safeName);
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Could not download certificate.' });
    } finally {
      setDownloadingId(null);
    }
  };

  const requiredMissing = selected ? (selected.checklist || []).some(c => c.required && !c.submitted) : true;

  return (
    <div className="page-shell">
      <Sidebar role="citizen" />
      <div className="main-area">
        <Topbar name="Citizen" role="citizen" />
        <div className="page-content">

          <div style={s.pageHeader}>
            <div>
              <div style={s.pageSuper}>DOCUMENT MANAGEMENT</div>
              <h1 style={s.pageTitle}>Documents</h1>
            </div>
          </div>

          {loading ? (
            <div className="card" style={{ padding: 40, textAlign: 'center', color: '#75777f' }}>Loading…</div>
          ) : docs.length === 0 ? (
            <div className="card" style={{ padding: 40, textAlign: 'center', color: '#75777f' }}>
              No applications yet. Apply for a service from your dashboard to start uploading documents.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 20 }}>
              {/* Application list */}
              <div className="card" style={{ padding: 8, height: 'fit-content' }}>
                {docs.map(d => (
                  <div
                    key={d._id}
                    onClick={() => { setSelectedId(d._id); setMessage(null); }}
                    style={{
                      padding: '12px 14px', borderRadius: 8, cursor: 'pointer', marginBottom: 4,
                      background: selectedId === d._id ? 'rgba(254,112,51,0.1)' : 'transparent',
                      border: selectedId === d._id ? '1px solid rgba(254,112,51,0.3)' : '1px solid transparent',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13, color: '#111c2c', textTransform: 'capitalize' }}>
                      {(d.documentType || '').replace(/_/g, ' ')}
                    </div>
                    <div style={{ fontSize: 11, color: '#75777f', marginTop: 2 }}>
                      {(d.checklist || []).filter(c => c.submitted).length}/{(d.checklist || []).length} uploaded · {d.status}
                    </div>
                  </div>
                ))}
              </div>

              {/* Checklist + upload */}
              <div className="card" style={{ padding: '24px 28px' }}>
                {!selected ? (
                  <div style={{ color: '#75777f' }}>Select an application to manage its documents.</div>
                ) : (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
                      <div>
                        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: 22, color: '#0d2348', textTransform: 'capitalize' }}>
                          {(selected.documentType || '').replace(/_/g, ' ')}
                        </div>
                        <div style={{ fontSize: 12, color: '#75777f', marginTop: 2 }}>Reference: {selected._id.slice(-8).toUpperCase()}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className={`badge badge-${selected.status === 'approved' ? 'approved' : selected.status === 'rejected' ? 'rejected' : 'info'}`}>{selected.status}</span>
                        {selected.status === 'approved' && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={handleDownloadCertificate}
                            disabled={downloadingId === 'certificate'}
                          >
                            {downloadingId === 'certificate' ? <><span className="spinner spinner-dark" /> Preparing…</> : '⬇ Download Certificate'}
                          </button>
                        )}
                      </div>
                    </div>

                    {message && (
                      <div className={`alert alert-${message.type}`} style={{ marginBottom: 16, fontSize: 13 }}>{message.text}</div>
                    )}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {(selected.checklist || []).map((c, i) => {
                        const uploadedFile = (selected.uploadedFiles || []).slice().reverse().find(f => f.fieldName === c.item);
                        return (
                          <div key={i} style={s.checklistRow}>
                            <div style={{ flex: 1 }}>
                              <div style={{ fontSize: 13, fontWeight: 600, color: '#111c2c' }}>
                                {c.item}{c.required && <span style={{ color: '#ba1a1a' }}> *</span>}
                              </div>
                              {uploadedFile && (
                                <div style={{ fontSize: 11, color: '#75777f', marginTop: 2 }}>
                                  📎{' '}
                                  <button
                                    onClick={() => handleDownloadFile(uploadedFile._id, uploadedFile.fileName)}
                                    disabled={downloadingId === uploadedFile._id}
                                    style={{ background: 'none', border: 'none', padding: 0, color: '#0d2348', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}
                                  >
                                    {downloadingId === uploadedFile._id ? 'Downloading…' : uploadedFile.fileName}
                                  </button>
                                  {uploadedFile.aiValidation?.confidence != null && (
                                    <span style={{ marginLeft: 8, color: uploadedFile.aiValidation.isValid === false ? '#a83900' : '#15803d' }}>
                                      · AI check: {uploadedFile.aiValidation.isValid === false ? 'needs review' : 'looks valid'} ({Math.round((uploadedFile.aiValidation.confidence || 0) * 100)}%)
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                            <div>
                              {c.submitted ? (
                                <span className="badge badge-approved">Uploaded</span>
                              ) : selected.status !== 'draft' ? (
                                <span style={{ fontSize: 12, color: '#75777f' }}>—</span>
                              ) : (
                                <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', margin: 0 }}>
                                  {uploading === c.item ? <><span className="spinner spinner-dark" /> Uploading…</> : 'Upload'}
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,application/pdf"
                                    style={{ display: 'none' }}
                                    disabled={uploading === c.item}
                                    onChange={(e) => handleUpload(c.item, e.target.files[0])}
                                  />
                                </label>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {selected.status === 'draft' && (
                      <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end' }}>
                        <button className="btn btn-secondary" disabled={requiredMissing} onClick={handleSubmit}>
                          {requiredMissing ? 'Upload all required items to submit' : 'Submit Application →'}
                        </button>
                      </div>
                    )}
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
  checklistRow: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    padding: '12px 14px', borderRadius: 8, border: '1px solid #e7eeff', background: '#fbfcff',
  },
};
