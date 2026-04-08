import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { documentAPI } from '../../services/api';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Table from '../../components/common/Table';
import Modal from '../../components/common/Modal';
import { formatDate } from '../../utils/formatDate';
import { DOCUMENT_TYPES, DOCUMENT_STATUS } from '../../constants';

const MyDocuments = () => {
  const { user } = useAuth();
  const { handleError, handleSuccess } = useApp();

  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadForm, setUploadForm] = useState({
    type: '',
    description: '',
  });
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    fetchDocuments();
  }, []);

  const fetchDocuments = async () => {
    try {
      setLoading(true);
      const response = await documentAPI.getAllDocuments();
      setDocuments(response.documents || []);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      // Validate file size (5MB limit)
      if (file.size > 5 * 1024 * 1024) {
        handleError(new Error('File size must be less than 5MB'));
        return;
      }

      // Validate file type
      const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
      if (!allowedTypes.includes(file.type)) {
        handleError(new Error('Only PDF and image files are allowed'));
        return;
      }

      setSelectedFile(file);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile || !uploadForm.type) {
      handleError(new Error('Please select a file and document type'));
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('type', uploadForm.type);
      formData.append('description', uploadForm.description);
      formData.append('citizenId', user.id);

      await documentAPI.uploadDocument(formData);

      handleSuccess('Document uploaded successfully!');
      setShowUploadModal(false);
      setSelectedFile(null);
      setUploadForm({ type: '', description: '' });
      fetchDocuments();
    } catch (error) {
      handleError(error);
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (documentId, fileName) => {
    try {
      const response = await documentAPI.downloadDocument(documentId);
      const url = window.URL.createObjectURL(new Blob([response]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      handleError(error);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case DOCUMENT_STATUS.APPROVED:
        return 'text-success';
      case DOCUMENT_STATUS.REJECTED:
        return 'text-danger';
      case DOCUMENT_STATUS.PENDING:
        return 'text-warning';
      case DOCUMENT_STATUS.UNDER_REVIEW:
        return 'text-info';
      default:
        return 'text-secondary';
    }
  };

  const tableColumns = [
    {
      header: 'Type',
      key: 'type',
      render: (row) => DOCUMENT_TYPES[row.type] || row.type,
    },
    {
      header: 'File Name',
      key: 'fileName',
    },
    {
      header: 'Status',
      key: 'status',
      render: (row) => (
        <span className={getStatusColor(row.status)}>
          {row.status.replace('_', ' ').toUpperCase()}
        </span>
      ),
    },
    {
      header: 'Upload Date',
      key: 'createdAt',
      render: (row) => formatDate(row.createdAt),
    },
    {
      header: 'Actions',
      key: 'actions',
      render: (row) => (
        <div className="action-buttons">
          <Button
            size="small"
            onClick={() => handleDownload(row.id, row.fileName)}
          >
            Download
          </Button>
          {row.status === DOCUMENT_STATUS.REJECTED && (
            <Button
              size="small"
              variant="secondary"
              onClick={() => setShowUploadModal(true)}
            >
              Re-upload
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="my-documents">
      <div className="page-header">
        <h1>My Documents</h1>
        <p>Manage your uploaded documents and track their status</p>
        <Button onClick={() => setShowUploadModal(true)}>
          Upload New Document
        </Button>
      </div>

      <Card>
        <Table
          columns={tableColumns}
          data={documents}
          loading={loading}
          emptyMessage="No documents uploaded yet"
        />
      </Card>

      <Modal
        isOpen={showUploadModal}
        onClose={() => {
          setShowUploadModal(false);
          setSelectedFile(null);
          setUploadForm({ type: '', description: '' });
        }}
        title="Upload Document"
        size="medium"
      >
        <div className="upload-form">
          <div className="form-group">
            <label>Document Type *</label>
            <select
              value={uploadForm.type}
              onChange={(e) => setUploadForm(prev => ({ ...prev, type: e.target.value }))}
              className="form-select"
              required
            >
              <option value="">Select document type</option>
              {Object.entries(DOCUMENT_TYPES).map(([key, value]) => (
                <option key={key} value={key}>{value}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Description</label>
            <textarea
              value={uploadForm.description}
              onChange={(e) => setUploadForm(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Optional description..."
              rows="3"
              className="form-textarea"
            />
          </div>

          <div className="form-group">
            <label>Select File *</label>
            <input
              type="file"
              onChange={handleFileSelect}
              accept=".pdf,.jpg,.jpeg,.png"
              className="file-input"
            />
            {selectedFile && (
              <div className="file-info">
                <p><strong>Selected:</strong> {selectedFile.name}</p>
                <p><strong>Size:</strong> {(selectedFile.size / 1024 / 1024).toFixed(2)} MB</p>
              </div>
            )}
            <small className="file-help">
              Supported formats: PDF, JPG, PNG. Maximum size: 5MB
            </small>
          </div>

          <div className="modal-actions">
            <Button
              variant="secondary"
              onClick={() => {
                setShowUploadModal(false);
                setSelectedFile(null);
                setUploadForm({ type: '', description: '' });
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleUpload}
              loading={uploading}
              disabled={!selectedFile || !uploadForm.type}
            >
              Upload Document
            </Button>
          </div>
        </div>
      </Modal>

      <style jsx>{`
        .my-documents {
          padding: 20px;
        }

        .page-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 30px;
        }

        .page-header h1 {
          color: #333;
          margin-bottom: 5px;
        }

        .page-header p {
          color: #666;
          margin-bottom: 0;
        }

        .action-buttons {
          display: flex;
          gap: 5px;
        }

        .text-success { color: #28a745; }
        .text-danger { color: #dc3545; }
        .text-warning { color: #ffc107; }
        .text-info { color: #17a2b8; }
        .text-secondary { color: #6c757d; }

        .upload-form {
          display: flex;
          flex-direction: column;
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

        .form-select {
          padding: 10px;
          border: 1px solid #ddd;
          border-radius: 5px;
          font-size: 14px;
        }

        .form-textarea {
          padding: 10px;
          border: 1px solid #ddd;
          border-radius: 5px;
          font-size: 14px;
          resize: vertical;
        }

        .file-input {
          padding: 10px;
          border: 1px solid #ddd;
          border-radius: 5px;
          margin-bottom: 10px;
        }

        .file-info {
          background: #f8f9fa;
          padding: 10px;
          border-radius: 5px;
          margin-bottom: 10px;
        }

        .file-info p {
          margin: 5px 0;
          font-size: 14px;
        }

        .file-help {
          color: #666;
          font-size: 12px;
        }

        .modal-actions {
          display: flex;
          gap: 10px;
          justify-content: flex-end;
          margin-top: 20px;
        }
      `}</style>
    </div>
  );
};

export default MyDocuments;
