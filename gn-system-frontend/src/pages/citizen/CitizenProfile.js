import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { citizenAPI } from '../../services/api';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';

const CitizenProfile = () => {
  const { user } = useAuth();
  const { handleError, handleSuccess } = useApp();

  const [profile, setProfile] = useState({
    email: user?.email || '',
    firstName: '',
    lastName: '',
    phone: '',
    address: '',
    dateOfBirth: '',
    nic: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      const response = await citizenAPI.getProfile();
      setProfile(prev => ({
        ...prev,
        ...response.profile,
      }));
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setProfile(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await citizenAPI.updateProfile(profile);
      handleSuccess('Profile updated successfully!');
      setIsEditing(false);
    } catch (error) {
      handleError(error);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    fetchProfile(); // Reset to original data
    setIsEditing(false);
  };

  if (loading) {
    return (
      <div className="profile-page">
        <div className="loading">Loading profile...</div>
      </div>
    );
  }

  return (
    <div className="profile-page">
      <div className="page-header">
        <h1>My Profile</h1>
        <p>Manage your personal information</p>
        {!isEditing && (
          <Button onClick={() => setIsEditing(true)}>
            Edit Profile
          </Button>
        )}
      </div>

      <div className="profile-content">
        <Card className="profile-card">
          <div className="profile-avatar">
            <div className="avatar-placeholder">
              {profile.firstName && profile.lastName
                ? `${profile.firstName[0]}${profile.lastName[0]}`.toUpperCase()
                : user?.email?.[0]?.toUpperCase() || 'U'
              }
            </div>
            <h2 className="profile-name">
              {profile.firstName && profile.lastName
                ? `${profile.firstName} ${profile.lastName}`
                : 'Citizen'
              }
            </h2>
            <p className="profile-email">{profile.email}</p>
          </div>

          <div className="profile-form">
            <div className="form-section">
              <h3>Personal Information</h3>
              <div className="form-grid">
                <Input
                  label="First Name"
                  name="firstName"
                  value={profile.firstName}
                  onChange={handleChange}
                  disabled={!isEditing}
                  placeholder="Enter your first name"
                />

                <Input
                  label="Last Name"
                  name="lastName"
                  value={profile.lastName}
                  onChange={handleChange}
                  disabled={!isEditing}
                  placeholder="Enter your last name"
                />

                <Input
                  label="Email"
                  type="email"
                  name="email"
                  value={profile.email}
                  disabled={true}
                  placeholder="Your email address"
                />

                <Input
                  label="Phone Number"
                  type="tel"
                  name="phone"
                  value={profile.phone}
                  onChange={handleChange}
                  disabled={!isEditing}
                  placeholder="Enter your phone number"
                />

                <Input
                  label="Date of Birth"
                  type="date"
                  name="dateOfBirth"
                  value={profile.dateOfBirth}
                  onChange={handleChange}
                  disabled={!isEditing}
                />

                <Input
                  label="NIC Number"
                  name="nic"
                  value={profile.nic}
                  onChange={handleChange}
                  disabled={!isEditing}
                  placeholder="Enter your NIC number"
                />
              </div>
            </div>

            <div className="form-section">
              <h3>Address Information</h3>
              <div className="form-group">
                <label htmlFor="address">Address</label>
                <textarea
                  id="address"
                  name="address"
                  value={profile.address}
                  onChange={handleChange}
                  disabled={!isEditing}
                  placeholder="Enter your full address"
                  rows="4"
                  className="address-textarea"
                />
              </div>
            </div>

            {isEditing && (
              <div className="form-actions">
                <Button variant="secondary" onClick={handleCancel}>
                  Cancel
                </Button>
                <Button onClick={handleSave} loading={saving}>
                  Save Changes
                </Button>
              </div>
            )}
          </div>
        </Card>

        <Card className="account-info-card">
          <h3>Account Information</h3>
          <div className="account-details">
            <div className="detail-item">
              <span className="label">Account Status:</span>
              <span className="value status-active">Active</span>
            </div>
            <div className="detail-item">
              <span className="label">Member Since:</span>
              <span className="value">
                {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'N/A'}
              </span>
            </div>
            <div className="detail-item">
              <span className="label">Last Login:</span>
              <span className="value">
                {user?.lastLogin ? new Date(user.lastLogin).toLocaleString() : 'N/A'}
              </span>
            </div>
          </div>
        </Card>
      </div>

      <style jsx>{`
        .profile-page {
          padding: 20px;
          max-width: 900px;
          margin: 0 auto;
        }

        .page-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 30px;
        }

        .page-header h1 {
          color: #333;
        }

        .page-header p {
          color: #666;
          margin-bottom: 0;
        }

        .profile-content {
          display: grid;
          gap: 30px;
        }

        .profile-card {
          order: 1;
        }

        .account-info-card {
          order: 2;
        }

        .profile-avatar {
          display: flex;
          flex-direction: column;
          align-items: center;
          margin-bottom: 30px;
          padding-bottom: 20px;
          border-bottom: 1px solid #eee;
        }

        .avatar-placeholder {
          width: 80px;
          height: 80px;
          border-radius: 50%;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          font-size: 24px;
          font-weight: bold;
          margin-bottom: 15px;
        }

        .profile-name {
          font-size: 24px;
          color: #333;
          margin-bottom: 5px;
        }

        .profile-email {
          color: #666;
          font-size: 16px;
        }

        .profile-form {
          display: flex;
          flex-direction: column;
          gap: 30px;
        }

        .form-section h3 {
          color: #333;
          margin-bottom: 20px;
          padding-bottom: 10px;
          border-bottom: 2px solid #f0f0f0;
        }

        .form-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 20px;
        }

        .form-group {
          display: flex;
          flex-direction: column;
        }

        .form-group label {
          margin-bottom: 5px;
          font-weight: 500;
          color: #555;
        }

        .address-textarea {
          padding: 10px;
          border: 1px solid #ddd;
          border-radius: 5px;
          font-size: 14px;
          resize: vertical;
          font-family: inherit;
        }

        .address-textarea:disabled {
          background-color: #f8f9fa;
          cursor: not-allowed;
        }

        .form-actions {
          display: flex;
          gap: 10px;
          justify-content: flex-end;
          margin-top: 20px;
          padding-top: 20px;
          border-top: 1px solid #eee;
        }

        .account-details {
          display: flex;
          flex-direction: column;
          gap: 15px;
        }

        .detail-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 10px 0;
          border-bottom: 1px solid #f0f0f0;
        }

        .detail-item:last-child {
          border-bottom: none;
        }

        .label {
          font-weight: 500;
          color: #555;
        }

        .value {
          color: #333;
        }

        .status-active {
          color: #28a745;
          font-weight: 500;
        }

        @media (max-width: 768px) {
          .page-header {
            flex-direction: column;
            gap: 15px;
            text-align: center;
          }

          .form-grid {
            grid-template-columns: 1fr;
          }

          .profile-content {
            gap: 20px;
          }

          .detail-item {
            flex-direction: column;
            align-items: flex-start;
            gap: 5px;
          }
        }
      `}</style>
    </div>
  );
};

export default CitizenProfile;

