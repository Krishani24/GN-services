import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Modal from '../../components/common/Modal';
import Input from '../../components/common/Input';

const DocumentReview = () => {
  const { user } = useAuth();
  const { handleError } = useApp();

  const [documents, setDocuments] = useState([]);
  const [filteredDocuments, setFilteredDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState('pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');

  useEffect(() => {
    fetchDocuments();
  }, []);

  useEffect(() => {
    filterDocuments();
  }, [documents, filter, searchTerm]);

  const fetchDocuments = async () => {
    try {
      setLoading(true);
      // In a real app, fetch from API
      const mockDocuments = [
        {
          id: 1,
          citizenName: 'John Doe',
          citizenId: 'CIT001',
          type: 'Birth Certificate',
          submittedAt: '2024-01-15T10:30:00Z',
          status: 'pending',
          documents: [
            { name: 'ID Card', url: '/uploads/documents/id_card_001.pdf', verified: false },
            { name: 'Birth Certificate Application', url: '/uploads/documents/birth_app_001.pdf', verified: false },
            { name: 'Medical Certificate', url: '/uploads/documents/medical_cert_001.pdf', verified: false },
          ],
          notes: 'First time applicant',
          reviewHistory: [],
        },
        {
          id: 2,
          citizenName: 'Jane Smith',
          citizenId: 'CIT002',
          type: 'Property Deed',
          submittedAt: '2024-01-14T14:20:00Z',
          status: 'under_review',
          documents: [
            { name: 'Property Documents', url: '/uploads/documents/property_docs_002.pdf', verified: true },
            { name: 'ID Card', url: '/uploads/documents/id_card_002.pdf', verified: true },
            { name: 'Tax Certificate', url: '/uploads/documents/tax_cert_002.pdf', verified: false },
          ],
          notes: 'Urgent property transfer',
          reviewHistory: [
            {
              reviewer: 'GN Officer A',
              action: 'approved',
              timestamp: '2024-01-14T15:30:00Z',
              notes: 'Property documents verified',
            },
          ],
        },
        {
          id: 3,
          citizenName: 'Bob Johnson',
          citizenId: 'CIT003',
          type: 'Marriage Certificate',
          submittedAt: '2024-01-13T09:15:00Z',
          status: 'approved',
          documents: [
            { name: 'ID Cards', url: '/uploads/documents/id_cards_003.pdf', verified: true },
            { name: 'Marriage Application', url: '/uploads/documents/marriage_app_003.pdf', verified: true },
          ],
          notes: 'Completed successfully',
          reviewHistory: [
            {
              reviewer: 'GN Officer B',
              action: 'approved',
              timestamp: '2024-01-13T10:45:00Z',
              notes: 'All documents verified',
            },
          ],
        },
      ];
      setDocuments(mockDocuments);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  };

  const filterDocuments = () => {
    let filtered = documents;

    // Filter by status
    if (filter !== 'all') {
      filtered = filtered.filter(doc => doc.status === filter);
    }

    // Filter by search term
    if (searchTerm) {
      filtered = filtered.filter(doc =>
        doc.citizenName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        doc.type.toLowerCase().includes(searchTerm.toLowerCase()) ||
        doc.citizenId.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    setFilteredDocuments(filtered);
  };

  const handleViewDocument = (document) => {
    setSelectedDocument(document);
    setReviewNotes('');
    setShowModal(true);
  };

  const handleDocumentAction = async (documentId, action, notes = '') => {
    try {
      // In a real app, make API call
      const newReviewEntry = {
        reviewer: user?.email || 'GN Officer',
        action,
        timestamp: new Date().toISOString(),
        notes,
      };

      setDocuments(prev =>
        prev.map(doc =>
          doc.id === documentId
            ? {
                ...doc,
                status: action === 'approve' ? 'approved' : 'rejected',
                reviewHistory: [...doc.reviewHistory, newReviewEntry],
              }
            : doc
        )
      );

      setShowModal(false);
      setSelectedDocument(null);
      setReviewNotes('');
    } catch (error) {
      handleError(error);
    }
  };

  const handleVerifyDocument = (documentId, docIndex) => {
    setDocuments(prev =>
      prev.map(doc =>
        doc.id === documentId
          ? {
              ...doc,
              documents: doc.documents.map((d, i) =>
                i === docIndex ? { ...d, verified: !d.verified } : d
              ),
            }
          : doc
      )
    );
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending': return '#ffc107';
      case 'under_review': return '#007bff';
      case 'approved': return '#28a745';
      case 'rejected': return '#dc3545';
      default: return '#6c757d';
    }
  };

  const getTimeAgo = (timestamp) => {
    const now = new Date();
    const time = new Date(timestamp);
    const diffInHours = Math.floor((now - time) / (1000 * 60 * 60));

    if (diffInHours < 1) return 'Less than 1 hour ago';
    if (diffInHours < 24) return `${diffInHours} hours ago`;
    const diffInDays = Math.floor(diffInHours / 24);
    return `${diffInDays} days ago`;
  };

  if (loading) {
    return <div className="loading">Loading documents...</div>;
  }

  return (
    <div className="document-review">
      <div className="page-header">
        <h1>Document Review</h1>
        <p>Review and verify citizen documents</p>
      </div>

      {/* Filters */}
      <Card className="filters-card">
        <div className="filters">
          <div className="filter-group">
            <label>Status:</label>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="filter-select"
            >
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="under_review">Under Review</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div className="filter-group">
            <label>Search:</label>
            <Input
              type="text"
              placeholder="Search by name, type, or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input"
            />
          </div>
        </div>
      </Card>

      {/* Documents List */}
      <div className="documents-grid">
        {filteredDocuments.length === 0 ? (
          <Card>
            <p className="no-documents">No documents found</p>
          </Card>
        ) : (
          filteredDocuments.map((document) => (
            <Card key={document.id} className="document-card">
              <div className="document-header">
                <div className="document-info">
                  <h3>{document.citizenName}</h3>
                  <p className="citizen-id">{document.citizenId}</p>
                  <p className="document-type">{document.type}</p>
                </div>
                <div className="document-status">
                  <span
                    className="status-badge"
                    style={{ background: getStatusColor(document.status) }}
                  >
                    {document.status.replace('_', ' ').toUpperCase()}
                  </span>
                </div>
              </div>

              <div className="document-details">
                <p className="submitted-at">
                  Submitted {getTimeAgo(document.submittedAt)}
                </p>
                <p className="document-count">
                  {document.documents.length} document{document.documents.length !== 1 ? 's' : ''}
                </p>
                {document.notes && (
                  <p className="notes">Notes: {document.notes}</p>
                )}
              </div>

              <div className="document-actions">
                <Button size="small" onClick={() => handleViewDocument(document)}>
                  Review Documents
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Document Review Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Document Review"
        size="large"
      >
        {selectedDocument && (
          <div className="document-review-modal">
            <div className="review-header">
              <h3>{selectedDocument.citizenName} - {selectedDocument.type}</h3>
              <p>Citizen ID: {selectedDocument.citizenId}</p>
            </div>

            <div className="documents-list">
              <h4>Submitted Documents</h4>
              {selectedDocument.documents.map((doc, index) => (
                <div key={index} className="document-item">
                  <div className="document-info">
                    <span className="document-name">{doc.name}</span>
                    <div className="document-actions">
                      <Button
                        size="small"
                        variant="secondary"
                        onClick={() => window.open(doc.url, '_blank')}
                      >
                        View
                      </Button>
                      <Button
                        size="small"
                        variant={doc.verified ? 'success' : 'outline'}
                        onClick={() => handleVerifyDocument(selectedDocument.id, index)}
                      >
                        {doc.verified ? 'Verified' : 'Verify'}
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {selectedDocument.reviewHistory.length > 0 && (
              <div className="review-history">
                <h4>Review History</h4>
                {selectedDocument.reviewHistory.map((review, index) => (
                  <div key={index} className="review-entry">
                    <div className="review-info">
                      <span className="reviewer">{review.reviewer}</span>
                      <span className="action">{review.action}</span>
                      <span className="timestamp">
                        {new Date(review.timestamp).toLocaleString()}
                      </span>
                    </div>
                    {review.notes && (
                      <p className="review-notes">{review.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="review-actions">
              <div className="notes-section">
                <label htmlFor="review-notes">Review Notes:</label>
                <textarea
                  id="review-notes"
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Add notes about this review..."
                  rows={3}
                />
              </div>

              <div className="action-buttons">
                <Button
                  variant="success"
                  onClick={() => handleDocumentAction(selectedDocument.id, 'approve', reviewNotes)}
                >
                  Approve Documents
                </Button>
                <Button
                  variant="danger"
                  onClick={() => handleDocumentAction(selectedDocument.id, 'reject', reviewNotes)}
                >
                  Reject Documents
                </Button>
                <Button variant="secondary" onClick={() => setShowModal(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <style jsx>{`
        .document-review {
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

        .filters-card {
          margin-bottom: 20px;
        }

        .filters {
          display: flex;
          gap: 20px;
          align-items: center;
        }

        .filter-group {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .filter-group label {
          font-weight: bold;
          color: #333;
        }

        .filter-select, .search-input {
          padding: 8px 12px;
          border: 1px solid #ddd;
          border-radius: 4px;
          font-size: 14px;
        }

        .filter-select {
          min-width: 120px;
        }

        .search-input {
          min-width: 250px;
        }

        .documents-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
          gap: 20px;
        }

        .document-card {
          height: fit-content;
        }

        .document-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 15px;
        }

        .document-info h3 {
          margin: 0 0 5px 0;
          color: #333;
        }

        .citizen-id {
          color: #666;
          font-size: 14px;
          margin: 0 0 5px 0;
        }

        .document-type {
          color: #007bff;
          font-weight: bold;
          margin: 0;
        }

        .status-badge {
          color: white;
          padding: 4px 8px;
          border-radius: 4px;
          font-size: 12px;
          font-weight: bold;
        }

        .document-details {
          margin-bottom: 15px;
        }

        .submitted-at, .document-count, .notes {
          margin: 5px 0;
          font-size: 14px;
          color: #666;
        }

        .no-documents {
          text-align: center;
          color: #666;
          padding: 40px;
        }

        .document-review-modal {
          max-width: 800px;
        }

        .review-header {
          margin-bottom: 20px;
          padding-bottom: 15px;
          border-bottom: 1px solid #eee;
        }

        .review-header h3 {
          margin: 0 0 5px 0;
          color: #333;
        }

        .review-header p {
          margin: 0;
          color: #666;
        }

        .documents-list {
          margin-bottom: 20px;
        }

        .documents-list h4 {
          margin: 0 0 15px 0;
          color: #333;
        }

        .document-item {
          padding: 15px;
          border: 1px solid #eee;
          border-radius: 8px;
          margin-bottom: 10px;
          background: #f9f9f9;
        }

        .document-info {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .document-name {
          font-weight: bold;
          color: #333;
        }

        .document-actions {
          display: flex;
          gap: 10px;
        }

        .review-history {
          margin-bottom: 20px;
        }

        .review-history h4 {
          margin: 0 0 15px 0;
          color: #333;
        }

        .review-entry {
          padding: 10px;
          border-left: 3px solid #007bff;
          background: #f8f9fa;
          margin-bottom: 10px;
        }

        .review-info {
          display: flex;
          gap: 15px;
          margin-bottom: 5px;
        }

        .reviewer {
          font-weight: bold;
          color: #333;
        }

        .action {
          color: #007bff;
          font-weight: bold;
        }

        .timestamp {
          color: #666;
          font-size: 12px;
        }

        .review-notes {
          margin: 5px 0 0 0;
          color: #666;
          font-style: italic;
        }

        .review-actions {
          border-top: 1px solid #eee;
          padding-top: 20px;
        }

        .notes-section {
          margin-bottom: 20px;
        }

        .notes-section label {
          display: block;
          margin-bottom: 5px;
          font-weight: bold;
          color: #333;
        }

        .notes-section textarea {
          width: 100%;
          padding: 10px;
          border: 1px solid #ddd;
          border-radius: 4px;
          font-family: inherit;
          resize: vertical;
        }

        .action-buttons {
          display: flex;
          gap: 10px;
          justify-content: flex-end;
        }

        @media (max-width: 768px) {
          .filters {
            flex-direction: column;
            align-items: stretch;
          }

          .filter-group {
            justify-content: space-between;
          }

          .search-input {
            min-width: auto;
          }

          .documents-grid {
            grid-template-columns: 1fr;
          }

          .document-header {
            flex-direction: column;
            gap: 10px;
          }

          .document-info {
            display: flex;
            justify-content: space-between;
            align-items: center;
          }

          .action-buttons {
            flex-direction: column;
          }

          .document-info {
            flex-direction: column;
            align-items: flex-start;
            gap: 5px;
          }
        }
      `}</style>
    </div>
  );
};

export default DocumentReview;
