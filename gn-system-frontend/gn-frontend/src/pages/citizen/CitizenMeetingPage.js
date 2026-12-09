import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { meetingAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar from '../../components/Topbar';

const futureDays = () => {
  const result = [];
  const date = new Date();
  for (let i = 0; i < 21; i++) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0) result.push(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`);
  }
  return result;
};

export default function CitizenMeetingPage() {
  const { t } = useTranslation();
  const [requests, setRequests] = useState([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [active, setActive] = useState(null);
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState([]);
  const [slot, setSlot] = useState('');
  const [loadingSlots, setLoadingSlots] = useState(false);
  const days = React.useMemo(futureDays, []);
  const load = useCallback(async () => {
    try { setRequests((await meetingAPI.mine()).data.data); }
    catch (e) { setError(e.response?.data?.message || t('meeting.loadError')); }
  }, [t]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!active || !date) return;
    let cancelled = false;
    setSlot('');
    setLoadingSlots(true);
    meetingAPI.slots(active, date).then(({ data }) => {
      if (!cancelled) setSlots(data.data.available || []);
    }).catch((e) => { if (!cancelled) { setSlots([]); setError(e.response?.data?.message || t('meeting.loadError')); } })
      .finally(() => { if (!cancelled) setLoadingSlots(false); });
    return () => { cancelled = true; };
  }, [active, date, t]);
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try { await meetingAPI.create(reason.trim()); setReason(''); await load(); }
    catch (e) { setError(e.response?.data?.message || t('meeting.loadError')); }
    finally { setBusy(false); }
  };
  const book = async () => {
    setBusy(true); setError('');
    try { await meetingAPI.book(active, date, slot); setActive(null); await load(); }
    catch (e) {
      setError(e.response?.data?.message || t('meeting.slotTaken'));
      setSlot('');
      const response = await meetingAPI.slots(active, date).catch(() => null);
      setSlots(response?.data?.data?.available || []);
    } finally { setBusy(false); }
  };
  return <div className="page-shell"><Sidebar role="citizen" /><div className="main-area">
    <Topbar name="Citizen" role="citizen" /><div className="page-content">
      <h1>{t('meeting.title')}</h1>
      <p>{t('meeting.description')}</p>
      {error && <div className="alert alert-error">{error}</div>}
      <form className="card" onSubmit={submit} style={{ padding: 20, marginBottom: 24 }}>
        <label htmlFor="meeting-reason">{t('meeting.reason')}</label>
        <textarea id="meeting-reason" value={reason} onChange={e => setReason(e.target.value)}
          required maxLength={500} rows={3} style={{ width: '100%', margin: '10px 0' }} />
        <button className="btn btn-primary" disabled={busy || !reason.trim()}>{t('meeting.send')}</button>
      </form>
      <h2>{t('meeting.myRequests')}</h2>
      {requests.length === 0 && <p>{t('meeting.none')}</p>}
      {requests.map(item => <div className="card" key={item._id} style={{ padding: 20, marginBottom: 12 }}>
        <div><strong>{item.gnId?.name || t('meeting.officer')}</strong> · {t('meeting.status.' + item.status)}</div>
        <p>{item.reason}</p>
        {item.officerNote && <p>{t('meeting.note')}: {item.officerNote}</p>}
        {item.status === 'accepted' && <button className="btn btn-primary" onClick={() => { setActive(item._id); setDate(days[0]); setError(''); }}>{t('meeting.book')}</button>}
        {item.status === 'booked' && item.appointmentId && <p>{t('meeting.confirmed')}: {new Date(item.appointmentId.appointmentDate).toLocaleDateString()} · {item.appointmentId.timeSlot} · <Link to="/citizen/appointments">{t('meeting.myAppointments')}</Link></p>}
      </div>)}
      {active && <div className="card" style={{ padding: 20, marginTop: 16 }}>
        <h2>{t('meeting.book')}</h2>
        <label htmlFor="meeting-date">{t('meeting.date')}</label>
        <select id="meeting-date" value={date} onChange={e => setDate(e.target.value)} style={{ margin: '0 12px' }}>
          {days.map(day => <option key={day} value={day}>{day}</option>)}
        </select>
        <button className="btn btn-outline btn-sm" onClick={async () => { setLoadingSlots(true); setSlot(''); try { setSlots((await meetingAPI.slots(active, date)).data.data.available || []); } finally { setLoadingSlots(false); } }} type="button">{t('meeting.checkAgain')}</button>
        {loadingSlots ? <p>{t('meeting.loading')}</p> : slots.length === 0 ? <p>{t('meeting.noSlots')}</p> :
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '16px 0' }}>{slots.map(s => <button key={s} type="button" className={slot === s ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'} onClick={() => setSlot(s)}>{s}</button>)}</div>}
        <button className="btn btn-primary" disabled={!slot || busy} onClick={book}>{t('meeting.confirmBooking')}</button>
        <button className="btn btn-outline" style={{ marginLeft: 8 }} onClick={() => setActive(null)}>{t('meeting.close')}</button>
      </div>}
    </div></div></div>;
}
