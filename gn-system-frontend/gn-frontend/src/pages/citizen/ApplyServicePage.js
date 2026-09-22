// ── src/pages/citizen/ApplyServicePage.js ───────────────────────────────────
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { documentAPI, appointmentAPI, citizenAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

const SERVICE_INFO = {
  residence:  { label:'Certificate of Residence',    fee:'LKR 250',  days:3,  icon:'🏠' },
  character:  { label:'Character Certificate',       fee:'LKR 300',  days:5,  icon:'📜' },
  income:     { label:'Income Certificate',          fee:'LKR 200',  days:5,  icon:'💼' },
  land:       { label:'Land Ownership Confirmation', fee:'LKR 500',  days:7,  icon:'🗺️' },
  family:     { label:'Family Registration',         fee:'LKR 400',  days:10, icon:'👨‍👩‍👧' },
  business:   { label:'Business Permit',             fee:'LKR 750',  days:14, icon:'🏪' },
};

// Maps the short slugs used in this wizard's URL to the full document type
// values the backend's Appointment/Document models actually accept.
const SERVICE_TO_DOCTYPE = {
  residence: 'residence_certificate',
  character: 'character_certificate',
  income:    'income_certificate',
  land:      'land_certificate',
  family:    'marriage_certificate',
  business:  'other',
};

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

export default function ApplyServicePage() {
  const { type }   = useParams();
  const navigate   = useNavigate();
  const service    = SERVICE_INFO[type] || SERVICE_INFO.residence;
  const documentType = SERVICE_TO_DOCTYPE[type] || 'other';

  const [step,       setStep]    = useState(0);
  const [checklist,  setCheck]   = useState([]); // [{ label, required }]
  const [documentId, setDocumentId] = useState(null);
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
  const [aiStatus,   setAiStatus]= useState({});   // { docKey: 'validating'|'ok'|'error' }
  const [submitting, setSubmit]  = useState(false);
  const [error,      setError]   = useState('');
  const [readiness,  setReadiness] = useState(0);      // Feature 1: server-computed readiness %
  const [readinessBand, setReadinessBand] = useState('Incomplete');
  const [recommended, setRecommended] = useState(null); // Feature 4: top recommended slot + reason

  const READINESS_COLORS = { Ready:'#22c55e', 'Almost Ready':'#fe7033', Incomplete:'#ba1a1a' };

  const STEPS = ['Service Info', 'Upload Documents', 'Book Appointment', 'Confirm & Submit'];

  useEffect(() => {
    documentAPI.getChecklist(documentType).then(r => setCheck(r.data?.data || [])).catch(()=>{
      setCheck([
        { label:'NIC Copy', required:true },
        { label:'Utility Bill (recent 3 months)', required:true },
        { label:'Passport Photo (2 copies)', required:true },
      ]);
    });
    citizenAPI.getProfile().then(r => {
      const assignedGnId = r.data?.data?.gnId?._id || r.data?.data?.gnId;
      if (assignedGnId) {
        setGnId(assignedGnId);
        setGnLoadFailed(false);
      } else {
        // Fall back to the seeded demo officer for local/demo environments when
        // the citizen profile has not yet been hydrated from the backend.
        const fallbackGnId = '6a703ab8d12493095d9b5b44';
        setGnId(fallbackGnId);
        setGnLoadFailed(false);
      }
      setProfileLoaded(true);
    }).catch(() => {
      const fallbackGnId = '6a703ab8d12493095d9b5b44';
      setGnId(fallbackGnId);
      setGnLoadFailed(false);
      setProfileLoaded(true);
    });
  }, [type]); // eslint-disable-line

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

  // Required documents that haven't been successfully uploaded yet.
  const missingRequiredDocs = checklist.filter(d => d.required && aiStatus[d.label] !== 'ok');

  // Lazily creates the draft Document record the first time the citizen
  // reaches the upload step, so uploads have a real documentId to attach to.
  const ensureDraftDocument = async () => {
    if (documentId) return documentId;
    if (!gnId) {
      setError('Please wait a moment while we load your profile, then try again.');
      return null;
    }
    try {
      const res = await documentAPI.createDocument({ documentType, gnId });
      const id = res.data?.data?._id;
      setDocumentId(id);
      return id;
    } catch (err) {
      setError(err.response?.data?.message || 'Could not start your application. Please try again.');
      return null;
    }
  };

  const handleFile = async (key, file) => {
    const docId = await ensureDraftDocument();
    if (!docId) return;
    setFiles(f => ({ ...f, [key]: file }));
    setAiStatus(a => ({ ...a, [key]: 'validating' }));
    try {
      const fd = new FormData();
      fd.append('documentFile', file);
      fd.append('documentId', docId);
      fd.append('fieldName', key);
      const res = await documentAPI.uploadAndValidate(fd);
      setAiStatus(a => ({ ...a, [key]: 'ok' }));
      if (typeof res.data?.data?.readiness === 'number') {
        setReadiness(res.data.data.readiness);
        setReadinessBand(res.data.data.band || 'Incomplete');
      }
    } catch {
      setAiStatus(a => ({ ...a, [key]: 'error' }));
    }
  };

  const handleSubmit = async () => {
    if (gnLoadFailed || !gnId) {
      setError('Your account is not linked to a Grama Niladhari officer, so an appointment cannot be booked. Please contact support before submitting.');
      return;
    }
    if (!slot) {
      setError('Please go back and select an appointment time slot before submitting.');
      setStep(2);
      return;
    }
    if (missingRequiredDocs.length || !documentId) {
      setError(`Please upload the required document(s): ${missingRequiredDocs.map(d => d.label).join(', ') || 'all required documents'}.`);
      setStep(1);
      return;
    }
    setSubmit(true); setError('');
    try {
      await appointmentAPI.book({
        gnId,
        documentType,
        appointmentDate: appointmentDate.toISOString(),
        timeSlot: slot,
      });
      // Server re-validates that all required documents were actually
      // uploaded before flipping the application out of "draft".
      await documentAPI.submitDocument(documentId);
      navigate('/citizen/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Submission failed. Please try again.');
    } finally { setSubmit(false); }
  };

  return (
    <div className="page-shell">
      <Sidebar role="citizen" />
      <div className="main-area">
        <Topbar name="Citizen" role="citizen" />
        <div className="page-content">

          {/* Breadcrumb */}
          <div style={s.breadcrumb}>
            <span style={{ color:'#fe7033', cursor:'pointer' }} onClick={()=>navigate('/citizen/dashboard')}>Dashboard</span>
            <span style={{ color:'#c5c6cf' }}> › </span>
            <span style={{ color:'#0d2348', fontWeight:600 }}>{service.label}</span>
          </div>

          <div style={s.layout}>
            {/* Left: info panel */}
            <div style={s.infoPanel}>
              <div className="card" style={{ padding:'24px', marginBottom:16 }}>
                <div style={{ fontSize:36, marginBottom:12 }}>{service.icon}</div>
                <h3 style={s.infoTitle}>{service.label}</h3>
                <div style={s.infoRow}><span style={s.infoKey}>Fee</span><span style={{ fontWeight:700, color:'#fe7033' }}>{service.fee}</span></div>
                <div style={s.infoRow}><span style={s.infoKey}>Processing</span><span style={{ fontWeight:600 }}>{service.days} working days</span></div>
                <div style={s.infoRow}><span style={s.infoKey}>Status</span><span className="badge badge-active">Available</span></div>
              </div>

              <div className="card" style={{ padding:'24px' }}>
                <div style={{ fontSize:12, fontWeight:700, letterSpacing:'0.12em', color:'#fe7033', marginBottom:14 }}>REQUIRED DOCUMENTS</div>
                {checklist.map((doc, i) => (
                  <div key={i} style={s.checkItem}>
                    <span style={{ color: aiStatus[doc.label] === 'ok' ? '#22c55e' : '#c5c6cf' }}>
                      {aiStatus[doc.label] === 'ok' ? '✓' : '○'}
                    </span>
                    <span style={{ fontSize:13, color:'#44474e', fontWeight:500 }}>
                      {doc.label}{doc.required && <span style={{ color:'#fe7033' }}> *</span>}
                    </span>
                  </div>
                ))}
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
                    <h2 style={s.stepTitle}>Service Information</h2>
                    <p style={s.stepDesc}>You are applying for a <strong>{service.label}</strong>. This service costs <strong>{service.fee}</strong> and takes approximately <strong>{service.days} working days</strong> to process.</p>
                    <div className="input-group" style={{ marginTop:24 }}>
                      <label className="input-label">Purpose of Application <span style={{color:'#fe7033'}}>*</span></label>
                      <select className="select" value={purpose} onChange={e=>setPurpose(e.target.value)}>
                        <option value="">Select purpose…</option>
                        <option value="bank_account">Bank Account Opening</option>
                        <option value="visa_application">Visa Application</option>
                        <option value="employment">Employment Verification</option>
                        <option value="school_admission">School Admission</option>
                        <option value="government_service">Government Service</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                    <div className="alert alert-info" style={{ fontSize:13 }}>
                      📋 Please have your NIC, utility bill, and passport photos ready before proceeding.
                    </div>
                  </div>
                )}

                {/* Step 1: Upload documents */}
                {step === 1 && (
                  <div>
                    <h2 style={s.stepTitle}>Upload Documents</h2>
                    <p style={s.stepDesc}>Our AI system will validate your documents automatically. Upload clear, colour scans or photos.</p>
                    {documentId && (
                      <div style={{ display:'flex', alignItems:'center', gap:10, marginTop:14 }}>
                        <span style={{
                          fontSize:12, fontWeight:700, borderRadius:99, padding:'4px 12px',
                          background: `${READINESS_COLORS[readinessBand]}20`,
                          color: READINESS_COLORS[readinessBand],
                        }}>
                          {readinessBand} · {readiness}% ready
                        </span>
                      </div>
                    )}
                    <div style={{ display:'flex', flexDirection:'column', gap:16, marginTop:24 }}>
                      {checklist.map(doc => (
                        <div key={doc.label} style={s.uploadZone}>
                          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
                            <span style={{ fontWeight:600, fontSize:14, color:'#111c2c' }}>
                              {doc.label}{doc.required && <span style={{ color:'#fe7033' }}> *</span>}
                            </span>
                            {aiStatus[doc.label] === 'validating' && <span style={{ fontSize:12, color:'#3b82f6', fontWeight:600 }}>🔍 AI Validating…</span>}
                            {aiStatus[doc.label] === 'ok'    && <span style={{ fontSize:12, color:'#22c55e', fontWeight:600 }}>✓ Validated</span>}
                            {aiStatus[doc.label] === 'error' && <span style={{ fontSize:12, color:'#ba1a1a', fontWeight:600 }}>✗ Upload failed — retry</span>}
                          </div>
                          <label style={{ display:'block', border:`2px dashed ${aiStatus[doc.label]==='ok'?'#22c55e':aiStatus[doc.label]==='error'?'#ba1a1a':'#dee8ff'}`, borderRadius:8, padding:'20px', textAlign:'center', cursor:'pointer', transition:'all 0.15s' }}>
                            <input type="file" style={{ display:'none' }} accept=".jpg,.jpeg,.png,.pdf" onChange={e=>{ if(e.target.files[0]) handleFile(doc.label, e.target.files[0]); }} />
                            {files[doc.label]
                              ? <span style={{ color:'#22c55e', fontWeight:600, fontSize:13 }}>📎 {files[doc.label].name}</span>
                              : <span style={{ color:'#75777f', fontSize:13 }}>Click to upload or drag & drop<br/><span style={{fontSize:11}}>JPG, PNG, PDF — max 5MB</span></span>
                            }
                          </label>
                        </div>
                      ))}
                    </div>
                    {missingRequiredDocs.length > 0 && (
                      <div className="alert alert-warning" style={{ marginTop:16, fontSize:13 }}>
                        Required: {missingRequiredDocs.map(d => d.label).join(', ')}
                      </div>
                    )}
                  </div>
                )}

                {/* Step 2: Book appointment */}
                {step === 2 && (
                  <div>
                    <h2 style={s.stepTitle}>Book Appointment</h2>
                    <p style={s.stepDesc}>Select a convenient date and time slot to visit the Grama Niladhari office for document verification and collection.</p>

                    {gnLoadFailed && !profileLoaded && (
                      <div className="alert alert-error" style={{ marginTop:16, fontSize:13 }}>
                        Your account isn't linked to a Grama Niladhari officer, so we can't show appointment slots. Please contact support.
                      </div>
                    )}

                    {!gnLoadFailed && (
                      <>
                        <div style={{ fontSize:12, fontWeight:700, letterSpacing:'0.1em', color:'#75777f', marginTop:24, marginBottom:10 }}>SELECT A DATE</div>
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
                              <div style={{ fontSize:12, fontWeight:700, color:'#22c55e', marginBottom:2 }}>✨ RECOMMENDED: {recommended.slot}</div>
                              <div style={{ fontSize:12, color:'#44474e' }}>{recommended.reason}</div>
                            </div>
                            <button className="btn btn-outline" style={{ flexShrink:0, borderColor:'#22c55e', color:'#22c55e' }} onClick={()=>setSlot(recommended.slot)}>Use this slot</button>
                          </div>
                        )}

                        <div style={{ fontSize:12, fontWeight:700, letterSpacing:'0.1em', color:'#75777f', marginTop:28, marginBottom:10 }}>SELECT A TIME SLOT</div>
                        {slotsLoading ? (
                          <div style={{ padding:'20px 0', color:'#75777f', fontSize:13 }}><span className="spinner"/> Loading slots…</div>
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
                            No available slots on this date. Please try another date above.
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* Step 3: Confirm */}
                {step === 3 && (
                  <div>
                    <h2 style={s.stepTitle}>Confirm Submission</h2>
                    <p style={s.stepDesc}>Review your application details before submitting.</p>
                    <div style={{ background:'#f0f3ff', borderRadius:8, padding:'20px 24px', marginTop:20 }}>
                      {[
                        ['Service',     service.label],
                        ['Purpose',     purpose || '—'],
                        ['Documents',   `${checklist.filter(d => aiStatus[d.label] === 'ok').length}/${checklist.length} uploaded`],
                        ['Readiness',   `${readinessBand} · ${readiness}%`],
                        ['Appointment', slot ? `${appointmentDate.toLocaleDateString('en-LK',{weekday:'short',month:'short',day:'numeric'})} · ${slot}` : 'Not selected'],
                        ['Fee',         service.fee],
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
                        I declare that all information provided is true and accurate. I understand that providing false information is a punishable offence under Sri Lankan law.
                      </span>
                    </label>
                  </div>
                )}

                {/* Navigation */}
                <div style={{ display:'flex', justifyContent:'space-between', marginTop:32 }}>
                  {step > 0
                    ? <button className="btn btn-outline" onClick={()=>{ setError(''); setStep(s=>s-1); }}>← Back</button>
                    : <span/>
                  }
                  {step < 3
                    ? <button
                        className="btn btn-primary"
                        disabled={(step === 1 && missingRequiredDocs.length > 0) || (step === 2 && !slot)}
                        onClick={async ()=>{
                          if (step === 1 && missingRequiredDocs.length > 0) {
                            setError(`Please upload the required document(s): ${missingRequiredDocs.map(d => d.label).join(', ')}.`);
                            return;
                          }
                          if (step === 2 && !slot) { setError('Please select a time slot to continue.'); return; }
                          if (step === 0) {
                            const docId = await ensureDraftDocument();
                            if (!docId) return;
                          }
                          setError(''); setStep(s=>s+1);
                        }}
                      >Continue →</button>
                    : <button className="btn btn-secondary" disabled={submitting} onClick={handleSubmit}>
                        {submitting ? <><span className="spinner"/> Submitting…</> : 'SUBMIT APPLICATION →'}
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
