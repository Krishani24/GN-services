// ── src/pages/officer/OfficerProfilePage.js ──────────────────────────────────
import React, { useEffect, useState } from 'react';
import { gnAPI, authAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar  from '../../components/Topbar';

export default function OfficerProfilePage() {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '' });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState('');

  useEffect(() => {
    gnAPI.getProfile().then(r => {
      const data = r.data?.data || {};
      setProfile(data);
      setForm({ name: data.name || '', phone: data.phone || '' });
    }).catch(() => {});
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      const res = await gnAPI.updateProfile(form);
      setProfile(res.data?.data || profile);
      setMessage('Profile updated successfully');
    } catch (err) {
      setMessage(err.response?.data?.message || 'Unable to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    setPwMessage('');
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwMessage("New password and confirmation don't match");
      return;
    }
    setPwSaving(true);
    try {
      await authAPI.changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwMessage('Password changed. You will need to log in again next session.');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setPwMessage(err.response?.data?.message || 'Unable to change password');
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="page-shell">
      <Sidebar role="gn" />
      <div className="main-area">
        <Topbar name={profile?.name || 'GN Officer'} role="gn" />
        <div className="page-content">
          <div className="card" style={{ padding: '32px 36px', maxWidth: 820, marginBottom: 24 }}>
            <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: 28, color: '#0d2348', marginBottom: 8 }}>My Profile</h2>
            <p style={{ color: '#75777f', marginBottom: 24 }}>
              Division and GN code are assigned by the Admin and can't be changed here.
            </p>
            {message && <div className="alert alert-info" style={{ marginBottom: 20 }}>{message}</div>}

            <div className="input-group">
              <label className="input-label">Full Name</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="input-group">
              <label className="input-label">Phone Number</label>
              <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="input-group">
              <label className="input-label">Email</label>
              <input className="input" value={profile?.userId?.email || ''} disabled />
            </div>
            <div style={{ display: 'flex', gap: 24, marginTop: 8, marginBottom: 20 }}>
              <div>
                <div className="input-label">GN Code</div>
                <div style={{ fontWeight: 700, color: '#0d2348' }}>{profile?.gnCode || '—'}</div>
              </div>
              <div>
                <div className="input-label">Division</div>
                <div style={{ fontWeight: 700, color: '#0d2348' }}>{profile?.divisionName || '—'}</div>
              </div>
              <div>
                <div className="input-label">Account Status</div>
                <div style={{ fontWeight: 700, color: profile?.userId?.isActive === false ? '#ba1a1a' : '#22c55e' }}>
                  {profile?.userId?.isActive === false ? 'Inactive' : 'Active'}
                </div>
              </div>
            </div>

            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>

          <div className="card" style={{ padding: '32px 36px', maxWidth: 820 }}>
            <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: 22, color: '#0d2348', marginBottom: 16 }}>Change Password</h2>
            {pwMessage && <div className="alert alert-info" style={{ marginBottom: 20 }}>{pwMessage}</div>}
            <div className="input-group">
              <label className="input-label">Current Password</label>
              <input className="input" type="password" value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} />
            </div>
            <div className="input-group">
              <label className="input-label">New Password</label>
              <input className="input" type="password" value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} />
            </div>
            <div className="input-group">
              <label className="input-label">Confirm New Password</label>
              <input className="input" type="password" value={pwForm.confirmPassword} onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })} />
            </div>
            <button className="btn btn-secondary" onClick={handleChangePassword} disabled={pwSaving}>
              {pwSaving ? 'Updating...' : 'Change Password'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
