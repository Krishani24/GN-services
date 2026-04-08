import React, { useState } from 'react';
import { documentAPI } from '../../services/api';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import Loader from '../../components/common/Loader';

const DocumentRequest = () => {
  const [formData, setFormData] = useState({
    documentType: '',
    purpose: '',
    urgency: 'normal',
    additionalNotes: '',
  });
  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const documentTypes = [
    'Birth Certificate',
    'Marriage Certificate',
    'Death Certificate',
    'Identity Card',
    'Passport',
    'Driving License',
    'Property Deed',
    'Business License',
    'Other',
  ];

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
    const file = e.target.files[0];
    if (file) {
      // Validate file type and size
      const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'];
      const maxSize = 5 * 1024 * 1024; // 5MB

      if (!allowedTypes.includes(file.type)) {
        setErrors(prev => ({
          ...prev,
          file: 'Please select a valid file type (JPEG, PNG, PDF)',
        }));
        return;
      }

      if (file.size > maxSize) {
        setErrors(prev => ({
          ...prev,
          file: 'File size must be less than 5MB',
        }));
        return;
      }

      setSelectedFile(file);
      setErrors(prev => ({
        ...prev,
        file: '',
      }));
    }
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.documentType) {
      newErrors.documentType = 'Document type is required';
    }

    if (!formData.purpose) {
      newErrors.purpose = 'Purpose is required';
    }

    if (!selectedFile) {
      newErrors.file = 'Please select a file to upload';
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
      const formDataToSend = new FormData();
      formDataToSend.append('documentType', formData.documentType);
      formDataToSend.append('purpose', formData.purpose);
      formDataToSend.append('urgency', formData.urgency);
      formDataToSend.append('additionalNotes', formData.additionalNotes);
      formDataToSend.append('document', selectedFile);

      await documentAPI.uploadDocument(formDataToSend);

      // Reset form
      setFormData({
        documentType: '',
        purpose: '',
        urgency: 'normal',
        additionalNotes: '',
      });
      setSelectedFile(null);

      alert('Document uploaded successfully! It will be reviewed by the GN office.');
    } catch (error) {
      console.error('Error uploading document:', error);
      alert('Failed to upload document. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="document-request">
      <h1>Document Request & Validation</h1>

      <Card className="request-form-card">
        <h2>Upload Document for AI Validation</h2>
        <p>Upload your document and our AI will validate it automatically before GN review.</p>

        <form onSubmit={handleSubmit} className="request-form">
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="documentType">Document Type *</label>
              <select
                id="documentType"
                name="documentType"
                value={formData.documentType}
                onChange={handleInputChange}
                className={errors.documentType ? 'error' : ''}
              >
                <option value="">Select Document Type</option>
                {documentTypes.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
              {errors.documentType && <span className="error-text">{errors.documentType}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="urgency">Urgency Level</label>
              <select
                id="urgency"
                name="urgency"
                value={formData.urgency}
                onChange={handleInputChange}
              >
                <option value="normal">Normal</option>
                <option value="urgent">Urgent</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <Input
              label="Purpose *"
              type="text"
              name="purpose"
              value={formData.purpose}
              onChange={handleInputChange}
              error={errors.purpose}
              placeholder="Why do you need this document?"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="additionalNotes">Additional Notes</label>
            <textarea
              id="additionalNotes"
              name="additionalNotes"
              value={formData.additionalNotes}
              onChange={handleInputChange}
              placeholder="Any additional information..."
              rows="3"
            />
          </div>

          <div className="form-group">
            <label htmlFor="document">Upload Document *</label>
            <input
              type="file"
              id="document"
              accept=".jpg,.jpeg,.png,.pdf"
              onChange={handleFileChange}
              className={errors.file ? 'error' : ''}
            />
            {errors.file && <span className="error-text">{errors.file}</span>}
            <small>Supported formats: JPEG, PNG, PDF. Max size: 5MB</small>
          </div>

          {selectedFile && (
            <div className="file-info">
              <p><strong>Selected file:</strong> {selectedFile.name}</p>
              <p><strong>Size:</strong> {(selectedFile.size / 1024 / 1024).toFixed(2)} MB</p>
            </div>
          )}

          <div className="form-actions">
            <Button type="submit" variant="primary" disabled={loading}>
              {loading ? 'Uploading...' : 'Upload & Validate'}
            </Button>
          </div>
        </form>
      </Card>

      <style jsx>{`
        .document-request {
          padding: 20px;
          max-width: 800px;
          margin: 0 auto;
        }

        .request-form-card {
          padding: 30px;
        }

        .request-form-card h2 {
          color: #2c3e50;
          margin-bottom: 10px;
        }

        .request-form-card > p {
          color: #666;
          margin-bottom: 30px;
        }

        .request-form {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .form-row {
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
        .form-group input[type="file"].error {
          border-color: #e74c3c;
        }

        .error-text {
          color: #e74c3c;
          font-size: 0.8rem;
          margin-top: 5px;
        }

        .file-info {
          background-color: #f8f9fa;
          padding: 15px;
          border-radius: 4px;
          border: 1px solid #dee2e6;
        }

        .file-info p {
          margin: 5px 0;
          font-size: 0.9rem;
        }

        .form-actions {
          margin-top: 10px;
        }

        @media (max-width: 768px) {
          .form-row {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
};

export default DocumentRequest;
