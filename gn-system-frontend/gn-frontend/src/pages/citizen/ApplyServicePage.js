// ── src/pages/citizen/ApplyServicePage.js ───────────────────────────────────
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { documentAPI, appointmentAPI, citizenAPI, serviceCatalogAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

const CATEGORY_ICONS = { certificate: '📜', recommendation: '📝', verification: '✅', registration: '📋', permit: '📄' };

// Appointments can be booked on any of the next N working days (Mon–Sat).
// Returns dates starting tomorrow, skipping Sundays.
const upcomingWorkingDays = (count = 7) => {
  const days = [];
  const d = new Date();
  while (days.length < count) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) days.push(new Date(d));
  }
  return days;
};

const isTwoPhotoRequirement = (label) => /^two passport-size photographs$/i.test(String(label || '').trim());
const getUploadKey = (label, slotIndex) => slotIndex == null ? label : `${label}::${slotIndex}`;
const isIdentityRequirement = (label) => /\bnic\b|national\s+(identity|id)|identity\s+card|\bid\s+card\b/i.test(String(label || ''));
const isApplicantNicRequirement = (label) => isIdentityRequirement(label) &&
  !/parent|guardian|deceased|bride|groom|witness|reporting family member|both parties|application|form|receipt/i.test(String(label || ''));

const getSavedValidationResult = (file, fieldName) => {
  const saved = file.aiValidation || {};
  const verification = file.documentVerification || {};
  if (isApplicantNicRequirement(fieldName) && saved.isValid !== true && verification.typeMatch === true) {
    return {
      isValid: null,
      documentTypeMatch: true,
      duplicateMatch: saved.duplicateMatch === true,
      summary: 'NIC uploaded. Automatic reading is uncertain. You can continue; your GN officer will compare the original card with your profile.',
    };
  }
  if (isApplicantNicRequirement(fieldName) && (
    saved.isValid === false || saved.documentTypeMatch === false || verification.typeMatch === false
  )) {
    return {
      isValid: null,
      documentTypeMatch: null,
      duplicateMatch: saved.duplicateMatch === true,
      summary: 'Automatic NIC recognition was inconclusive. Your upload is saved for GN officer review.',
    };
  }
  const documentTypeMatch = saved.documentTypeMatch === true || saved.documentTypeMatch === false
    ? saved.documentTypeMatch
    : verification.status === 'checked' && (verification.typeMatch === true || verification.typeMatch === false)
      ? verification.typeMatch
      : null;
  const duplicateCheckResolved = saved.duplicateCheckStatus === 'checked' || saved.duplicateCheckStatus === 'not_applicable';
  const typeCheckResolved = isIdentityRequirement(fieldName)
    ? verification.status === 'checked' && verification.typeMatch === true
    : documentTypeMatch === true;
  const isValid = saved.isValid === false || documentTypeMatch === false
    ? false
    : saved.isValid === true && typeCheckResolved && duplicateCheckResolved && saved.duplicateMatch !== true
      ? true
      : null;
  return { isValid, documentTypeMatch, duplicateMatch: saved.duplicateMatch === true, summary: saved.summary || null };
};

