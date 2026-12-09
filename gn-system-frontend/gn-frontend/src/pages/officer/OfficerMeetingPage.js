import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { meetingAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar from '../../components/Topbar';

export default function OfficerMeetingPage() {
  const { t } = useTranslation();
  const [requests, setRequests] = useState([]);
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const load = async () => {
    try { setRequests((await meetingAPI.officer()).data.data); }
    catch (e) { setError(e.response?.data?.message || t('meeting.loadError')); }
  };
  useEffect(() => { load(); }, []);
  const respond = async (id, decision) => {
    setBusy(id); setError('');
    try { await meetingAPI.respond(id, decision, notes[id] || ''); await load(); }
    catch (e) { setError(e.response?.data?.message || t('meeting.loadError')); }
    finally { setBusy(''); }
  };
  return <div className="page-shell"><Sidebar role="gn" /><div className="main-area">
    <Topbar name="GN Officer" role="gn" /><div className="page-content">
      <h1>{t('meeting.title')}</h1>
      {error && <div className="alert alert-error">{error}</div>}
      {requests.length === 0 && <p>{t('meeting.none')}</p>}
      {requests.map(item => <div className="card" key={item._id} style={{ padding: 20, marginBottom: 12 }}>
        <strong>{item.citizenId?.fullName}</strong> · {t('meeting.status.' + item.status)}
        <p>{t('meeting.nic')}: {item.citizenId?.nic} · {t('meeting.phone')}: {item.citizenId?.phone || '—'}</p>
        <p>{t('meeting.address')}: {item.citizenId?.address || '—'}</p>
        <p>{t('meeting.reason')}: {item.reason}</p>
        {item.officerNote && <p>{t('meeting.note')}: {item.officerNote}</p>}
        {item.status === 'pending' && <>
          <label htmlFor={'note-' + item._id}>{t('meeting.note')}</label>
          <input id={'note-' + item._id} maxLength={500} value={notes[item._id] || ''} onChange={e => setNotes({ ...notes, [item._id]: e.target.value })} style={{ display: 'block', width: '100%', margin: '8px 0' }} />
          <button className="btn btn-primary" disabled={busy === item._id} onClick={() => respond(item._id, 'accepted')}>{t('meeting.accept')}</button>
          <button className="btn btn-outline" disabled={busy === item._id} onClick={() => respond(item._id, 'declined')} style={{ marginLeft: 8 }}>{t('meeting.decline')}</button>
        </>}
        {item.appointmentId && <p>{t('meeting.confirmed')}: {new Date(item.appointmentId.appointmentDate).toLocaleDateString()} · {item.appointmentId.timeSlot}</p>}
      </div>)}
    </div></div></div>;
}
