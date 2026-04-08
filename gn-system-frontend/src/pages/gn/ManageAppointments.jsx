import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Table from '../../components/common/Table';
import Modal from '../../components/common/Modal';
import Input from '../../components/common/Input';

const ManageAppointments = () => {
  const { user } = useAuth();
  const { handleError } = useApp();

  const [appointments, setAppointments] = useState([]);
  const [filteredAppointments, setFilteredAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchAppointments();
  }, []);

  useEffect(() => {
    filterAppointments();
  }, [appointments, filter, searchTerm]);

  const fetchAppointments = async () => {
    try {
      setLoading(true);
      // In a real app, fetch from API
      const mockAppointments = [
        {
          id: 1,
          citizenName: 'John Doe',
          citizenId: 'CIT001',
          type: 'Birth Certificate',
          date: '2024-01-15',
          time: '10:30 AM',
          status: 'pending',
          priority: 'normal',
          documents: ['ID Card', 'Birth Certificate Application'],
          notes: 'First time applicant',
        },
        {
          id: 2,
          citizenName: 'Jane Smith',
          citizenId: 'CIT002',
          type: 'Property Deed',
          date: '2024-01-15',
          time: '11:15 AM',
          status: 'in_progress',
          priority: 'high',
          documents: ['Property Documents', 'ID Card'],
          notes: 'Urgent property transfer',
        },
        {
          id: 3,
          citizenName: 'Bob Johnson',
          citizenId: 'CIT003',
          type: 'Marriage Certificate',
          date: '2024-01-14',
          time: '09:45 AM',
          status: 'completed',
          priority: 'normal',
          documents: ['ID Cards', 'Marriage Application'],
          notes: 'Completed successfully',
        },
      ];
      setAppointments(mockAppointments);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  };

  const filterAppointments = () => {
    let filtered = appointments;

    // Filter by status
    if (filter !== 'all') {
      filtered = filtered.filter(apt => apt.status === filter);
    }

    // Filter by search term
    if (searchTerm) {
      filtered = filtered.filter(apt =>
        apt.citizenName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        apt.type.toLowerCase().includes(searchTerm.toLowerCase()) ||
        apt.citizenId.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    setFilteredAppointments(filtered);
  };

  const handleStatusChange = async (appointmentId, newStatus) => {
    try {
      // In a real app, make API call
      setAppointments(prev =>
        prev.map(apt =>
          apt.id === appointmentId ? { ...apt, status: newStatus } : apt
        )
      );
    } catch (error) {
      handleError(error);
    }
  };

  const handleViewDetails = (appointment) => {
    setSelectedAppointment(appointment);
    setShowModal(true);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending': return '#ffc107';
      case 'in_progress': return '#007bff';
      case 'completed': return '#28a745';
      case 'cancelled': return '#dc3545';
      default: return '#6c757d';
    }
  };

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'high': return '#dc3545';
      case 'normal': return '#ffc107';
      case 'low': return '#28a745';
      default: return '#6c757d';
    }
  };

  const columns = [
    {
      key: 'citizenName',
      header: 'Citizen',
      render: (value, row) => (
        <div>
          <div style={{ fontWeight: 'bold' }}>{value}</div>
          <div style={{ fontSize: '12px', color: '#666' }}>{row.citizenId}</div>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Service Type',
    },
    {
      key: 'date',
      header: 'Date',
      render: (value) => new Date(value).toLocaleDateString(),
    },
    {
      key: 'time',
      header: 'Time',
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (value) => (
        <span style={{
          background: getPriorityColor(value),
          color: 'white',
          padding: '2px 6px',
          borderRadius: '4px',
          fontSize: '12px',
          fontWeight: 'bold',
        }}>
          {value.toUpperCase()}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (value) => (
        <span style={{
          background: getStatusColor(value),
          color: 'white',
          padding: '2px 6px',
          borderRadius: '4px',
          fontSize: '12px',
          fontWeight: 'bold',
        }}>
          {value.replace('_', ' ').toUpperCase()}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (value, row) => (
        <div style={{ display: 'flex', gap: '5px' }}>
          <Button size="small" onClick={() => handleViewDetails(row)}>
            View
          </Button>
          {row.status === 'pending' && (
            <Button
              size="small"
              variant="secondary"
              onClick={() => handleStatusChange(row.id, 'in_progress')}
            >
              Start
            </Button>
          )}
          {row.status === 'in_progress' && (
            <Button
              size="small"
              variant="success"
              onClick={() => handleStatusChange(row.id, 'completed')}
            >
              Complete
            </Button>
          )}
        </div>
      ),
    },
  ];

  if (loading) {
    return <div className="loading">Loading appointments...</div>;
  }

  return (
    <div className="manage-appointments">
      <div className="page-header">
        <h1>Manage Appointments</h1>
        <p>View and manage citizen appointments</p>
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
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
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

      {/* Appointments Table */}
      <Card title={`Appointments (${filteredAppointments.length})`}>
        <Table
          columns={columns}
          data={filteredAppointments}
          emptyMessage="No appointments found"
        />
      </Card>

      {/* Appointment Details Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Appointment Details"
      >
        {selectedAppointment && (
          <div className="appointment-details">
            <div className="detail-section">
              <h3>Citizen Information</h3>
              <p><strong>Name:</strong> {selectedAppointment.citizenName}</p>
              <p><strong>ID:</strong> {selectedAppointment.citizenId}</p>
            </div>

            <div className="detail-section">
              <h3>Appointment Information</h3>
              <p><strong>Type:</strong> {selectedAppointment.type}</p>
              <p><strong>Date:</strong> {new Date(selectedAppointment.date).toLocaleDateString()}</p>
              <p><strong>Time:</strong> {selectedAppointment.time}</p>
              <p><strong>Priority:</strong> {selectedAppointment.priority}</p>
              <p><strong>Status:</strong> {selectedAppointment.status.replace('_', ' ')}</p>
            </div>

            <div className="detail-section">
              <h3>Documents</h3>
              <ul>
                {selectedAppointment.documents.map((doc, index) => (
                  <li key={index}>{doc}</li>
                ))}
              </ul>
            </div>

            {selectedAppointment.notes && (
              <div className="detail-section">
                <h3>Notes</h3>
                <p>{selectedAppointment.notes}</p>
              </div>
            )}

            <div className="modal-actions">
              {selectedAppointment.status === 'pending' && (
                <Button onClick={() => {
                  handleStatusChange(selectedAppointment.id, 'in_progress');
                  setShowModal(false);
                }}>
                  Start Appointment
                </Button>
              )}
              {selectedAppointment.status === 'in_progress' && (
                <Button
                  variant="success"
                  onClick={() => {
                    handleStatusChange(selectedAppointment.id, 'completed');
                    setShowModal(false);
                  }}
                >
                  Mark as Completed
                </Button>
              )}
              <Button variant="secondary" onClick={() => setShowModal(false)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <style jsx>{`
        .manage-appointments {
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

        .appointment-details {
          max-width: 500px;
        }

        .detail-section {
          margin-bottom: 20px;
          padding-bottom: 15px;
          border-bottom: 1px solid #eee;
        }

        .detail-section h3 {
          margin: 0 0 10px 0;
          color: #333;
          font-size: 16px;
        }

        .detail-section p {
          margin: 5px 0;
          color: #666;
        }

        .detail-section ul {
          margin: 10px 0;
          padding-left: 20px;
        }

        .detail-section li {
          margin: 5px 0;
          color: #666;
        }

        .modal-actions {
          display: flex;
          gap: 10px;
          justify-content: flex-end;
          margin-top: 20px;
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

          .modal-actions {
            flex-direction: column;
          }
        }
      `}</style>
    </div>
  );
};

export default ManageAppointments;
