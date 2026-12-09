// ── src/pages/citizen/CitizenDocuments.js ─────────────────────────────────────
import React, { useEffect, useState } from 'react';
import { documentAPI, serviceCatalogAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

const isTwoPhotoRequirement = (label) => /^two passport-size photographs$/i.test(String(label || '').trim());

export default function CitizenDocuments() {
  const [docs, setDocs] = useState([]);
  const [serviceByType, setServiceByType] = useState({});
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [uploading, setUploading] = useState(null); // fieldName currently uploading
  const [message, setMessage] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null); // fileId or 'certificate' currently downloading
  const [resubmittingId, setResubmittingId] = useState(null); // fileId currently being resubmitted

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

  useEffect(() => {
    load(false);
    serviceCatalogAPI.list().then(r => setServiceByType(Object.fromEntries((r.data?.data || []).map(service => [service.documentType, service])))).catch(() => {});
  }, []);

  const selected = docs.find(d => d._id === selectedId);

  const handleUpload = async (fieldName, file, slotIndex = null) => {
    if (!file || !selected) return;
    const uploadKey = slotIndex == null ? fieldName : `${fieldName}:${slotIndex}`;
    setUploading(uploadKey);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append('documentFile', file);
      formData.append('documentId', selected._id);
      formData.append('fieldName', fieldName);
      if (slotIndex != null) formData.append('slotIndex', String(slotIndex));
      const res = await documentAPI.uploadAndValidate(formData);
      const v = res.data?.data?.validationResult;
      setMessage({
        type: v?.isValid === true ? 'success' : 'warning',
        text: v?.summary ? `Upload received. ${v.summary}` : 'Upload received and queued for GN review.',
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
      setMessage({ type: 'error', text: err.response?.data?.message || 'Could not submit the application.' });
    }
  };

  const handleResubmit = async (fileId, file) => {
    if (!file || !selected) return;
    setResubmittingId(fileId);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append('documentFile', file);
      await documentAPI.resubmitFile(selected._id, fileId, formData);
      setMessage({ type: 'success', text: 'File re-uploaded for review.' });
      load(true); // refetch from server so documentStatus and rejectionReason reflect the resubmit
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Could not resubmit file.' });
    } finally {
      setResubmittingId(null);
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
                        {selected.status === 'approved' && serviceByType[selected.documentType]?.issuesGnCertificate !== false && (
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

                    <div className="alert alert-info" style={{ marginBottom: 14, fontSize: 13 }}>
                      {selected.nicVerification?.status === 'verified' ? 'NIC verified' : selected.nicVerification?.status === 'mismatch' ? 'Uploaded NIC number does not match this account' : 'NIC verification pending'}.
                      {selected.nicVerification?.status !== 'verified' && ' Your GN officer must confirm your identity before final approval.'}
                    </div>
                    <div style={{ fontSize: 12, color: '#75777f', marginBottom: 12 }}>Your own NIC must be uploaded before submission. Other supporting documents can be provided later for GN officer review.</div>
                    {(selected.missingReviewDocuments || []).length > 0 && (
                      <div className="alert alert-warning" style={{ marginBottom: 14, fontSize: 13 }}>
                        Supporting documents not uploaded (optional unless your GN officer requests them): {selected.missingReviewDocuments.join(', ')}
                      </div>
                    )}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {(selected.checklist || []).map((c, i) => {
                        const twoPhotos = isTwoPhotoRequirement(c.item);
                        const matchingFiles = (selected.uploadedFiles || []).filter(file => file.fieldName === c.item);
                        const slots = twoPhotos ? [0, 1] : [null];
                        return slots.map(slotIndex => {
                          const uploadedFile = twoPhotos
                            ? matchingFiles.find((file, index) => (Number.isInteger(file.slotIndex) ? file.slotIndex : index) === slotIndex)
                            : matchingFiles.slice().reverse()[0];
                          const uploadKey = slotIndex == null ? c.item : `${c.item}:${slotIndex}`;
                          const validation = uploadedFile?.aiValidation;
                          const nicAwaitingReview = /\bnic\b|national\s+(identity|id)|identity\s+card|\bid\s+card\b/i.test(c.item) &&
                            uploadedFile?.documentVerification?.typeMatch === true && validation?.isValid !== true;
                          const validationText = !uploadedFile
                            ? null
                            : nicAwaitingReview
                              ? 'NIC uploaded · officer review pending'
                            : validation?.isValid === true
                              ? 'Validated'
                              : validation?.documentTypeMatch === false
                                ? 'Wrong document type — replace this file'
                                : 'Uploaded · GN review required';
                          return (
                            <div key={`${i}:${slotIndex}`} style={s.checklistRow}>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#111c2c' }}>
                                  {c.item}{c.required && <span style={{ color: '#ba1a1a' }}> *</span>}
                                  {twoPhotos && <span style={{ marginLeft: 8, fontWeight: 500, color: '#75777f' }}>Photo {slotIndex + 1} of 2</span>}
                                </div>
                                {twoPhotos && <div style={{ fontSize: 11, color: c.submitted ? '#15803d' : '#a16207', marginTop: 2 }}>
                                  {c.submitted ? 'Two distinct photos uploaded' : 'Two distinct photos are required'}
                                </div>}
                                {uploadedFile && (
                                  <div style={{ fontSize: 11, color: '#75777f', marginTop: 4 }}>
                                    📎{' '}
                                    <button
                                      onClick={() => handleDownloadFile(uploadedFile._id, uploadedFile.fileName)}
                                      disabled={downloadingId === uploadedFile._id}
                                      style={{ background: 'none', border: 'none', padding: 0, color: '#0d2348', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}
                                    >
                                      {downloadingId === uploadedFile._id ? 'Downloading…' : uploadedFile.fileName}
                                    </button>
                                    <button
                                      onClick={async () => {
                                        try { await documentAPI.previewFile(selected._id, uploadedFile._id); }
                                        catch (err) { setMessage({ type: 'error', text: err.response?.data?.message || 'Could not preview file.' }); }
                                      }}
                                      style={{ marginLeft: 8, background: 'none', border: 'none', padding: 0, color: '#0d2348', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}
                                    >
                                      Preview
                                    </button>
                                    <span style={{ marginLeft: 8, color: validation?.isValid === true ? '#15803d' : '#a16207' }}>
                                      · {validationText}
                                    </span>
                                  </div>
                                )}
                                {validation?.summary && <div style={{ fontSize: 11, color: validation?.documentTypeMatch === false && !nicAwaitingReview ? '#ba1a1a' : '#75777f', marginTop: 4 }}>
                                  {nicAwaitingReview && !/OCR reads the registered number/i.test(validation.summary)
                                    ? 'NIC upload received. OCR reading is uncertain; your GN officer will compare the original card with your profile.'
                                    : validation.summary}
                                </div>}
                                {uploadedFile?.rejectionReason && (
                                  <div style={{ fontSize: 11, color: '#ba1a1a', marginTop: 4 }}>
                                    ✗ Rejected: {uploadedFile.rejectionReason}
                                  </div>
                                )}
                              </div>
                              <div>
                                {uploadedFile?.rejectionReason ? (
                                  <label className="btn btn-sm" style={{ cursor: 'pointer', margin: 0, background:'rgba(186,26,26,0.1)', color:'#ba1a1a', border:'1px solid rgba(186,26,26,0.2)' }}>
                                    {resubmittingId === uploadedFile._id ? <><span className="spinner spinner-dark" /> Re-uploading…</> : 'Re-upload'}
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,application/pdf"
                                      style={{ display: 'none' }}
                                      disabled={resubmittingId === uploadedFile._id}
                                      onChange={(e) => { const selectedFile = e.target.files[0]; e.target.value = ''; if (selectedFile) handleResubmit(uploadedFile._id, selectedFile); }}
                                    />
                                  </label>
                                ) : !twoPhotos && selected.status !== 'approved' && uploadedFile && (validation?.isValid === false || validation?.documentTypeMatch === false) ? (
                                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', margin: 0 }}>
                                    {uploading === uploadKey ? <><span className="spinner spinner-dark" /> Uploading…</> : 'Replace'}
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,application/pdf"
                                      style={{ display: 'none' }}
                                      disabled={uploading === uploadKey}
                                      onChange={(e) => { const selectedFile = e.target.files[0]; e.target.value = ''; if (selectedFile) handleUpload(c.item, selectedFile); }}
                                    />
                                  </label>
                                ) : twoPhotos ? (
                                  selected.status !== 'approved' ? (
                                    <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', margin: 0 }}>
                                      {uploading === uploadKey ? <><span className="spinner spinner-dark" /> Uploading…</> : uploadedFile ? 'Replace' : 'Upload'}
                                      <input
                                        type="file"
                                        accept="image/jpeg,image/png,application/pdf"
                                        style={{ display: 'none' }}
                                        disabled={uploading === uploadKey}
                                        onChange={(e) => { const selectedFile = e.target.files[0]; e.target.value = ''; if (selectedFile) handleUpload(c.item, selectedFile, slotIndex); }}
                                      />
                                    </label>
                                  ) : <span style={{ fontSize: 12, color: '#75777f' }}>—</span>
                                ) : c.submitted ? (
                                  <span className="badge badge-approved">Uploaded</span>
                                ) : selected.status === 'approved' ? (
                                  <span style={{ fontSize: 12, color: '#75777f' }}>—</span>
                                ) : (
                                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', margin: 0 }}>
                                    {uploading === uploadKey ? <><span className="spinner spinner-dark" /> Uploading…</> : uploadedFile ? 'Replace' : 'Upload'}
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,application/pdf"
                                      style={{ display: 'none' }}
                                      disabled={uploading === uploadKey}
                                      onChange={(e) => { const selectedFile = e.target.files[0]; e.target.value = ''; if (selectedFile) handleUpload(c.item, selectedFile); }}
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                          );
                        });
                      })}
                    </div>

                    {selected.status === 'draft' && (
                      <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end' }}>
                        <button className="btn btn-secondary" onClick={handleSubmit}>
                          Submit Application →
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
