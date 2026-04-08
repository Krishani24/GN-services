import React, { useState, useEffect } from 'react';
import { qrAPI } from '../../services/api';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';

const AppointmentQR = () => {
  const [qrCode, setQrCode] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState(null);

  // Mock appointments - in real app, fetch from API
  const mockAppointments = [
    { id: '1', serviceType: 'Document Verification', date: '2024-01-15', timeSlot: '10:00 AM' },
    { id: '2', serviceType: 'License Renewal', date: '2024-01-16', timeSlot: '2:00 PM' },
  ];

  const generateQR = async (appointmentId) => {
    setLoading(true);
    try {
      const response = await qrAPI.generateQR(appointmentId);
      setQrCode(response.qrCodeUrl);
      setSelectedAppointment(appointmentId);
    } catch (error) {
      console.error('Error generating QR code:', error);
    } finally {
      setLoading(false);
    }
  };

  const downloadQR = () => {
    if (qrCode) {
      const link = document.createElement('a');
      link.href = qrCode;
      link.download = `appointment-qr-${selectedAppointment}.png`;
      link.click();
    }
  };

  return (
    <div className="appointment-qr">
      <h1>Appointment QR Code</h1>

      <div className="qr-container">
        <Card className="qr-card">
          <h2>Select Your Appointment</h2>

          <div className="appointments-list">
            {mockAppointments.map(appointment => (
              <div key={appointment.id} className="appointment-item">
                <div className="appointment-info">
                  <h3>{appointment.serviceType}</h3>
                  <p>{appointment.date} at {appointment.timeSlot}</p>
                </div>
                <Button
                  variant="primary"
                  size="small"
                  onClick={() => generateQR(appointment.id)}
                  disabled={loading}
                >
                  Generate QR
                </Button>
              </div>
            ))}
          </div>
        </Card>

        {loading && <Loader />}

        {qrCode && (
          <Card className="qr-display-card">
            <h2>Your QR Code</h2>
            <div className="qr-code-container">
              <img src={qrCode} alt="Appointment QR Code" className="qr-code" />
            </div>

            <div className="qr-actions">
              <p>Show this QR code at the GN office for quick check-in</p>
              <div className="action-buttons">
                <Button variant="secondary" onClick={downloadQR}>
                  Download QR
                </Button>
                <Button variant="primary" onClick={() => window.print()}>
                  Print QR
                </Button>
              </div>
            </div>
          </Card>
        )}
      </div>

      <style jsx>{`
        .appointment-qr {
          padding: 20px;
          max-width: 800px;
          margin: 0 auto;
        }

        .qr-container {
          display: flex;
          flex-direction: column;
          gap: 20px;
          margin-top: 20px;
        }

        .qr-card, .qr-display-card {
          padding: 30px;
        }

        .appointments-list {
          margin-top: 20px;
        }

        .appointment-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 15px;
          border: 1px solid #ddd;
          border-radius: 8px;
          margin-bottom: 10px;
          background-color: #f9f9f9;
        }

        .appointment-info h3 {
          margin: 0 0 5px 0;
          color: #2c3e50;
        }

        .appointment-info p {
          margin: 0;
          color: #666;
        }

        .qr-code-container {
          display: flex;
          justify-content: center;
          margin: 20px 0;
        }

        .qr-code {
          width: 200px;
          height: 200px;
          border: 2px solid #ddd;
          border-radius: 8px;
        }

        .qr-actions {
          text-align: center;
        }

        .qr-actions p {
          margin: 15px 0;
          color: #666;
          font-size: 0.9rem;
        }

        .action-buttons {
          display: flex;
          gap: 10px;
          justify-content: center;
        }

        @media (max-width: 768px) {
          .appointment-item {
            flex-direction: column;
            align-items: flex-start;
            gap: 10px;
          }

          .action-buttons {
            flex-direction: column;
          }

          .action-buttons button {
            width: 100%;
          }
        }
      `}</style>
    </div>
  );
};

export default AppointmentQR;
