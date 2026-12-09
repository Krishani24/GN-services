// ── src/pages/officer/OfficerApplications.js ─────────────────────────────────
import React, { useEffect, useState } from 'react';
import { documentAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

const READINESS_COLORS = { Ready:'#22c55e', 'Almost Ready':'#fe7033', Incomplete:'#ba1a1a' };

export default function OfficerApplications() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = () => {
    return documentAPI.getGNDocuments().then(d => {
      const next = d.data?.data || [];
      setDocs(next);
      return next;
    }).catch(() => []);
  };

  useEffect(() => {
    refresh().then(next => {
      const documentId = new URLSearchParams(window.location.search).get('documentId');
      if (documentId) {
        const linked = next.find(doc => doc._id === documentId);
        if (linked) openReview(linked);
      }
    }).finally(() => setLoading(false));
  }, []);

  const [reviewTarget, setReviewTarget] = useState(null);
  const [fileRejections, setFileRejections] = useState({});
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [nicAttested, setNicAttested] = useState(false);

  const openReview = (doc) => {
    setReviewTarget(doc);
    setFileRejections({});
    setReviewError('');
    setNicAttested(false);
  };

  const confirmNic = async () => {
    if (!nicAttested) return;
    setReviewSubmitting(true);
    setReviewError('');
    try {
      await documentAPI.verifyApplicantNic(reviewTarget._id);
      const updated = await refresh();
      setReviewTarget(updated.find(d => d._id === reviewTarget._id) || null);
      setNicAttested(false);
    } catch (err) {
      setReviewError(err.response?.data?.message || 'Could not confirm the applicant NIC.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const toggleFileRejection = (fileId) => {
    setFileRejections(prev => {
      const next = { ...prev };
      if (fileId in next) delete next[fileId];
      else next[fileId] = '';
      return next;
    });
  };

  const setFileRejectionReason = (fileId, reason) => {
    setFileRejections(prev => ({ ...prev, [fileId]: reason }));
  };

  const previewFile = async (fileId) => {
    try {
      await documentAPI.previewFile(reviewTarget._id, fileId);
    } catch (err) {
      setReviewError(err.response?.data?.message || 'Could not preview file.');
    }
  };

  const submitReview = async () => {
    const rejectedIds = Object.keys(fileRejections);
    if (rejectedIds.some(id => !fileRejections[id].trim())) {
      setReviewError('Please provide a reason for each file you are rejecting.');
      return;
    }
    setReviewSubmitting(true);
    setReviewError('');
    try {
      const payload = rejectedIds.length > 0
        ? { rejections: rejectedIds.map(fileId => ({ fileId, reason: fileRejections[fileId] })) }
        : { status: 'approved' };
      await documentAPI.reviewDocument(reviewTarget._id, payload);
      setReviewTarget(null);
      refresh();
    } catch (err) {
      setReviewError(err.response?.data?.message || 'Could not submit review.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const pendingDocs = docs.filter(d => d.status === 'submitted' || d.status === 'under_review');

  return (
    <div className="page-shell">
      <Sidebar role="gn" />
      <div className="main-area">
        <Topbar name="GN Officer" role="gn" />
        <div className="page-content">

          <div style={s.pageHeader}>
            <div>
              <div style={s.pageSuper}>SERVICE FULFILLMENT</div>
              <h1 style={s.pageTitle}>Pending Document Reviews</h1>
            </div>
          </div>

          {loading ? (
            <div className="card" style={{ padding: 40, textAlign: 'center', color: '#75777f' }}>Loading applications…</div>
          ) : pendingDocs.length === 0 ? (
            <div className="card" style={{ padding: 40, textAlign: 'center', color: '#75777f' }}>No applications awaiting review.</div>
          ) : (
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(300px,1fr))', gap:16 }}>
              {pendingDocs.map(doc => {
                const suspiciousFiles = (doc.uploadedFiles || []).filter(f => f.authenticityFlag === 'suspicious');
                const suspiciousReasons = suspiciousFiles.flatMap(f => f.authenticityReasons || []);
                return (
                <div key={doc._id} className="card" style={{ padding:'20px 24px' }}>
                  <div style={{ display:'flex', justifyContent:'space-between', marginBottom:12 }}>
                    <div>
                      <span style={{ fontWeight:700, fontSize:14, color:'#111c2c', textTransform:'capitalize' }}>{(doc.documentType || 'Document').replace(/_/g, ' ')}</span>
                      <div style={{ fontSize:12, color:'#75777f', marginTop:2 }}>{doc.citizenId?.fullName || 'Citizen'}</div>
                    </div>
                    <span className="badge badge-pending">Pending Review</span>
                  </div>
                  <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:12 }}>
                    <span style={{
                      fontSize:11, fontWeight:700, borderRadius:99, padding:'3px 10px',
                      background: `${READINESS_COLORS[doc.band] || '#75777f'}20`,
                      color: READINESS_COLORS[doc.band] || '#75777f',
                    }}>
                      {doc.band || 'Incomplete'} · {doc.readiness ?? 0}%
                    </span>
                  </div>
                  {suspiciousFiles.length > 0 && (
                    <div
                      title={suspiciousReasons.join('; ')}
                      style={{ fontSize:12, color:'#a83900', background:'rgba(168,57,0,0.08)', border:'1px solid rgba(168,57,0,0.25)', borderRadius:6, padding:'6px 10px', marginBottom:12, cursor:'help' }}
                    >
                      ⚠ Review closely — possible tampering signs
                      {suspiciousReasons.length > 0 && (
                        <div style={{ fontSize:11, color:'#8a5a3a', marginTop:2 }}>{suspiciousReasons.join('; ')}</div>
                      )}
                    </div>
                  )}
                  <div style={{ fontSize:13, color:'#75777f', marginBottom:16 }}>
                    Submitted: {new Date(doc.createdAt).toLocaleDateString()}
                  </div>
                  <div style={{ fontSize:12, color:'#a16207', marginBottom:8 }}>
                    NIC: {doc.nicVerification?.status === 'verified' ? 'Verified' : doc.nicVerification?.status === 'mismatch' ? 'Mismatch — replace uploaded NIC' : 'Verification pending'}
                  </div>
                  {(doc.missingReviewDocuments || []).length > 0 && <div style={{ fontSize:12, color:'#a16207', marginBottom:12 }}>Supporting documents not uploaded: {doc.missingReviewDocuments.join(', ')}</div>}
                  <div style={{ display:'flex', gap:8 }}>
                    <button className="btn btn-primary btn-sm" style={{flex:1}} onClick={() => openReview(doc)}>Review Files</button>
                  </div>
                </div>
                );
              })}
            </div>
          )}

        </div>
      </div>

      {reviewTarget && (
        <div style={s.modalOverlay} onClick={() => setReviewTarget(null)}>
          <div className="card" style={{...s.modal, width:460}} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 800, fontSize: 18, color: '#0d2348', marginBottom: 4 }}>Review Document Files</div>
            <div style={{ fontSize: 12, color: '#75777f', marginBottom: 16 }}>
              Check any file that needs correction and give a reason. Files left unchecked are approved. If nothing is checked, the whole application is approved.
            </div>
            {reviewError && <div className="alert alert-error" style={{ marginBottom: 12, fontSize: 13 }}>{reviewError}</div>}
            <div className="alert alert-info" style={{ marginBottom: 12, fontSize: 13 }}>
              Applicant NIC: {reviewTarget.citizenId?.nic || 'Not available'} · {reviewTarget.nicVerification?.status === 'verified' ? 'Verified' : reviewTarget.nicVerification?.status === 'mismatch' ? 'Uploaded NIC number does not match' : 'NIC verification pending'}
            </div>
            {(reviewTarget.missingReviewDocuments || []).length > 0 && (
              <div className="alert alert-warning" style={{ marginBottom: 12, fontSize: 13 }}>
                Supporting documents not uploaded: {reviewTarget.missingReviewDocuments.join(', ')}. You can request these if needed; they do not block approval.
              </div>
            )}
            {reviewTarget.nicVerification?.status !== 'verified' && (
              <div style={{ marginBottom: 14, fontSize: 13 }}>
                <label style={{ display:'flex', alignItems:'flex-start', gap:8 }}>
                  <input type="checkbox" checked={nicAttested} onChange={e => setNicAttested(e.target.checked)} />
                  I reviewed the uploaded NIC and confirmed its name and NIC number match this citizen.
                </label>
                <button className="btn btn-outline btn-sm" style={{ marginTop:8 }} disabled={!nicAttested || reviewSubmitting} onClick={confirmNic}>Confirm applicant NIC</button>
              </div>
            )}
            <div style={{ display:'flex', flexDirection:'column', gap:10, maxHeight:320, overflowY:'auto', marginBottom:16 }}>
              {(reviewTarget.uploadedFiles || []).map(f => {
                const rejected = f._id in fileRejections;
                const dv = f.documentVerification;
                const typeMismatch = dv && dv.status === 'checked' && dv.typeMatch === false;
                const nameMismatch = dv && dv.nameMatch && dv.nameMatch.flag === 'mismatch';
                const numberMismatch = dv?.expectedType === 'nic' && dv?.extractedIdNumber && reviewTarget.citizenId?.nic &&
                  dv.extractedIdNumber.replace(/[\s-]/g, '').toUpperCase() !== reviewTarget.citizenId.nic.replace(/[\s-]/g, '').toUpperCase();
                return (
                  <div key={f._id} style={{ border:'1px solid #e7eeff', borderRadius:8, padding:'10px 12px', background:'#fbfcff' }}>
                    <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', fontSize:13, fontWeight:600, color:'#111c2c' }}>
                      <input type="checkbox" checked={rejected} onChange={() => toggleFileRejection(f._id)} />
                      {f.fieldName || f.fileName}
                    </label>
                    <button
                      type="button"
                      onClick={() => previewFile(f._id)}
                      style={{ marginTop: 6, background: 'none', border: 'none', padding: 0, color: '#0d2348', textDecoration: 'underline', cursor: 'pointer', font: 'inherit', fontSize: 12 }}
                    >
                      Preview document
                    </button>
                    {typeMismatch && (
                      <div
                        title={`Expected ${dv.expectedType}, OCR detected ${dv.detectedType || 'something else'}`}
                        style={{ fontSize:12, color:'#a83900', background:'rgba(168,57,0,0.08)', border:'1px solid rgba(168,57,0,0.25)', borderRadius:6, padding:'5px 8px', marginTop:6, cursor:'help' }}
                      >
                        ⚠ This doesn't look like a {dv.expectedType?.replace(/_/g, ' ')} — OCR detected {dv.detectedType ? dv.detectedType.replace(/_/g, ' ') : 'a different document'}.
                      </div>
                    )}
                    {!typeMismatch && nameMismatch && (
                      <div
                        title="The name on the document doesn't closely match the citizen's registered name"
                        style={{ fontSize:12, color:'#a83900', background:'rgba(168,57,0,0.08)', border:'1px solid rgba(168,57,0,0.25)', borderRadius:6, padding:'5px 8px', marginTop:6, cursor:'help' }}
                      >
                        ⚠ Name on document doesn't match citizen's registered name.
                      </div>
                    )}
                    {numberMismatch && (
                      <div style={{ fontSize:12, color:'#a83900', background:'rgba(168,57,0,0.08)', border:'1px solid rgba(168,57,0,0.25)', borderRadius:6, padding:'5px 8px', marginTop:6 }}>
                        OCR could not match the NIC number. Check the original card before confirming identity; OCR may have read it incorrectly.
                      </div>
                    )}
                    {f.aiValidation?.duplicateMatch && (
                      <div style={{ fontSize:12, color:'#a83900', background:'rgba(168,57,0,0.08)', border:'1px solid rgba(168,57,0,0.25)', borderRadius:6, padding:'5px 8px', marginTop:6 }}>
                        This exact image was uploaded under another citizen record. Check the original NIC and account details before confirming identity.
                      </div>
                    )}
                    {rejected && (
                      <textarea
                        className="input"
                        style={{ width:'100%', minHeight:60, marginTop:8, resize:'vertical' }}
                        placeholder="Reason for rejecting this file"
                        value={fileRejections[f._id]}
                        onChange={(e) => setFileRejectionReason(f._id, e.target.value)}
                      />
                    )}
                  </div>
                );
              })}
              {(reviewTarget.uploadedFiles || []).length === 0 && (
                <div style={{ fontSize:13, color:'#75777f' }}>No uploaded files on this application.</div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-outline btn-full" onClick={() => setReviewTarget(null)}>Cancel</button>
              <button
                className="btn btn-primary btn-sm btn-full"
                disabled={reviewSubmitting || (Object.keys(fileRejections).length === 0 && reviewTarget.nicVerification?.status !== 'verified')}
                onClick={submitReview}
              >
                {reviewSubmitting ? 'Submitting…' : Object.keys(fileRejections).length > 0 ? 'Submit Rejections' : 'Approve Application'}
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
  modalOverlay: { position: 'fixed', inset: 0, background: 'rgba(13,35,72,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  modal: { width: 380, padding: '28px 26px' },
};
