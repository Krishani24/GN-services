import React, { useEffect, useState } from 'react';
import { citizenAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar from '../../components/Topbar';

export default function CitizenProfilePage() {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ phone: '', address: '', notificationPreferences: { email: true } });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [profileLoading, setProfileLoading] = useState(true);

  useEffect(() => {
    citizenAPI.getProfile().then(r => {
      const data = r.data?.data || {};
      setProfile(data);
      setForm({
        phone: data.phone || '',
        address: data.address || '',
        notificationPreferences: data.notificationPreferences || { email: true },
      });
    }).catch(()=>{}).finally(() => setProfileLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await citizenAPI.updateProfile(form);
      setMessage('Profile updated successfully');
    } catch {
      setMessage('Unable to update profile');
    } finally {
      setSaving(false);
    }
  };

  const toggle = (key) => setForm((f) => ({ ...f, notificationPreferences: { ...f.notificationPreferences, [key]: !f.notificationPreferences[key] } }));

  return (
    <div className="page-shell">
      <Sidebar role="citizen" />
      <div className="main-area">
        <Topbar name={profile?.fullName || 'Citizen'} role="citizen" />
        <div className="page-content">
          <div className="card" style={{ padding: '32px 36px', maxWidth: 820 }}>
            <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: 28, color: '#0d2348', marginBottom: 8 }}>My Profile</h2>
            <p style={{ color: '#75777f', marginBottom: 24 }}>Manage your contact details and notification preferences.</p>
            {message && <div className="alert alert-info" style={{ marginBottom: 20 }}>{message}</div>}
            <div className="input-group">
              <label className="input-label">Full Name</label>
              <input className="input" value={profile?.fullName || ''} disabled />
            </div>
            <div className="input-group">
              <label className="input-label">NIC</label>
              <input className="input" value={profile?.nic || ''} disabled />
            </div>
            <div style={{ padding: 18, borderRadius: 8, background: 'var(--surface-container-low)', border: '1px solid var(--outline-variant)', marginBottom: 20 }}>
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', color: '#75777f', marginBottom: 10 }}>ASSIGNED GN DIVISION · READ ONLY</div>
              {profileLoading ? (
                <div style={{ color: '#75777f' }}>Loading assignment…</div>
              ) : profile?.gnDivisionId ? (
                <>
                  <div style={{ fontWeight: 700, color: '#0d2348' }}>Division: {profile.gnDivisionId.divisionName || 'Division name unavailable'} ({profile.gnDivisionId.divisionCode || '—'})</div>
                  <div style={{ color: '#44474e', marginTop: 4 }}>Assigned officer: {profile.gnId?.name || 'No GN officer assigned'}</div>
                </>
              ) : (
                <div style={{ color: '#75777f' }}>No GN division is currently recorded for your account. Please contact the Divisional Secretariat.</div>
              )}
            </div>
            <div className="input-group">
              <label className="input-label">Phone Number</label>
              <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="input-group">
              <label className="input-label">Address</label>
              <textarea className="input" rows={4} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div style={{ marginTop: 20 }}>
              <div style={{ fontWeight: 700, color: '#0d2348', marginBottom: 10 }}>Notification Preferences</div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, color: '#44474e' }}>
                <input type="checkbox" checked={form.notificationPreferences.email} onChange={() => toggle('email')} />
                <span>Email me appointment and document status updates</span>
              </label>
            </div>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving} style={{ marginTop: 24 }}>
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
