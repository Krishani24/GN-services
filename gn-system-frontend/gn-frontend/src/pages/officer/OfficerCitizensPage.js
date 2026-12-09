import React, { useCallback, useEffect, useState } from 'react';
import { gnAPI } from '../../services/api';
import Sidebar from '../../components/Sidebar';
import Topbar from '../../components/Topbar';

const maskNic = (nic = '') => {
  const value = String(nic);
  if (!value) return '—';
  return `${'•'.repeat(Math.max(4, Math.min(value.length - 4, 10)))}${value.slice(-4)}`;
};

export default function OfficerCitizensPage() {
  const [portalAccounts, setPortalAccounts] = useState([]);
  const [notRegistered, setNotRegistered] = useState([]);
  const [activeTab, setActiveTab] = useState('portal');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState({ fullName: '', nic: '', phone: '', address: '' });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [citizenResponse, residentResponse] = await Promise.all([
        gnAPI.getCitizens(),
        gnAPI.getResidents(),
      ]);
      setPortalAccounts(citizenResponse.data?.data || []);
      setNotRegistered(residentResponse.data?.data?.notRegistered || []);
    } catch (error) {
      setLoadError(error.response?.data?.message || 'Unable to load your division register. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    setSuccessMessage('');
    setSaving(true);
    try {
      await gnAPI.addResident({
        fullName: form.fullName,
        nic: form.nic,
        ...(form.phone.trim() && { phone: form.phone }),
        ...(form.address.trim() && { address: form.address }),
      });
      setForm({ fullName: '', nic: '', phone: '', address: '' });
      setSuccessMessage('Resident added to your division register.');
      await loadData();
    } catch (error) {
      setFormError(error.response?.data?.message || 'Unable to add this resident. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const rows = activeTab === 'portal' ? portalAccounts : notRegistered;

  return (
    <div className="page-shell">
      <Sidebar role="gn" />
      <div className="main-area">
        <Topbar name="GN Officer" role="gn" />
        <div className="page-content">
          <div style={{ marginBottom: 24 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.2em', color: '#fe7033', marginBottom: 4 }}>DIVISION REGISTER</div>
            <h1 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: 30, color: '#0d2348' }}>Citizens</h1>
            <p style={{ color: '#75777f', marginTop: 6 }}>Portal accounts and residents recorded in your assigned GN division.</p>
          </div>

          <section className="card" style={{ padding: 24, marginBottom: 24 }}>
            <h2 style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 22, color: '#0d2348', marginBottom: 6 }}>Add Resident</h2>
            <p style={{ color: '#75777f', fontSize: 13, marginBottom: 18 }}>This adds a local resident-register entry only; it does not create a portal account.</p>
            {formError && <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>{formError}</div>}
            {successMessage && <div className="alert alert-success" role="status" style={{ marginBottom: 16 }}>{successMessage}</div>}
            <form onSubmit={handleSubmit}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label" htmlFor="resident-name">Full Name *</label>
                  <input id="resident-name" className="input" autoComplete="name" maxLength={160} required value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />
                </div>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label" htmlFor="resident-nic">NIC *</label>
                  <input id="resident-nic" className="input" autoComplete="off" maxLength={32} required value={form.nic} onChange={(event) => setForm({ ...form, nic: event.target.value })} />
                </div>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label" htmlFor="resident-phone">Phone (optional)</label>
                  <input id="resident-phone" className="input" autoComplete="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
                </div>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label" htmlFor="resident-address">Address (optional)</label>
                  <input id="resident-address" className="input" autoComplete="street-address" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} />
                </div>
              </div>
              <button className="btn btn-primary btn-sm" type="submit" disabled={saving} style={{ marginTop: 16 }}>
                {saving ? 'Saving…' : 'Add Resident'}
              </button>
            </form>
          </section>

          <section className="card" style={{ padding: 24 }}>
            <div role="tablist" aria-label="Citizen register views" style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--outline-variant)', marginBottom: 18 }}>
              {[
                { id: 'portal', label: 'Portal Accounts', count: portalAccounts.length },
                { id: 'unregistered', label: 'Not Registered', count: notRegistered.length },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  style={{ padding: '10px 14px', border: 0, borderBottom: activeTab === tab.id ? '3px solid #fe7033' : '3px solid transparent', background: 'transparent', color: activeTab === tab.id ? '#0d2348' : '#75777f', fontWeight: 700, cursor: 'pointer' }}
                >
                  {tab.label} <span style={{ marginLeft: 6, fontSize: 12, opacity: 0.75 }}>{tab.count}</span>
                </button>
              ))}
            </div>

            {loading ? (
              <div role="status" style={{ padding: 32, textAlign: 'center', color: '#75777f' }}><span className="spinner spinner-dark" aria-hidden="true" /> <span style={{ marginLeft: 8 }}>Loading division register…</span></div>
            ) : loadError ? (
              <div className="alert alert-error" role="alert">{loadError} <button type="button" className="btn btn-ghost btn-sm" onClick={loadData}>Retry</button></div>
            ) : rows.length === 0 ? (
              <div style={{ padding: 30, textAlign: 'center', color: '#75777f' }}>
                {activeTab === 'portal' ? 'No portal accounts are assigned to your GN division yet.' : 'No residents without a portal account are currently in your register.'}
              </div>
            ) : (
              <div className="table-wrapper">
                <table>
                  <thead><tr><th>Name</th><th>NIC</th><th>Registration Status</th></tr></thead>
                  <tbody>
                    {rows.map((person) => (
                      <tr key={person._id}>
                        <td>{person.fullName}</td>
                        <td style={{ fontFamily: 'monospace' }}>{maskNic(person.nic)}</td>
                        <td>
                          <span className={`badge ${person.registrationStatus === 'Verified' ? 'badge-approved' : 'badge-info'}`}>
                            {activeTab === 'portal' ? (person.registrationStatus || 'Portal Account Created') : 'No Portal Account in This Division'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}