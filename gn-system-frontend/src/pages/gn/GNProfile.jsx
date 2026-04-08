import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import Modal from '../../components/common/Modal';

const GNProfile = () => {
  const { user, updateProfile } = useAuth();
  const { handleError } = useApp();

  const [profile, setProfile] = useState({
    name: '',
    email: '',
    phone: '',
    gnDivision: '',
    employeeId: '',
    department: '',
    joinDate: '',
    specialization: '',
    workingHours: '',
    bio: '',
  });

  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  useEffect(() => {
    if (user) {
      setProfile({
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '',
        gnDivision: user.gnDivision || '',
        employeeId: user.employeeId || '',
        department: user.department || 'GN Office',
        joinDate: user.joinDate || '',
        specialization: user.specialization || '',
        workingHours: user.workingHours || '8:00 AM - 4:30 PM',
        bio: user.bio || '',
      });
    }
  }, [user]);

  const handleInputChange = (field, value) => {
    setProfile(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSaveProfile = async () => {
    try {
      setLoading(true);
      // In a real app, make API call to update profile
      await updateProfile(profile);
      setIsEditing(false);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordChange = async () => {
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      handleError('New passwords do not match');
      return;
    }

    if (passwordData.newPassword.length < 6) {
      handleError('Password must be at least 6 characters long');
      return;
    }

    try {
      setLoading(true);
      // In a real app, make API call to change password
      alert('Password changed successfully');
      setPasswordData({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      });
      setShowPasswordModal(false);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelEdit = () => {
    if (user) {
      setProfile({
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '',
        gnDivision: user.gnDivision || '',
        employeeId: user.employeeId || '',
        department: user.department || 'GN Office',
        joinDate: user.joinDate || '',
        specialization: user.specialization || '',
        workingHours: user.workingHours || '8:00 AM - 4:30 PM',
        bio: user.bio || '',
      });
    }
    setIsEditing(false);
  };

  return (
    <div className="gn-profile">
      <div className="page-header">
        <h1>My Profile</h1>
        <p>Manage your GN officer profile and settings</p>
      </div>

      <div className="profile-content">
        {/* Profile Information */}
        <Card className="profile-card">
          <div className="profile-header">
            <div className="profile-avatar">
              <div className="avatar-placeholder">
                {profile.name ? profile.name.charAt(0).toUpperCase() : 'G'}
              </div>
            </div>
            <div className="profile-info">
              <h2>{profile.name || 'GN Officer'}</h2>
              <p>{profile.gnDivision || 'GN Division'}</p>
              <p className="employee-id">Employee ID: {profile.employeeId || 'N/A'}</p>
            </div>
            <div className="profile-actions">
              {!isEditing ? (
                <Button onClick={() => setIsEditing(true)}>Edit Profile</Button>
              ) : (
                <div className="edit-actions">
                  <Button onClick={handleSaveProfile} disabled={loading}>
                    {loading ? 'Saving...' : 'Save Changes'}
                  </Button>
                  <Button variant="secondary" onClick={handleCancelEdit}>
                    Cancel
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div className="profile-details">
            <div className="detail-section">
              <h3>Personal Information</h3>
              <div className="detail-grid">
                <div className="detail-item">
                  <label>Full Name</label>
                  {isEditing ? (
                    <Input
                      type="text"
                      value={profile.name}
                      onChange={(e) => handleInputChange('name', e.target.value)}
                      placeholder="Enter your full name"
                    />
                  ) : (
                    <span>{profile.name || 'Not provided'}</span>
                  )}
                </div>

                <div className="detail-item">
                  <label>Email</label>
                  {isEditing ? (
                    <Input
                      type="email"
                      value={profile.email}
                      onChange={(e) => handleInputChange('email', e.target.value)}
                      placeholder="Enter your email"
                    />
                  ) : (
                    <span>{profile.email || 'Not provided'}</span>
                  )}
                </div>

                <div className="detail-item">
                  <label>Phone</label>
                  {isEditing ? (
                    <Input
                      type="tel"
                      value={profile.phone}
                      onChange={(e) => handleInputChange('phone', e.target.value)}
                      placeholder="Enter your phone number"
                    />
                  ) : (
                    <span>{profile.phone || 'Not provided'}</span>
                  )}
                </div>

                <div className="detail-item">
                  <label>GN Division</label>
                  {isEditing ? (
                    <Input
                      type="text"
                      value={profile.gnDivision}
                      onChange={(e) => handleInputChange('gnDivision', e.target.value)}
                      placeholder="Enter your GN division"
                    />
                  ) : (
                    <span>{profile.gnDivision || 'Not provided'}</span>
                  )}
                </div>
              </div>
            </div>

            <div className="detail-section">
              <h3>Professional Information</h3>
              <div className="detail-grid">
                <div className="detail-item">
                  <label>Employee ID</label>
                  {isEditing ? (
                    <Input
                      type="text"
                      value={profile.employeeId}
                      onChange={(e) => handleInputChange('employeeId', e.target.value)}
                      placeholder="Enter your employee ID"
                    />
                  ) : (
                    <span>{profile.employeeId || 'Not provided'}</span>
                  )}
                </div>

                <div className="detail-item">
                  <label>Department</label>
                  {isEditing ? (
                    <Input
                      type="text"
                      value={profile.department}
                      onChange={(e) => handleInputChange('department', e.target.value)}
                      placeholder="Enter your department"
                    />
                  ) : (
                    <span>{profile.department || 'GN Office'}</span>
                  )}
                </div>

                <div className="detail-item">
                  <label>Join Date</label>
                  {isEditing ? (
                    <Input
                      type="date"
                      value={profile.joinDate}
                      onChange={(e) => handleInputChange('joinDate', e.target.value)}
                    />
                  ) : (
                    <span>
                      {profile.joinDate
                        ? new Date(profile.joinDate).toLocaleDateString()
                        : 'Not provided'
                      }
                    </span>
                  )}
                </div>

                <div className="detail-item">
                  <label>Specialization</label>
                  {isEditing ? (
                    <Input
                      type="text"
                      value={profile.specialization}
                      onChange={(e) => handleInputChange('specialization', e.target.value)}
                      placeholder="Enter your specialization"
                    />
                  ) : (
                    <span>{profile.specialization || 'Not provided'}</span>
                  )}
                </div>
              </div>
            </div>

            <div className="detail-section">
              <h3>Working Information</h3>
              <div className="detail-grid">
                <div className="detail-item full-width">
                  <label>Working Hours</label>
                  {isEditing ? (
                    <Input
                      type="text"
                      value={profile.workingHours}
                      onChange={(e) => handleInputChange('workingHours', e.target.value)}
                      placeholder="Enter your working hours"
                    />
                  ) : (
                    <span>{profile.workingHours || '8:00 AM - 4:30 PM'}</span>
                  )}
                </div>

                <div className="detail-item full-width">
                  <label>Bio</label>
                  {isEditing ? (
                    <textarea
                      value={profile.bio}
                      onChange={(e) => handleInputChange('bio', e.target.value)}
                      placeholder="Tell us about yourself..."
                      rows={4}
                      className="bio-textarea"
                    />
                  ) : (
                    <span>{profile.bio || 'No bio provided'}</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* Account Settings */}
        <Card title="Account Settings" className="settings-card">
          <div className="settings-section">
            <h3>Security</h3>
            <div className="setting-item">
              <div className="setting-info">
                <h4>Change Password</h4>
                <p>Update your account password</p>
              </div>
              <Button variant="secondary" onClick={() => setShowPasswordModal(true)}>
                Change Password
              </Button>
            </div>
          </div>

          <div className="settings-section">
            <h3>Notifications</h3>
            <div className="setting-item">
              <div className="setting-info">
                <h4>Email Notifications</h4>
                <p>Receive email updates about appointments and documents</p>
              </div>
              <label className="toggle">
                <input type="checkbox" defaultChecked />
                <span className="toggle-slider"></span>
              </label>
            </div>

            <div className="setting-item">
              <div className="setting-info">
                <h4>Queue Alerts</h4>
                <p>Get notified when queue reaches certain thresholds</p>
              </div>
              <label className="toggle">
                <input type="checkbox" defaultChecked />
                <span className="toggle-slider"></span>
              </label>
            </div>
          </div>
        </Card>
      </div>

      {/* Password Change Modal */}
      <Modal
        isOpen={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
        title="Change Password"
      >
        <div className="password-modal">
          <div className="password-form">
            <div className="form-group">
              <label htmlFor="current-password">Current Password</label>
              <Input
                id="current-password"
                type="password"
                value={passwordData.currentPassword}
                onChange={(e) => setPasswordData(prev => ({
                  ...prev,
                  currentPassword: e.target.value,
                }))}
                placeholder="Enter current password"
              />
            </div>

            <div className="form-group">
              <label htmlFor="new-password">New Password</label>
              <Input
                id="new-password"
                type="password"
                value={passwordData.newPassword}
                onChange={(e) => setPasswordData(prev => ({
                  ...prev,
                  newPassword: e.target.value,
                }))}
                placeholder="Enter new password"
              />
            </div>

            <div className="form-group">
              <label htmlFor="confirm-password">Confirm New Password</label>
              <Input
                id="confirm-password"
                type="password"
                value={passwordData.confirmPassword}
                onChange={(e) => setPasswordData(prev => ({
                  ...prev,
                  confirmPassword: e.target.value,
                }))}
                placeholder="Confirm new password"
              />
            </div>
          </div>

          <div className="modal-actions">
            <Button onClick={handlePasswordChange} disabled={loading}>
              {loading ? 'Changing...' : 'Change Password'}
            </Button>
            <Button variant="secondary" onClick={() => setShowPasswordModal(false)}>
              Cancel
            </Button>
          </div>
        </div>
      </Modal>

      <style jsx>{`
        .gn-profile {
          padding: 20px;
        }

        .page-header {
          margin-bottom: 20px;
        }

        .page-header h1 {
          font-size: 28px;
          margin-bottom: 5px;
          color: #333;
        }

        .page-header p {
          color: #666;
        }

        .profile-content {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .profile-card {
          margin-bottom: 20px;
        }

        .profile-header {
          display: flex;
          align-items: center;
          gap: 20px;
          margin-bottom: 30px;
          padding-bottom: 20px;
          border-bottom: 1px solid #eee;
        }

        .profile-avatar {
          flex-shrink: 0;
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
          font-size: 32px;
          font-weight: bold;
        }

        .profile-info h2 {
          margin: 0 0 5px 0;
          color: #333;
        }

        .profile-info p {
          margin: 0 0 5px 0;
          color: #666;
        }

        .employee-id {
          color: #007bff;
          font-weight: bold;
        }

        .profile-actions {
          margin-left: auto;
        }

        .edit-actions {
          display: flex;
          gap: 10px;
        }

        .profile-details {
          display: flex;
          flex-direction: column;
          gap: 30px;
        }

        .detail-section h3 {
          margin: 0 0 20px 0;
          color: #333;
          font-size: 18px;
          border-bottom: 2px solid #007bff;
          padding-bottom: 10px;
        }

        .detail-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
          gap: 20px;
        }

        .detail-item {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }

        .detail-item.full-width {
          grid-column: 1 / -1;
        }

        .detail-item label {
          font-weight: bold;
          color: #333;
          font-size: 14px;
        }

        .detail-item span {
          color: #666;
          padding: 8px 0;
        }

        .bio-textarea {
          width: 100%;
          padding: 10px;
          border: 1px solid #ddd;
          border-radius: 4px;
          font-family: inherit;
          resize: vertical;
          min-height: 100px;
        }

        .settings-card {
          margin-bottom: 20px;
        }

        .settings-section {
          margin-bottom: 30px;
        }

        .settings-section h3 {
          margin: 0 0 15px 0;
          color: #333;
          font-size: 16px;
        }

        .setting-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 15px 0;
          border-bottom: 1px solid #eee;
        }

        .setting-info h4 {
          margin: 0 0 5px 0;
          color: #333;
        }

        .setting-info p {
          margin: 0;
          color: #666;
          font-size: 14px;
        }

        .toggle {
          position: relative;
          display: inline-block;
          width: 50px;
          height: 24px;
        }

        .toggle input {
          opacity: 0;
          width: 0;
          height: 0;
        }

        .toggle-slider {
          position: absolute;
          cursor: pointer;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background-color: #ccc;
          transition: 0.4s;
          border-radius: 24px;
        }

        .toggle-slider:before {
          position: absolute;
          content: '';
          height: 18px;
          width: 18px;
          left: 3px;
          bottom: 3px;
          background-color: white;
          transition: 0.4s;
          border-radius: 50%;
        }

        .toggle input:checked + .toggle-slider {
          background-color: #007bff;
        }

        .toggle input:checked + .toggle-slider:before {
          transform: translateX(26px);
        }

        .password-modal {
          max-width: 400px;
        }

        .password-form {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .form-group {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }

        .form-group label {
          font-weight: bold;
          color: #333;
        }

        .modal-actions {
          display: flex;
          gap: 10px;
          justify-content: flex-end;
          margin-top: 20px;
        }

        @media (max-width: 768px) {
          .profile-header {
            flex-direction: column;
            text-align: center;
            gap: 15px;
          }

          .profile-actions {
            margin-left: 0;
          }

          .edit-actions {
            flex-direction: column;
            width: 100%;
          }

          .detail-grid {
            grid-template-columns: 1fr;
          }

          .setting-item {
            flex-direction: column;
            gap: 10px;
            align-items: flex-start;
          }

          .modal-actions {
            flex-direction: column;
          }
        }
      `}</style>
    </div>
  );
};

export default GNProfile;
