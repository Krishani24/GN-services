import React, { useState } from 'react';
import { broadcastAPI } from '../../services/api';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import Loader from '../../components/common/Loader';

const GNBroadcast = () => {
  const [formData, setFormData] = useState({
    title: '',
    message: '',
    priority: 'normal',
    targetAudience: 'all', // all, citizens, specific-division
    divisionId: '',
    expiresIn: '24', // hours
  });
  const [attachments, setAttachments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [recentBroadcasts, setRecentBroadcasts] = useState([]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: '',
      }));
    }
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    setAttachments(prev => [...prev, ...files]);
  };

  const removeAttachment = (index) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.title.trim()) {
      newErrors.title = 'Title is required';
    }

    if (!formData.message.trim()) {
      newErrors.message = 'Message is required';
    }

    if (formData.targetAudience === 'specific-division' && !formData.divisionId) {
      newErrors.divisionId = 'Division ID is required for specific audience';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setLoading(true);

    try {
      const broadcastData = {
        ...formData,
        attachments: attachments.map(file => ({
          name: file.name,
          type: file.type,
          size: file.size,
        })),
        expiresAt: new Date(Date.now() + parseInt(formData.expiresIn) * 60 * 60 * 1000),
      };

      // In a real implementation, you'd upload attachments first
      // For now, we'll just send the broadcast data
      const response = await broadcastAPI.sendBroadcast(broadcastData);

      // Add to recent broadcasts
      setRecentBroadcasts(prev => [response.data, ...prev.slice(0, 4)]);

      // Reset form
      setFormData({
        title: '',
        message: '',
        priority: 'normal',
        targetAudience: 'all',
        divisionId: '',
        expiresIn: '24',
      });
      setAttachments([]);

      alert('Broadcast sent successfully!');
    } catch (error) {
      console.error('Error sending broadcast:', error);
      alert('Failed to send broadcast. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'high': return '#e74c3c';
      case 'medium': return '#f39c12';
      case 'low': return '#27ae60';
      default: return '#3498db';
    }
  };

  return (
    <div className="gn-broadcast">
      <h1>Send Broadcast Message</h1>

      <div className="broadcast-container">
        <Card className="broadcast-form-card">
          <h2>Create New Broadcast</h2>

          <form onSubmit={handleSubmit} className="broadcast-form">
            <div className="form-row">
              <div className="form-group">
                <Input
                  label="Broadcast Title *"
                  type="text"
                  name="title"
                  value={formData.title}
                  onChange={handleInputChange}
                  error={errors.title}
                  placeholder="Enter broadcast title"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="priority">Priority Level</label>
                <select
                  id="priority"
                  name="priority"
                  value={formData.priority}
                  onChange={handleInputChange}
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="message">Message *</label>
              <textarea
                id="message"
                name="message"
                value={formData.message}
                onChange={handleInputChange}
                placeholder="Enter your broadcast message..."
                rows="6"
                className={errors.message ? 'error' : ''}
                required
              />
              {errors.message && <span className="error-text">{errors.message}</span>}
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="targetAudience">Target Audience</label>
                <select
                  id="targetAudience"
                  name="targetAudience"
                  value={formData.targetAudience}
                  onChange={handleInputChange}
                >
                  <option value="all">All Citizens</option>
                  <option value="citizens">All Registered Citizens</option>
                  <option value="specific-division">Specific Division</option>
                </select>
              </div>

              {formData.targetAudience === 'specific-division' && (
                <div className="form-group">
                  <Input
                    label="Division ID *"
                    type="text"
                    name="divisionId"
                    value={formData.divisionId}
                    onChange={handleInputChange}
                    error={errors.divisionId}
                    placeholder="Enter division ID"
                    required
                  />
                </div>
              )}

              <div className="form-group">
                <label htmlFor="expiresIn">Expires In (hours)</label>
                <select
                  id="expiresIn"
                  name="expiresIn"
                  value={formData.expiresIn}
                  onChange={handleInputChange}
                >
                  <option value="1">1 hour</option>
                  <option value="6">6 hours</option>
                  <option value="12">12 hours</option>
                  <option value="24">24 hours</option>
                  <option value="48">48 hours</option>
                  <option value="168">1 week</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="attachments">Attachments (optional)</label>
              <input
                type="file"
                id="attachments"
                multiple
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                onChange={handleFileChange}
              />
              <small>Supported formats: PDF, DOC, DOCX, JPG, PNG. Max 10MB total</small>
            </div>

            {attachments.length > 0 && (
              <div className="attachments-list">
                <h4>Attached Files:</h4>
                {attachments.map((file, index) => (
                  <div key={index} className="attachment-item">
                    <span>{file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
                    <Button
                      variant="danger"
                      size="small"
                      onClick={() => removeAttachment(index)}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <div className="form-actions">
              <Button type="submit" variant="primary" disabled={loading}>
                {loading ? 'Sending...' : 'Send Broadcast'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setFormData({
                    title: '',
                    message: '',
                    priority: 'normal',
                    targetAudience: 'all',
                    divisionId: '',
                    expiresIn: '24',
                  });
                  setAttachments([]);
                  setErrors({});
                }}
              >
                Clear Form
              </Button>
            </div>
          </form>
        </Card>

        {recentBroadcasts.length > 0 && (
          <Card className="recent-broadcasts-card">
            <h2>Recent Broadcasts</h2>
            <div className="recent-broadcasts">
              {recentBroadcasts.map((broadcast, index) => (
                <div key={index} className="recent-broadcast-item">
                  <div className="broadcast-header">
                    <h4>{broadcast.title}</h4>
                    <span
                      className="priority-badge"
                      style={{ backgroundColor: getPriorityColor(broadcast.priority) }}
                    >
                      {broadcast.priority}
                    </span>
                  </div>
                  <p>{broadcast.message.substring(0, 100)}...</p>
                  <small>Sent {new Date(broadcast.createdAt).toLocaleString()}</small>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      <style jsx>{`
        .gn-broadcast {
          padding: 20px;
          max-width: 1000px;
          margin: 0 auto;
        }

        .broadcast-container {
          display: flex;
          flex-direction: column;
          gap: 30px;
          margin-top: 20px;
        }

        .broadcast-form-card, .recent-broadcasts-card {
          padding: 30px;
        }

        .broadcast-form-card h2, .recent-broadcasts-card h2 {
          color: #2c3e50;
          margin-bottom: 20px;
        }

        .broadcast-form {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .form-row {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 20px;
        }

        .form-group {
          display: flex;
          flex-direction: column;
        }

        .form-group label {
          margin-bottom: 5px;
          font-weight: 500;
          color: #2c3e50;
        }

        .form-group select,
        .form-group textarea {
          padding: 10px;
          border: 1px solid #ddd;
          border-radius: 4px;
          font-size: 1rem;
        }

        .form-group select.error,
        .form-group textarea.error {
          border-color: #e74c3c;
        }

        .error-text {
          color: #e74c3c;
          font-size: 0.8rem;
          margin-top: 5px;
        }

        .attachments-list {
          background-color: #f8f9fa;
          padding: 15px;
          border-radius: 4px;
        }

        .attachments-list h4 {
          margin: 0 0 10px 0;
          color: #2c3e50;
        }

        .attachment-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 8px 0;
          border-bottom: 1px solid #dee2e6;
        }

        .attachment-item:last-child {
          border-bottom: none;
        }

        .form-actions {
          display: flex;
          gap: 15px;
          justify-content: center;
          margin-top: 10px;
          flex-wrap: wrap;
        }

        .recent-broadcasts {
          margin-top: 20px;
        }

        .recent-broadcast-item {
          padding: 15px;
          border: 1px solid #ddd;
          border-radius: 8px;
          margin-bottom: 15px;
        }

        .recent-broadcast-item:last-child {
          margin-bottom: 0;
        }

        .broadcast-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 10px;
        }

        .broadcast-header h4 {
          margin: 0;
          color: #2c3e50;
        }

        .priority-badge {
          padding: 4px 12px;
          border-radius: 20px;
          color: white;
          font-size: 0.8rem;
          font-weight: bold;
          text-transform: uppercase;
        }

        .recent-broadcast-item p {
          margin: 8px 0;
          color: #555;
        }

        .recent-broadcast-item small {
          color: #666;
        }

        @media (max-width: 768px) {
          .form-row {
            grid-template-columns: 1fr;
          }

          .form-actions {
            flex-direction: column;
          }

          .broadcast-header {
            flex-direction: column;
            align-items: flex-start;
            gap: 5px;
          }

          .attachment-item {
            flex-direction: column;
            align-items: flex-start;
            gap: 5px;
          }
        }
      `}</style>
    </div>
  );
};

export default GNBroadcast;
