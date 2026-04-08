import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import StatsCard from '../../components/dashboard/StatsCard';
import Chart from '../../components/dashboard/Chart';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';

const CitizenDashboard = () => {
  const { user } = useAuth();
  const { handleError } = useApp();
  const [stats, setStats] = useState({
    totalAppointments: 0,
    pendingAppointments: 0,
    completedAppointments: 0,
    totalDocuments: 0,
  });
  const [recentAppointments, setRecentAppointments] = useState([]);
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
        totalAppointments: 5,
        pendingAppointments: 2,
        completedAppointments: 3,
        totalDocuments: 8,
      });

      setRecentAppointments([
        {
          id: 1,
          type: 'Birth Certificate',
          date: '2024-01-15',
          status: 'pending',
        },
        {
          id: 2,
          type: 'Property Deed',
          date: '2024-01-10',
          status: 'completed',
        },
      ]);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  };

  const chartData = [
    { label: 'Jan', value: 4 },
    { label: 'Feb', value: 6 },
    { label: 'Mar', value: 8 },
    { label: 'Apr', value: 5 },
    { label: 'May', value: 9 },
    { label: 'Jun', value: 7 },
  ];

  if (loading) {
    return <div className="loading">Loading dashboard...</div>;
  }

  return (
    <div className="citizen-dashboard">
      <div className="dashboard-header">
        <h1>Welcome back, {user?.email}!</h1>
        <p>Manage your appointments and documents</p>
      </div>

      {/* Stats Cards */}
      <div className="stats-grid">
        <StatsCard
          title="Total Appointments"
          value={stats.totalAppointments}
          icon="📅"
          subtitle="All time"
        />
        <StatsCard
          title="Pending Appointments"
          value={stats.pendingAppointments}
          icon="⏳"
          subtitle="Awaiting processing"
        />
        <StatsCard
          title="Completed"
          value={stats.completedAppointments}
          icon="✅"
          subtitle="Successfully processed"
        />
        <StatsCard
          title="Documents"
          value={stats.totalDocuments}
          icon="📄"
          subtitle="Total uploaded"
        />
      </div>

      {/* Charts and Recent Activity */}
      <div className="dashboard-content">
        <div className="chart-section">
          <Chart
            title="Monthly Appointments"
            subtitle="Your appointment activity over time"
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
                      <h4>{appointment.type}</h4>
                      <p>Date: {appointment.date}</p>
                    </div>
                    <div className={`appointment-status ${appointment.status}`}>
                      {appointment.status}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <Button variant="secondary" className="view-all-btn">
              View All Appointments
            </Button>
          </Card>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="quick-actions">
        <Card title="Quick Actions">
          <div className="action-buttons">
            <Button>Book New Appointment</Button>
            <Button variant="secondary">Upload Document</Button>
            <Button variant="secondary">Check Queue Status</Button>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default CitizenDashboard;
