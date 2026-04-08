import React, { useState, useEffect } from 'react';
import { appointmentAPI } from '../../services/api';
import socketService from '../../services/socket';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';

const MyAppointments = () => {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAppointments();

    // Connect to socket for real-time updates
    socketService.connect();
    socketService.onAppointmentUpdate(handleAppointmentUpdate);

    return () => {
      socketService.offAppointmentUpdate(handleAppointmentUpdate);
    };
  }, []);

  const fetchAppointments = async () => {
    try {
      const response = await appointmentAPI.getAllAppointments();
      setAppointments(response.data || []);
    } catch (error) {
      console.error('Error fetching appointments:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAppointmentUpdate = (updatedAppointment) => {
    setAppointments(prev =>
      prev.map(apt =>
        apt._id === updatedAppointment._id ? updatedAppointment : apt
      )
    );
  };

  const handleCancelAppointment = async (appointmentId) => {
    if (window.confirm('Are you sure you want to cancel this appointment?')) {
      try {
        await appointmentAPI.cancelAppointment(appointmentId);
        fetchAppointments();
      } catch (error) {
        console.error('Error canceling appointment:', error);
      }
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'confirmed': return '#27ae60';
      case 'pending': return '#f39c12';
      case 'cancelled': return '#e74c3c';
      case 'completed': return '#3498db';
      default: return '#95a5a6';
    }
  };

  if (loading) return <Loader />;

  return (
    <div className="my-appointments">
      <h1>My Appointments</h1>

      <div className="appointments-grid">
        {appointments.length === 0 ? (
          <Card>
            <p>No appointments found. Book your first appointment!</p>
          </Card>
        ) : (
          appointments.map(appointment => (
            <Card key={appointment._id} className="appointment-card">
              <div className="appointment-header">
                <h3>{appointment.serviceType}</h3>
                <span
                  className="status-badge"
                  style={{ backgroundColor: getStatusColor(appointment.status) }}
                >
                  {appointment.status}
                </span>
              </div>

              <div className="appointment-details">
                <p><strong>Date:</strong> {new Date(appointment.date).toLocaleDateString()}</p>
                <p><strong>Time:</strong> {appointment.timeSlot}</p>
                <p><strong>GN Division:</strong> {appointment.gnDivision}</p>
                {appointment.notes && <p><strong>Notes:</strong> {appointment.notes}</p>}
              </div>

              <div className="appointment-actions">
                {appointment.status === 'confirmed' && (
                  <>
                    <Button variant="primary" size="small">
                      Show QR Code
                    </Button>
                    <Button
                      variant="danger"
                      size="small"
                      onClick={() => handleCancelAppointment(appointment._id)}
                    >
                      Cancel
                    </Button>
                  </>
                )}
              </div>
            </Card>
          ))
        )}
      </div>

      <style jsx>{`
        .my-appointments {
          padding: 20px;
        }

        .appointments-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
          gap: 20px;
          margin-top: 20px;
        }

        .appointment-card {
          padding: 20px;
        }

        .appointment-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 15px;
        }

        .appointment-header h3 {
          margin: 0;
          color: #2c3e50;
        }

        .status-badge {
          padding: 4px 12px;
          border-radius: 20px;
          color: white;
          font-size: 0.8rem;
          font-weight: bold;
          text-transform: uppercase;
        }

        .appointment-details p {
          margin: 8px 0;
          color: #555;
        }

        .appointment-actions {
          display: flex;
          gap: 10px;
          margin-top: 15px;
        }
      `}</style>
    </div>
  );
};

export default MyAppointments;
