import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { appointmentAPI } from '../../services/api';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import Modal from '../../components/common/Modal';

const BookAppointment = () => {
  const { user } = useAuth();
  const { handleError, handleSuccess } = useApp();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    type: '',
    date: '',
    time: '',
    description: '',
  });
  const [availableSlots, setAvailableSlots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const appointmentTypes = [
    'Birth Certificate',
    'Death Certificate',
    'Marriage Certificate',
    'Identity Card',
    'Property Deed',
    'Business License',
    'Other',
  ];

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));

    // If date changes, fetch available slots
    if (name === 'date' && value) {
      fetchAvailableSlots(value);
    }
  };

  const fetchAvailableSlots = async (date) => {
    try {
      const response = await appointmentAPI.getAvailableSlots(date);
      setAvailableSlots(response.slots || []);
    } catch (error) {
      handleError(error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setShowConfirmModal(true);
  };

  const confirmBooking = async () => {
    setLoading(true);
    try {
      await appointmentAPI.createAppointment({
        ...formData,
        citizenId: user.id,
      });

      handleSuccess('Appointment booked successfully!');
      navigate('/dashboard/citizen');
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
      setShowConfirmModal(false);
    }
  };

  return (
    <div className="book-appointment">
      <div className="page-header">
        <h1>Book New Appointment</h1>
        <p>Schedule an appointment with your local Grama Niladhari office</p>
      </div>

      <Card className="appointment-form-card">
        <form onSubmit={handleSubmit} className="appointment-form">
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="type">Appointment Type *</label>
              <select
                id="type"
                name="type"
                value={formData.type}
                onChange={handleChange}
                required
                className="form-select"
              >
                <option value="">Select appointment type</option>
                {appointmentTypes.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <Input
                label="Preferred Date *"
                type="date"
                name="date"
                value={formData.date}
                onChange={handleChange}
                min={new Date().toISOString().split('T')[0]}
                required
              />
            </div>
          </div>

          {formData.date && (
            <div className="form-group">
              <label>Available Time Slots</label>
              <div className="time-slots">
                {availableSlots.length > 0 ? (
                  availableSlots.map(slot => (
                    <button
                      key={slot}
                      type="button"
                      className={`time-slot ${formData.time === slot ? 'selected' : ''}`}
                      onClick={() => setFormData(prev => ({ ...prev, time: slot }))}
                    >
                      {slot}
                    </button>
                  ))
                ) : (
                  <p className="no-slots">No available slots for this date</p>
                )}
              </div>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="description">Description</label>
            <textarea
              id="description"
              name="description"
              value={formData.description}
              onChange={handleChange}
              placeholder="Please provide any additional details..."
              rows="4"
              className="form-textarea"
            />
          </div>

          <div className="form-actions">
            <Button type="button" variant="secondary" onClick={() => navigate('/dashboard/citizen')}>
              Cancel
            </Button>
            <Button type="submit" disabled={!formData.type || !formData.date || !formData.time}>
              Book Appointment
            </Button>
          </div>
        </form>
      </Card>

      <Modal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        title="Confirm Appointment Booking"
      >
        <div className="appointment-confirmation">
          <p>Please confirm your appointment details:</p>
          <div className="confirmation-details">
            <p><strong>Type:</strong> {formData.type}</p>
            <p><strong>Date:</strong> {formData.date}</p>
            <p><strong>Time:</strong> {formData.time}</p>
            {formData.description && (
              <p><strong>Description:</strong> {formData.description}</p>
            )}
          </div>
          <div className="modal-actions">
            <Button variant="secondary" onClick={() => setShowConfirmModal(false)}>
              Cancel
            </Button>
            <Button onClick={confirmBooking} loading={loading}>
              Confirm Booking
            </Button>
          </div>
        </div>
      </Modal>

      <style jsx>{`
        .book-appointment {
          padding: 20px;
          max-width: 800px;
          margin: 0 auto;
        }

        .page-header {
          margin-bottom: 30px;
          text-align: center;
        }

        .page-header h1 {
          color: #333;
          margin-bottom: 10px;
        }

        .page-header p {
          color: #666;
        }

        .appointment-form-card {
          margin-bottom: 20px;
        }

        .appointment-form {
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
          color: #555;
        }

        .form-select {
          padding: 10px;
          border: 1px solid #ddd;
          border-radius: 5px;
          font-size: 14px;
        }

        .time-slots {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
          gap: 10px;
          margin-top: 10px;
        }

        .time-slot {
          padding: 10px;
          border: 1px solid #ddd;
          border-radius: 5px;
          background: white;
          cursor: pointer;
          transition: all 0.3s ease;
        }

        .time-slot:hover {
          border-color: #007bff;
        }

        .time-slot.selected {
          background: #007bff;
          color: white;
          border-color: #007bff;
        }

        .no-slots {
          color: #666;
          font-style: italic;
          text-align: center;
          padding: 20px;
        }

        .form-textarea {
          padding: 10px;
          border: 1px solid #ddd;
          border-radius: 5px;
          font-size: 14px;
          resize: vertical;
        }

        .form-actions {
          display: flex;
          gap: 10px;
          justify-content: flex-end;
          margin-top: 20px;
        }

        .appointment-confirmation p {
          margin-bottom: 15px;
        }

        .confirmation-details p {
          margin: 5px 0;
        }

        .modal-actions {
          display: flex;
          gap: 10px;
          justify-content: flex-end;
          margin-top: 20px;
        }

        @media (max-width: 768px) {
          .form-row {
            grid-template-columns: 1fr;
          }

          .time-slots {
            grid-template-columns: repeat(auto-fill, minmax(80px, 1fr));
          }
        }
      `}</style>
    </div>
  );
};

export default BookAppointment;