export default function ApplyServicePage() {
  const { t, i18n } = useTranslation();
  const { type }   = useParams();
  const navigate   = useNavigate();
  const [catalogService, setCatalogService] = useState(null);
  const [catalogError, setCatalogError] = useState('');
  const language = i18n.language.split('-')[0];
  const service = catalogService ? {
    label: catalogService.translations?.[language]?.name || catalogService.translations?.en?.name,
    gnRole: catalogService.translations?.[language]?.gnRole || catalogService.translations?.en?.gnRole,
    icon: CATEGORY_ICONS[catalogService.category] || '📄',
  } : null;
  const documentType = catalogService?.documentType || '';

  useEffect(() => {
    setCatalogService(null);
    setCatalogError('');
    serviceCatalogAPI.get(type)
      .then(response => setCatalogService(response.data?.data || null))
      .catch(() => setCatalogError('This service is unavailable. Please return to the dashboard.'));
  }, [type]);

  const [step,       setStep]    = useState(0);
  const [checklist,  setCheck]   = useState([]); // [{ label, required }]
  const [documentId, setDocumentId] = useState(null);
  const [documentSubmitted, setDocumentSubmitted] = useState(false);
  const [nicStatus, setNicStatus] = useState('pending');
  const [files,      setFiles]   = useState({});
  const [purpose,    setPurpose] = useState('');
  const [dayOptions] = useState(() => upcomingWorkingDays(7));
  const [appointmentDate, setAppointmentDate] = useState(() => upcomingWorkingDays(1)[0]);
  const [slot,       setSlot]    = useState('');
  const [slots,      setSlots]   = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [gnId,       setGnId]    = useState('');
  const [gnLoadFailed, setGnLoadFailed] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [uploadResults, setUploadResults] = useState({}); // Upload success is separate from validator outcome.
  const [submitting, setSubmit]  = useState(false);
  const [error,      setError]   = useState('');
  const [readiness,  setReadiness] = useState(0);      // Feature 1: server-computed readiness %
  const [readinessBand, setReadinessBand] = useState('Incomplete');
  const [recommended, setRecommended] = useState(null); // Feature 4: top recommended slot + reason

  const READINESS_COLORS = { Ready:'#22c55e', 'Almost Ready':'#fe7033', Incomplete:'#ba1a1a' };

  const STEPS = [t('apply.steps.info'), t('apply.steps.upload'), t('apply.steps.appointment'), t('apply.steps.confirm')];

  useEffect(() => {
    if (!documentType) return;
    documentAPI.getChecklist(documentType).then(r => {
      const items = r.data?.data || [];
      setCheck(items);
      documentAPI.getMyDocuments().then(documentsResponse => {
        const draft = (documentsResponse.data?.data || []).find(item => item.documentType === documentType && item.status === 'draft');
        if (!draft) return;
        setDocumentId(draft._id);
        setNicStatus(draft.nicVerification?.status || 'pending');
        setReadiness(draft.readiness || 0);
        setReadinessBand(draft.band || 'Incomplete');
        const restoredFiles = {};
        const restoredResults = {};
        items.forEach(item => {
          const matchingFiles = (draft.uploadedFiles || []).filter(file => file.fieldName === item.label);
          if (isTwoPhotoRequirement(item.label)) {
            matchingFiles.forEach((file, index) => {
              const slotIndex = Number.isInteger(file.slotIndex) ? file.slotIndex : index;
              if (slotIndex < 0 || slotIndex > 1) return;
              const key = getUploadKey(item.label, slotIndex);
              restoredFiles[key] = { name: file.fileName };
              restoredResults[key] = { status: 'uploaded', validationResult: getSavedValidationResult(file, item.label) };
            });
          } else if (matchingFiles.length) {
            const file = matchingFiles[matchingFiles.length - 1];
            restoredFiles[item.label] = { name: file.fileName };
            restoredResults[item.label] = { status: 'uploaded', validationResult: getSavedValidationResult(file, item.label) };
          }
        });
        if (Object.keys(restoredResults).length) setStep(1);
        setFiles(restoredFiles);
        setUploadResults(restoredResults);
      }).catch(() => {});
    }).catch(() => setError('Unable to load the official document checklist. Please refresh.'));
    citizenAPI.getProfile().then(r => {
      const assignedGnId = r.data?.data?.gnId?._id || r.data?.data?.gnId;
      if (assignedGnId) {
        setGnId(assignedGnId);
        setGnLoadFailed(false);
      } else {
        setGnId('');
        setGnLoadFailed(true);
      }
      setProfileLoaded(true);
    }).catch(() => {
      setGnId('');
      setGnLoadFailed(true);
      setProfileLoaded(true);
    });
  }, [documentType]); // eslint-disable-line

  // Re-fetch slots whenever the officer or the selected date changes.
  useEffect(() => {
    if (!gnId) return;
    setSlot('');
    setSlotsLoading(true);
    appointmentAPI.getSlots({ gnId, date: appointmentDate.toISOString() })
      .then(res => setSlots(res.data?.data?.available || []))
      .catch(() => setSlots([]))
      .finally(() => setSlotsLoading(false));

    // Feature 4: smart slot recommendation, best-effort — if it fails the
    // citizen can still pick a slot manually from the grid above.
    setRecommended(null);
    appointmentAPI.recommendSlot({ gnId, date: appointmentDate.toISOString(), documentId: documentId || undefined, documentType })
      .then(res => setRecommended(res.data?.data?.recommended?.[0] || null))
      .catch(() => setRecommended(null));
  }, [gnId, appointmentDate]); // eslint-disable-line

  const isChecklistItemUploaded = (doc) => isTwoPhotoRequirement(doc.label)
    ? [0, 1].every(slotIndex => uploadResults[getUploadKey(doc.label, slotIndex)]?.status === 'uploaded')
    : uploadResults[doc.label]?.status === 'uploaded';
  const applicantNic = checklist.find(doc => isApplicantNicRequirement(doc.label));
  const applicantNicUpload = applicantNic && uploadResults[applicantNic.label];
  const applicantNicReady = applicantNicUpload?.status === 'uploaded';

  // Starred items are needed for officer review, but citizens may provide
  // them after submitting the application and booking an appointment.
  const missingRequiredDocs = checklist.filter(d => d.required && !isChecklistItemUploaded(d) &&
    !(nicStatus === 'verified' && isIdentityRequirement(d.label)));

  // Lazily creates the draft Document record the first time the citizen
  // reaches the upload step, so uploads have a real documentId to attach to.
  const ensureDraftDocument = async () => {
    if (!documentType) return null;
    if (documentId) return documentId;
    if (!profileLoaded) {
      setError(t('apply.errors.profileLoading'));
      return null;
    }
    if (gnLoadFailed || !gnId) {
      setError(t('apply.errors.noGnLinked'));
      return null;
    }
    try {
      const res = await documentAPI.createDocument({ documentType, gnId });
      const id = res.data?.data?._id;
      setDocumentId(id);
      setNicStatus(res.data?.data?.nicVerification?.status || 'pending');
      return id;
    } catch (err) {
      setError(err.response?.data?.message || t('apply.errors.startFailed'));
      return null;
    }
  };

  const handleFile = async (key, file, slotIndex = null) => {
    const docId = await ensureDraftDocument();
    if (!docId) return;
    const uploadKey = getUploadKey(key, slotIndex);
    setUploadResults(results => ({ ...results, [uploadKey]: { status: 'validating' } }));
    try {
      const fd = new FormData();
      fd.append('documentFile', file);
      fd.append('documentId', docId);
      fd.append('fieldName', key);
      if (slotIndex != null) fd.append('slotIndex', String(slotIndex));
      const res = await documentAPI.uploadAndValidate(fd);
      setFiles(current => ({ ...current, [uploadKey]: file }));
      setUploadResults(results => ({
        ...results,
        [uploadKey]: { status: 'uploaded', validationResult: res.data?.data?.validationResult || null },
      }));
      if (typeof res.data?.data?.readiness === 'number') {
        setReadiness(res.data.data.readiness);
        setReadinessBand(res.data.data.band || 'Incomplete');
      }
    } catch (err) {
      const message = err.response?.data?.message
        || (err.response?.status === 413 ? 'File is too large. Maximum size is 5 MB.' : null)
        || 'Upload failed. Please check the file format and try again.';
      setUploadResults(results => ({ ...results, [uploadKey]: { status: 'error', errorMessage: message } }));
      setError(message);
    }
  };

  const handleSubmit = async () => {
    if (!applicantNicReady) {
      setError(t('nicUpload.required'));
      setStep(1);
      return;
    }
    if (gnLoadFailed || !gnId) {
      setError(t('apply.errors.noGnLinked'));
      return;
    }
    if (!slot) {
      setError(t('apply.errors.selectSlotFirst'));
      setStep(2);
      return;
    }
    if (!documentId) {
      setError(t('apply.errors.startFailed'));
      setStep(1);
      return;
    }
    setSubmit(true); setError('');
    try {
      if (!documentSubmitted) {
        await documentAPI.submitDocument(documentId);
        setDocumentSubmitted(true);
      }
      await appointmentAPI.book({
        gnId,
        documentType,
        appointmentDate: appointmentDate.toISOString(),
        timeSlot: slot,
      });
      navigate('/citizen/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || t('apply.errors.submitFailed'));
    } finally { setSubmit(false); }
  };

  if (catalogError) return <div className="page-content" role="alert">{catalogError}</div>;
  if (!service) return <div className="page-content" role="status">Loading service…</div>;

  return (
    <div className="page-shell">
      <Sidebar role="citizen" />
      <div className="main-area">
        <Topbar name="Citizen" role="citizen" />
        <div className="page-content">

          {/* Breadcrumb */}
          <div style={s.breadcrumb}>
            <span style={{ color:'#fe7033', cursor:'pointer' }} onClick={()=>navigate('/citizen/dashboard')}>{t('apply.breadcrumbDashboard')}</span>
            <span style={{ color:'#c5c6cf' }}> › </span>
            <span style={{ color:'#0d2348', fontWeight:600 }}>{service.label}</span>
          </div>

          <div style={s.layout}>
            {/* Left: info panel */}
            <div style={s.infoPanel}>
              <div className="card" style={{ padding:'24px', marginBottom:16 }}>
                <div style={{ fontSize:36, marginBottom:12 }}>{service.icon}</div>
                <h3 style={s.infoTitle}>{service.label}</h3>
                <p style={{ fontSize:13, lineHeight:1.5 }}>{service.gnRole}</p>
                <div style={s.infoRow}><span style={s.infoKey}>{t('apply.info.status')}</span><span className="badge badge-active">{t('apply.info.available')}</span></div>
              </div>

              <div className="card" style={{ padding:'24px' }}>
                <div style={{ fontSize:12, fontWeight:700, letterSpacing:'0.12em', color:'#fe7033', marginBottom:14 }}>{t('apply.requiredDocuments')}</div>
                {checklist.length === 0 && <div style={{ fontSize:13, color:'#75777f' }}>{t('apply.noDocumentsListed')}</div>}
                {checklist.map((doc, i) => (
                  <div key={i} style={s.checkItem}>
                    <span style={{ color: isChecklistItemUploaded(doc) ? '#22c55e' : '#c5c6cf' }}>
                      {isChecklistItemUploaded(doc) ? '✓' : '○'}
                    </span>
                    <span style={{ fontSize:13, color:'#44474e', fontWeight:500 }}>
                      {doc.label}{isApplicantNicRequirement(doc.label) && <span style={{ color:'#fe7033' }}> *</span>}
                    </span>
                  </div>
                ))}
                <div style={{ marginTop:12, fontSize:12, color:'#75777f', lineHeight:1.5 }}>{t('nicUpload.checklistNote')}</div>
              </div>
            </div>

            {/* Right: form steps */}
            <div style={{ flex:1 }}>
              {/* Stepper */}
              <div className="stepper" style={{ marginBottom:32 }}>
                {STEPS.map((label, i) => (
                  <div key={label} className="stepper-step">
                    <div className={`stepper-dot ${i < step ? 'done' : i === step ? 'active' : ''}`}>
                      {i < step ? '✓' : i + 1}
                    </div>
                    <div className={`stepper-label ${i < step ? 'done' : i === step ? 'active' : ''}`}>{label}</div>
                  </div>
                ))}
              </div>

              <div className="card" style={{ padding:'36px 40px' }}>
                {error && <div className="alert alert-error" style={{ marginBottom:20, fontSize:13 }}>{error}</div>}

                {/* Step 0: Service info */}
                {step === 0 && (
                  <div>
                    <h2 style={s.stepTitle}>{t('apply.step0.title')}</h2>
                    <p style={s.stepDesc}>
                      <Trans
                        i18nKey="apply.step0.desc"
                        values={{ label: service.label }}
                        components={[<strong key="0" />]}
                      />
                    </p>
                    <div className="input-group" style={{ marginTop:24 }}>
                      <label className="input-label">{t('apply.step0.purposeLabel')} <span style={{color:'#fe7033'}}>*</span></label>
                      <select className="select" value={purpose} onChange={e=>setPurpose(e.target.value)}>
                        <option value="">{t('apply.step0.purposeOptions.placeholder')}</option>
                        <option value="bank_account">{t('apply.step0.purposeOptions.bank_account')}</option>
                        <option value="visa_application">{t('apply.step0.purposeOptions.visa_application')}</option>
                        <option value="employment">{t('apply.step0.purposeOptions.employment')}</option>
                        <option value="school_admission">{t('apply.step0.purposeOptions.school_admission')}</option>
                        <option value="government_service">{t('apply.step0.purposeOptions.government_service')}</option>
                        <option value="other">{t('apply.step0.purposeOptions.other')}</option>
                      </select>
                    </div>
                    <div className="alert alert-info" style={{ fontSize:13 }}>
                      {t('apply.step0.readyAlert')}
                    </div>
                  </div>
                )}

                {/* Step 1: Upload documents */}
                {step === 1 && (
                  <div>
                    <h2 style={s.stepTitle}>{t('apply.step1.title')}</h2>
                    <p style={s.stepDesc}>{t('apply.step1.desc')}</p>
                    <div className="alert alert-info" style={{ marginTop:12, fontSize:13 }}>{t('nicUpload.instruction')}</div>
                    <div className="alert alert-info" style={{ marginTop:12, fontSize:13 }}>NIC verification {nicStatus === 'verified' ? 'complete' : 'pending'}. Your GN officer must confirm your identity before final approval.</div>
                    {documentId && (
                      <div style={{ display:'flex', alignItems:'center', gap:10, marginTop:14 }}>
                        <span style={{
                          fontSize:12, fontWeight:700, borderRadius:99, padding:'4px 12px',
                          background: `${READINESS_COLORS[readinessBand]}20`,
                          color: READINESS_COLORS[readinessBand],
                        }}>
                          {t('apply.step1.readinessBadge', { band: t(`apply.step1.readinessBand.${readinessBand}`), pct: readiness })}
                        </span>
                      </div>
                    )}
                    <div style={{ display:'flex', flexDirection:'column', gap:16, marginTop:24 }}>
                      {checklist.flatMap(doc => {
                        const photoSlots = isTwoPhotoRequirement(doc.label) ? [0, 1] : [null];
                        return photoSlots.map(slotIndex => {
                          const uploadKey = getUploadKey(doc.label, slotIndex);
                          const upload = uploadResults[uploadKey];
                          const validation = upload?.validationResult;
                          const statusText = upload?.status === 'validating'
                            ? t('apply.step1.statusValidating')
                            : upload?.status === 'error'
                              ? t('apply.step1.statusFailed')
                              : validation?.isValid === true
                                ? t('apply.step1.statusValidated')
                                : validation?.documentTypeMatch === false && !isApplicantNicRequirement(doc.label)
                                  ? t('apply.step1.statusWrongType')
                                  : upload?.status === 'uploaded'
                                    ? t('apply.step1.statusManualReview')
                                    : null;
                          const statusColor = upload?.status === 'error' || (validation?.documentTypeMatch === false && !isApplicantNicRequirement(doc.label))
                            ? '#ba1a1a'
                            : validation?.isValid === true
                              ? '#22c55e'
                              : '#a16207';
                          return (
                            <div key={uploadKey} style={s.uploadZone}>
                              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
                                <span style={{ fontWeight:600, fontSize:14, color:'#111c2c' }}>
                                  {doc.label}{slotIndex != null ? ` — ${t('apply.step1.photoSlot', { number: slotIndex + 1 })}` : ''}{doc.required && <span style={{ color:'#fe7033' }}> *</span>}
                                </span>
                                {statusText && <span style={{ fontSize:12, color:statusColor, fontWeight:600 }}>{statusText}</span>}
                              </div>
                              <label style={{ display:'block', border:`2px dashed ${validation?.isValid===true?'#22c55e':upload?.status==='error'||(validation?.documentTypeMatch===false&&!isApplicantNicRequirement(doc.label))?'#ba1a1a':'#dee8ff'}`, borderRadius:8, padding:'20px', textAlign:'center', cursor:'pointer', transition:'all 0.15s' }}>
                                <input type="file" style={{ display:'none' }} accept=".jpg,.jpeg,.png,.pdf" disabled={upload?.status === 'validating'} onChange={e=>{ const selected = e.target.files[0]; e.target.value = ''; if(selected) handleFile(doc.label, selected, slotIndex); }} />
                                {files[uploadKey]
                                  ? <span style={{ color:'#0d2348', fontWeight:600, fontSize:13 }}>📎 {files[uploadKey].name}</span>
                                  : <span style={{ color:'#75777f', fontSize:13 }}>{t('apply.step1.uploadHint')}<br/><span style={{fontSize:11}}>{t('apply.step1.uploadFormats')}</span></span>
                                }
                              </label>
                              {upload?.errorMessage && <div role="alert" style={{ marginTop:8, fontSize:12, color:'#ba1a1a' }}>{upload.errorMessage}</div>}
                              {validation?.summary && <div role="status" style={{ marginTop:8, fontSize:12, color:statusColor }}>{validation.summary}</div>}
                            </div>
                          );
                        });
                      })}
                    </div>
                    {missingRequiredDocs.length > 0 && (
                      <div className="alert alert-warning" style={{ marginTop:16, fontSize:13 }}>
                        Pending for GN officer review: {missingRequiredDocs.map(d => d.label).join(', ')}. You can provide these later.
                      </div>
                    )}
                  </div>
                )}

                {/* Step 2: Book appointment */}
                {step === 2 && (
                  <div>
                    <h2 style={s.stepTitle}>{t('apply.step2.title')}</h2>
                    <p style={s.stepDesc}>{t('apply.step2.desc')}</p>

                    {gnLoadFailed && profileLoaded && (
                      <div className="alert alert-error" style={{ marginTop:16, fontSize:13 }}>
                        {t('apply.step2.noGnOfficer')}
                      </div>
                    )}

                    {!gnLoadFailed && (
                      <>
                        <div style={{ fontSize:12, fontWeight:700, letterSpacing:'0.1em', color:'#75777f', marginTop:24, marginBottom:10 }}>{t('apply.step2.selectDate')}</div>
                        <div style={{ display:'flex', gap:10, overflowX:'auto', paddingBottom:4 }}>
                          {dayOptions.map(d => {
                            const isSelected = d.toDateString() === appointmentDate.toDateString();
                            return (
                              <div key={d.toISOString()} onClick={()=>setAppointmentDate(d)} style={{
                                flexShrink:0, minWidth:74, border:`2px solid ${isSelected?'#fe7033':'#dee8ff'}`,
                                background: isSelected ? 'rgba(254,112,51,0.06)':'#fff',
                                borderRadius:8, padding:'10px 8px', textAlign:'center', cursor:'pointer', transition:'all 0.15s',
                              }}>
                                <div style={{ fontSize:11, color:'#75777f', fontWeight:600 }}>{d.toLocaleDateString('en-LK',{weekday:'short'})}</div>
                                <div style={{ fontSize:15, color:'#0d2348', fontWeight:800 }}>{d.getDate()}</div>
                                <div style={{ fontSize:10, color:'#75777f' }}>{d.toLocaleDateString('en-LK',{month:'short'})}</div>
                              </div>
                            );
                          })}
                        </div>

                        {recommended && recommended.slot !== slot && (
                          <div style={{ marginTop:20, background:'rgba(34,197,94,0.08)', border:'1px solid rgba(34,197,94,0.3)', borderRadius:8, padding:'14px 16px', display:'flex', justifyContent:'space-between', alignItems:'center', gap:16 }}>
                            <div>
                              <div style={{ fontSize:12, fontWeight:700, color:'#22c55e', marginBottom:2 }}>{t('apply.step2.recommended', { slot: recommended.slot })}</div>
                              <div style={{ fontSize:12, color:'#44474e' }}>{recommended.reason}</div>
                            </div>
                            <button className="btn btn-outline" style={{ flexShrink:0, borderColor:'#22c55e', color:'#22c55e' }} onClick={()=>setSlot(recommended.slot)}>{t('apply.step2.useThisSlot')}</button>
                          </div>
                        )}

                        <div style={{ fontSize:12, fontWeight:700, letterSpacing:'0.1em', color:'#75777f', marginTop:28, marginBottom:10 }}>{t('apply.step2.selectTimeSlot')}</div>
                        {slotsLoading ? (
                          <div style={{ padding:'20px 0', color:'#75777f', fontSize:13 }}><span className="spinner"/> {t('apply.step2.loadingSlots')}</div>
                        ) : (
                          <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12 }}>
                            {slots.map(timeSlot => (
                              <div key={timeSlot} onClick={()=>setSlot(timeSlot)} style={{
                                border:`2px solid ${slot===timeSlot?'#fe7033':'#dee8ff'}`,
                                background: slot===timeSlot ? 'rgba(254,112,51,0.06)':'#fff',
                                borderRadius:8, padding:'14px', textAlign:'center', cursor:'pointer', transition:'all 0.15s',
                              }}>
                                <div style={{ fontSize:13, fontWeight:600, color:'#0d2348' }}>{timeSlot}</div>
                              </div>
                            ))}
                          </div>
                        )}
                        {!slotsLoading && !slots.length && (
                          <div className="alert alert-warning" style={{marginTop:16,fontSize:13}}>
                            {t('apply.step2.noSlots')}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* Step 3: Confirm */}
                {step === 3 && (
                  <div>
                    <h2 style={s.stepTitle}>{t('apply.step3.title')}</h2>
                    <p style={s.stepDesc}>{t('apply.step3.desc')}</p>
                    <div style={{ background:'#f0f3ff', borderRadius:8, padding:'20px 24px', marginTop:20 }}>
                      {[
                        [t('apply.step3.summary.service'),     service.label],
                        [t('apply.step3.summary.purpose'),     purpose || t('apply.step3.summary.empty')],
                        [t('apply.step3.summary.documents'),   t('apply.step3.summary.documentsValue', { done: checklist.filter(isChecklistItemUploaded).length, total: checklist.length })],
                        [t('apply.step3.summary.readiness'),   `${t(`apply.step1.readinessBand.${readinessBand}`)} · ${readiness}%`],
                        [t('apply.step3.summary.appointment'), slot ? `${appointmentDate.toLocaleDateString('en-LK',{weekday:'short',month:'short',day:'numeric'})} · ${slot}` : t('apply.step3.summary.appointmentNotSelected')],
                      ].map(([k,v])=>(
                        <div key={k} style={{ display:'flex',justifyContent:'space-between',padding:'10px 0',borderBottom:'1px solid #dee8ff' }}>
                          <span style={{ fontSize:13,color:'#75777f',fontWeight:600 }}>{k}</span>
                          <span style={{ fontSize:13,color:'#0d2348',fontWeight:700 }}>{v}</span>
                        </div>
                      ))}
                    </div>
                    <label style={{ display:'flex',alignItems:'flex-start',gap:12,marginTop:20,cursor:'pointer' }}>
                      <input type="checkbox" style={{ marginTop:2 }} />
                      <span style={{ fontSize:13, color:'#44474e', lineHeight:1.5 }}>
                        {t('apply.step3.declaration')}
                      </span>
                    </label>
                  </div>
                )}

                {/* Navigation */}
                <div style={{ display:'flex', justifyContent:'space-between', marginTop:32 }}>
                  {step > 0
                    ? <button className="btn btn-outline" onClick={()=>{ setError(''); setStep(s=>s-1); }}>{t('apply.nav.back')}</button>
                    : <span/>
                  }
                  {step < 3
                    ? <button
                        className="btn btn-primary"
                        disabled={step === 2 && !slot}
                        onClick={async ()=>{
                          if (step === 2 && !slot) { setError(t('apply.errors.selectSlotToContinue')); return; }
                          if (step === 0) {
                            const docId = await ensureDraftDocument();
                            if (!docId) return;
                          }
                          if (step === 1 && !applicantNicReady) {
                            setError(t('nicUpload.required'));
                            return;
                          }
                          setError(''); setStep(s=>s+1);
                        }}
                      >{t('apply.nav.continue')}</button>
                    : <button className="btn btn-secondary" disabled={submitting} onClick={handleSubmit}>
                        {submitting ? <><span className="spinner"/> {t('apply.nav.submitting')}</> : t('apply.nav.submit')}
                      </button>
                  }
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const s = {
  breadcrumb: { fontSize:13, marginBottom:24, display:'flex', alignItems:'center', gap:4 },
  layout: { display:'flex', gap:24, alignItems:'flex-start' },
  infoPanel: { width:260, flexShrink:0 },
  infoTitle: { fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, fontSize:20, color:'#0d2348', marginBottom:16 },
  infoRow: { display:'flex', justifyContent:'space-between', alignItems:'center', padding:'8px 0', borderBottom:'1px solid #f0f3ff' },
  infoKey: { fontSize:12, color:'#75777f', fontWeight:600 },
  checkItem: { display:'flex', alignItems:'center', gap:10, padding:'7px 0', borderBottom:'1px solid #f0f3ff', fontSize:13 },
  stepTitle: { fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, fontSize:26, color:'#0d2348', marginBottom:10 },
  stepDesc: { color:'#75777f', fontSize:14, lineHeight:1.6, marginBottom:4 },
  uploadZone: { background:'#f9faff', borderRadius:8, padding:'16px' },
};
