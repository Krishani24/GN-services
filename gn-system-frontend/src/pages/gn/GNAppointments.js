import React, { useState, useEffect } from 'react';
import { gnAPI, appointmentAPI } from '../../services/api';
import socketService from '../../services/socket';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';

const GNAppointments = () => {
  const [appointments, setAppointments] = useState([]);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(null);

  useEffect(() => {
    fetchAppointments();

    // Connect to socket for real-time updates
    socketService.connect();
    socketService.onAppointmentUpdate(handleAppointmentUpdate);

    return () => {
      socketService.offAppointmentUpdate(handleAppointmentUpdate);
    };
  }, [selectedDate]);

  const fetchAppointments = async () => {
    setLoading(true);
    try {
      const response = await gnAPI.getAppointments(selectedDate);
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

  const updateAppointmentStatus = async (appointmentId, status) => {
    setUpdating(appointmentId);
    try {
      await gnAPI.updateAppointmentStatus(appointmentId, status);
      // Update will be handled by socket
    } catch (error) {
      console.error('Error updating appointment status:', error);
    } finally {
      setUpdating(null);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'confirmed': return '#27ae60';
      case 'pending': return '#f39c12';
      case 'cancelled': return '#e74c3c';
      case 'completed': return '#3498db';
      case 'in-progress': return '#9b59b6';
      default: return '#95a5a6';
    }
  };

  const timeSlots = [
    '9:00 AM', '9:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM',
    '12:00 PM', '12:30 PM', '1:00 PM', '1:30 PM', '2:00 PM', '2:30 PM',
    '3:00 PM', '3:30 PM', '4:00 PM', '4:30 PM', '5:00 PM'
  ];

  const getAppointmentsByTimeSlot = (timeSlot) => {
    return appointments.filter(apt => apt.timeSlot === timeSlot);
  };

  if (loading) return <Loader />;

  return (
    <div className="gn-appointments">
      <div className="appointments-header">
        <h1>Daily Appointments Schedule</h1>
        <div className="date-selector">
          <label htmlFor="appointment-date">Select Date:</label>
          <input
            type="date"
            id="appointment-date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            min={new Date().toISOString().split('T')[0]}
          />
        </div>
      </div>

      <div className="schedule-grid">
        {timeSlots.map(timeSlot => {
          const slotAppointments = getAppointmentsByTimeSlot(timeSlot);

          return (
            <div key={timeSlot} className="time-slot">
              <div className="time-header">
                <h3>{timeSlot}</h3>
                {slotAppointments.length > 0 && (
                  <span className="appointment-count">
                    {slotAppointments.length} appointment{slotAppointments.length !== 1 ? 's' : ''}
                  </span>
                )}
              </div>

              <div className="slot-appointments">
                {slotAppointments.length === 0 ? (
                  <div className="empty-slot">
                    <span>No appointments</span>
                  </div>
                ) : (
                  slotAppointments.map(appointment => (
                    <Card key={appointment._id} className="appointment-card">
                      <div className="appointment-info">
                        <h4>{appointment.citizenName}</h4>
                        <p><strong>Service:</strong> {appointment.serviceType}</p>
                        <p><strong>Contact:</strong> {appointment.citizenPhone}</p>
                        {appointment.notes && <p><strong>Notes:</strong> {appointment.notes}</p>}
                      </div>

                      <div className="appointment-status">
                        <span
                          className="status-badge"
                          style={{ backgroundColor: getStatusColor(appointment.status) }}
                        >
                          {appointment.status}
                        </span>
                      </div>

                      <div className="appointment-actions">
                        {appointment.status === 'confirmed' && (
                          <>
                            <Button
                              variant="primary"
                              size="small"
                              onClick={() => updateAppointmentStatus(appointment._id, 'in-progress')}
                              disabled={updating === appointment._id}
                            >
                              Start
                            </Button>
                            <Button
                              variant="success"
                              size="small"
                              onClick={() => updateAppointmentStatus(appointment._id, 'completed')}
                              disabled={updating === appointment._id}
                            >
                              Complete
                            </Button>
                          </>
                        )}

                        {appointment.status === 'in-progress' && (
                          <Button
                            variant="success"
                            size="small"
                            onClick={() => updateAppointmentStatus(appointment._id, 'completed')}
                            disabled={updating === appointment._id}
                          >
                            Complete
                          </Button>
                        )}

                        {appointment.status !== 'cancelled' && appointment.status !== 'completed' && (
                          <Button
                            variant="danger"
                            size="small"
                            onClick={() => updateAppointmentStatus(appointment._id, 'cancelled')}
                            disabled={updating === appointment._id}
                          >
                            Cancel
                          </Button>
                        )}
                      </div>
                    </Card>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      <style jsx>{`
        .gn-appointments {
          padding: 20px;
        }

        .appointments-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 30px;
          flex-wrap: wrap;
          gap: 15px;
        }

        .appointments-header h1 {
          margin: 0;
          color: #2c3e50;
        }

        .date-selector {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .date-selector label {
          font-weight: 500;
          color: #2c3e50;
        }

        .date-selector input {
          padding: 8px 12px;
          border: 1px solid #ddd;
          border-radius: 4px;
          font-size: 1rem;
        }

        .schedule-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
          gap: 20px;
        }

        .time-slot {
          border: 1px solid #ddd;
          border-radius: 8px;
          overflow: hidden;
        }

        .time-header {
          background-color: #f8f9fa;
          padding: 15px;
          border-bottom: 1px solid #ddd;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .time-header h3 {
          margin: 0;
          color: #2c3e50;
          font-size: 1.1rem;
        }

        .appointment-count {
          background-color: #3498db;
          color: white;
          padding: 2px 8px;
          border-radius: 12px;
          font-size: 0.8rem;
          font-weight: bold;
        }

        .slot-appointments {
          min-height: 100px;
        }

        .empty-slot {
          padding: 40px 20px;
          text-align: center;
          color: #666;
          font-style: italic;
        }

        .appointment-card {
          margin: 10px;
          padding: 15px;
        }

        .appointment-info h4 {
          margin: 0 0 10px 0;
          color: #2c3e50;
        }

        .appointment-info p {
          margin: 5px 0;
          font-size: 0.9rem;
          color: #555;
        }

        .appointment-status {
          margin: 10px 0;
        }

        .status-badge {
          padding: 4px 12px;
          border-radius: 20px;
          color: white;
          font-size: 0.8rem;
          font-weight: bold;
          text-transform: uppercase;
        }

        .appointment-actions {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          margin-top: 10px;
        }

        @media (max-width: 768px) {
          .appointments-header {
            flex-direction: column;
            align-items: flex-start;
          }

          .schedule-grid {
            grid-template-columns: 1fr;
          }

          .time-header {
            flex-direction: column;
            align-items: flex-start;
            gap: 5px;
          }

          .appointment-actions {
            justify-content: center;
          }
        }
      `}</style>
    </div>
  );
};

export default GNAppointments;
