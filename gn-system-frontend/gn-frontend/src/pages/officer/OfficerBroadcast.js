// ── src/pages/officer/OfficerBroadcast.js ────────────────────────────────────
import React, { useEffect, useState } from 'react';
import { broadcastAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

export default function OfficerBroadcast() {
  const [broadcasts, setBroadcasts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('Office Update');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [status, setStatusMsg] = useState(null);

  const refresh = () => {
    broadcastAPI.getAll().then(b => setBroadcasts(b.data?.data || [])).catch(()=>{});
  };

  useEffect(() => {
    refresh();
    setLoading(false);
  }, []);

  const handleSend = async () => {
    if (!message.trim()) return;
    setSending(true);
    setStatusMsg(null);
    try {
      await broadcastAPI.send({ title: title.trim() || 'Office Update', message: message.trim(), type: 'general' });
      setMessage('');
      setStatusMsg({ type: 'success', text: 'Broadcast sent to your division.' });
      refresh();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.response?.data?.message || 'Could not send broadcast.' });
    } finally {
      setSending(false);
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
              <div style={s.pageSuper}>SERVICE FULFILLMENT</div>
              <h1 style={s.pageTitle}>Broadcast</h1>
            </div>
          </div>

          <div className="card" style={{ padding:'20px 24px', marginBottom:24 }}>
            <div style={{ fontSize:12, fontWeight:700, letterSpacing:'0.15em', color:'#fe7033', marginBottom:12 }}>SEND A NOTICE TO YOUR DIVISION</div>
            {status && <div className={`alert alert-${status.type}`} style={{ marginBottom: 14, fontSize: 13 }}>{status.text}</div>}
            <div className="input-group">
              <label className="input-label">Title</label>
              <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Office Update" />
            </div>
            <div className="input-group">
              <label className="input-label">Message</label>
              <textarea
                className="input" rows={3} style={{ resize: 'none' }}
                placeholder="What should citizens in your division know?"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>
            <button className="btn btn-secondary" disabled={sending || !message.trim()} onClick={handleSend}>
              {sending ? 'Sending…' : 'Send Broadcast'}
            </button>
          </div>

          <h2 style={{...s.pageTitle, fontSize:20, marginBottom:16}}>Recent Broadcasts</h2>
          {loading ? (
            <div className="card" style={{ padding: 40, textAlign: 'center', color: '#75777f' }}>Loading broadcasts…</div>
          ) : broadcasts.length === 0 ? (
            <div className="card" style={{ padding: 40, textAlign: 'center', color: '#75777f' }}>No broadcasts sent yet.</div>
          ) : (
            <div className="card" style={{ padding:'20px 24px' }}>
              {broadcasts.slice(0, 20).map(b => (
                <div key={b._id} style={{ padding:'10px 0', borderBottom:'1px solid #f0f3ff' }}>
                  <div style={{ fontWeight:700, color:'#0d2348' }}>{b.title}</div>
                  <div style={{ color:'#75777f', fontSize:13, marginTop:4 }}>{b.message}</div>
                </div>
              ))}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

const s = {
  pageHeader: { display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:24 },
  pageSuper: { fontSize:11, fontWeight:700, letterSpacing:'0.2em', color:'#fe7033', marginBottom:4 },
  pageTitle: { fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, fontSize:28, color:'#0d2348' },
};
