import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import StatsCard from '../../components/dashboard/StatsCard';
import Chart from '../../components/dashboard/Chart';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';

const GNDashboard = () => {
  const { user } = useAuth();
  const { handleError } = useApp();

  const [stats, setStats] = useState({
    totalAppointments: 0,
    pendingAppointments: 0,
    completedToday: 0,
    documentsToReview: 0,
    queueLength: 0,
    servedToday: 0,
  });
  const [recentAppointments, setRecentAppointments] = useState([]);
  const [pendingDocuments, setPendingDocuments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      // In a real app, you'd fetch this data from the API
      // For now, we'll use mock data
      setStats({
        totalAppointments: 25,
        pendingAppointments: 8,
        completedToday: 12,
        documentsToReview: 15,
        queueLength: 5,
        servedToday: 18,
      });

      setRecentAppointments([
        {
          id: 1,
          citizenName: 'John Doe',
          type: 'Birth Certificate',
          time: '10:30 AM',
          status: 'pending',
        },
        {
          id: 2,
          citizenName: 'Jane Smith',
          type: 'Property Deed',
          time: '11:15 AM',
          status: 'in_progress',
        },
        {
          id: 3,
          citizenName: 'Bob Johnson',
          type: 'Marriage Certificate',
          time: '09:45 AM',
          status: 'completed',
        },
      ]);

      setPendingDocuments([
        {
          id: 1,
          citizenName: 'Alice Brown',
          type: 'Identity Card',
          submittedAt: '2 hours ago',
        },
        {
          id: 2,
          citizenName: 'Charlie Wilson',
          type: 'Business License',
          submittedAt: '4 hours ago',
        },
      ]);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  };

  const chartData = [
    { label: 'Mon', value: 15 },
    { label: 'Tue', value: 22 },
    { label: 'Wed', value: 18 },
    { label: 'Thu', value: 25 },
    { label: 'Fri', value: 20 },
    { label: 'Sat', value: 8 },
    { label: 'Sun', value: 2 },
  ];

  if (loading) {
    return <div className="loading">Loading dashboard...</div>;
  }

  return (
    <div className="gn-dashboard">
      <div className="dashboard-header">
        <h1>Welcome back, {user?.email}!</h1>
        <p>Manage appointments, documents, and citizen services</p>
      </div>

      {/* Stats Cards */}
      <div className="stats-grid">
        <StatsCard
          title="Today's Appointments"
          value={stats.totalAppointments}
          icon="📅"
          subtitle={`${stats.pendingAppointments} pending`}
        />
        <StatsCard
          title="Completed Today"
          value={stats.completedToday}
          icon="✅"
          subtitle={`${stats.servedToday} citizens served`}
        />
        <StatsCard
          title="Documents to Review"
          value={stats.documentsToReview}
          icon="📄"
          subtitle="Pending verification"
        />
        <StatsCard
          title="Current Queue"
          value={stats.queueLength}
          icon="⏳"
          subtitle="Citizens waiting"
        />
      </div>

      {/* Charts and Recent Activity */}
      <div className="dashboard-content">
        <div className="chart-section">
          <Chart
            title="Weekly Appointments"
            subtitle="Appointment volume over the past week"
            data={chartData}
            type="bar"
          />
        </div>

        <div className="recent-activity">
          <Card title="Recent Appointments">
            {recentAppointments.length === 0 ? (
              <p>No recent appointments</p>
            ) : (
              <div className="appointment-list">
                {recentAppointments.map((appointment) => (
                  <div key={appointment.id} className="appointment-item">
                    <div className="appointment-info">
                      <h4>{appointment.citizenName}</h4>
                      <p>{appointment.type} - {appointment.time}</p>
                    </div>
                    <div className={`appointment-status ${appointment.status}`}>
                      {appointment.status.replace('_', ' ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <Button variant="secondary" className="view-all-btn">
              View All Appointments
            </Button>
          </Card>

          <Card title="Pending Documents" className="pending-documents">
            {pendingDocuments.length === 0 ? (
              <p>No pending documents</p>
            ) : (
              <div className="document-list">
                {pendingDocuments.map((document) => (
                  <div key={document.id} className="document-item">
                    <div className="document-info">
                      <h4>{document.citizenName}</h4>
                      <p>{document.type}</p>
                      <small>{document.submittedAt}</small>
                    </div>
                    <div className="document-actions">
                      <Button size="small">Review</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <Button variant="secondary" className="view-all-btn">
              View All Documents
            </Button>
          </Card>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="quick-actions">
        <Card title="Quick Actions">
          <div className="action-buttons">
            <Button>Call Next Citizen</Button>
            <Button variant="secondary">Send Broadcast</Button>
            <Button variant="secondary">Generate Report</Button>
            <Button variant="secondary">Update Queue</Button>
          </div>
        </Card>
      </div>

      <style jsx>{`
        .gn-dashboard {
          padding: 20px;
        }

        .dashboard-header {
          margin-bottom: 30px;
        }

        .dashboard-header h1 {
          font-size: 28px;
          margin-bottom: 5px;
          color: #333;
        }

        .dashboard-header p {
          color: #666;
        }

        .stats-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
          gap: 20px;
          margin-bottom: 30px;
        }

        .dashboard-content {
          display: grid;
          grid-template-columns: 2fr 1fr;
          gap: 20px;
          margin-bottom: 30px;
        }

        .chart-section {
          min-height: 300px;
        }

        .recent-activity {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .appointment-list, .document-list {
          margin-bottom: 15px;
        }

        .appointment-item, .document-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 15px;
          border: 1px solid #eee;
          border-radius: 8px;
          margin-bottom: 10px;
          background: white;
        }

        .appointment-info h4, .document-info h4 {
          margin: 0 0 5px 0;
          color: #333;
        }

        .appointment-info p, .document-info p {
          margin: 0 0 5px 0;
          color: #666;
        }

        .appointment-status {
          padding: 4px 8px;
          border-radius: 4px;
          font-size: 12px;
          font-weight: bold;
          text-transform: uppercase;
        }

        .appointment-status.pending {
          background: #ffc107;
          color: #212529;
        }

        .appointment-status.in_progress {
          background: #007bff;
          color: white;
        }

        .appointment-status.completed {
          background: #28a745;
          color: white;
        }

        .document-actions {
          display: flex;
          gap: 5px;
        }

        .view-all-btn {
          width: 100%;
        }

        .quick-actions {
          margin-bottom: 30px;
        }

        .action-buttons {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
          gap: 10px;
        }

        @media (max-width: 768px) {
          .dashboard-content {
            grid-template-columns: 1fr;
          }

          .action-buttons {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
};

export default GNDashboard;
