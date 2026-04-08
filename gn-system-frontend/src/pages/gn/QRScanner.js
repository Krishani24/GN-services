import React, { useState, useRef, useEffect } from 'react';
import { qrAPI } from '../../services/api';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';

const QRScanner = () => {
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [citizenData, setCitizenData] = useState(null);
  const [error, setError] = useState(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    return () => {
      // Cleanup camera stream on unmount
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const startScanning = async () => {
    try {
      setScanning(true);
      setError(null);
      setScanResult(null);
      setCitizenData(null);

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' } // Use back camera on mobile
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();

        // Start scanning for QR codes
        scanQRCode();
      }
    } catch (err) {
      console.error('Error accessing camera:', err);
      setError('Unable to access camera. Please check permissions.');
      setScanning(false);
    }
  };

  const stopScanning = () => {
    setScanning(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const scanQRCode = () => {
    if (!scanning || !videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');

    // Set canvas size to video size
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    // Draw video frame to canvas
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Get image data for QR code detection
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);

    // Here you would integrate with a QR code library like jsQR
    // For now, we'll simulate QR detection
    // In a real implementation, you'd use: jsQR(imageData.data, imageData.width, imageData.height)

    // Continue scanning
    if (scanning) {
      requestAnimationFrame(scanQRCode);
    }
  };

  const handleManualQRInput = async () => {
    const qrData = prompt('Enter QR code data manually:');
    if (qrData) {
      await processQRData(qrData);
    }
  };

  const processQRData = async (qrData) => {
    try {
      setScanResult(qrData);
      stopScanning();

      // Send QR data to backend for validation
      const response = await qrAPI.scanQR(qrData);
      setCitizenData(response.data);

    } catch (error) {
      console.error('Error processing QR code:', error);
      setError('Invalid QR code or appointment not found.');
    }
  };

  const markAppointmentComplete = async () => {
    if (!scanResult) return;

    try {
      // This would call an API to mark the appointment as completed
      alert('Appointment marked as completed!');
      resetScanner();
    } catch (error) {
      console.error('Error completing appointment:', error);
    }
  };

  const resetScanner = () => {
    setScanResult(null);
    setCitizenData(null);
    setError(null);
  };

  return (
    <div className="qr-scanner">
      <h1>QR Code Scanner</h1>

      <div className="scanner-container">
        <Card className="scanner-card">
          {!scanning && !scanResult && (
            <div className="scanner-start">
              <div className="scanner-icon">📱</div>
              <h2>Scan Citizen QR Code</h2>
              <p>Scan the QR code from citizen's appointment confirmation</p>

              <div className="scanner-actions">
                <Button variant="primary" onClick={startScanning}>
                  Start Camera Scan
                </Button>
                <Button variant="secondary" onClick={handleManualQRInput}>
                  Manual Entry
                </Button>
              </div>
            </div>
          )}

          {scanning && (
            <div className="scanner-active">
              <div className="video-container">
                <video ref={videoRef} className="scanner-video" />
                <canvas ref={canvasRef} style={{ display: 'none' }} />
                <div className="scanner-overlay">
                  <div className="scanner-frame"></div>
                </div>
              </div>

              <div className="scanner-controls">
                <p>Position QR code within the frame</p>
                <Button variant="danger" onClick={stopScanning}>
                  Stop Scanning
                </Button>
              </div>
            </div>
          )}

          {error && (
            <div className="scanner-error">
              <div className="error-icon">❌</div>
              <p>{error}</p>
              <Button variant="secondary" onClick={resetScanner}>
                Try Again
              </Button>
            </div>
          )}

          {scanResult && citizenData && (
            <div className="scanner-result">
              <div className="success-icon">✅</div>
              <h2>Appointment Verified</h2>

              <div className="citizen-info">
                <h3>Citizen Details</h3>
                <div className="info-grid">
                  <div className="info-item">
                    <label>Name:</label>
                    <span>{citizenData.citizenName}</span>
                  </div>
                  <div className="info-item">
                    <label>NIC:</label>
                    <span>{citizenData.nic}</span>
                  </div>
                  <div className="info-item">
                    <label>Phone:</label>
                    <span>{citizenData.phone}</span>
                  </div>
                  <div className="info-item">
                    <label>Service:</label>
                    <span>{citizenData.serviceType}</span>
                  </div>
                  <div className="info-item">
                    <label>Appointment Time:</label>
                    <span>{citizenData.appointmentTime}</span>
                  </div>
                  <div className="info-item">
                    <label>Status:</label>
                    <span className="status-badge">{citizenData.status}</span>
                  </div>
                </div>
              </div>

              <div className="result-actions">
                <Button variant="success" onClick={markAppointmentComplete}>
                  Mark as Completed
                </Button>
                <Button variant="secondary" onClick={resetScanner}>
                  Scan Another
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      <style jsx>{`
        .qr-scanner {
          padding: 20px;
          max-width: 800px;
          margin: 0 auto;
        }

        .scanner-container {
          margin-top: 20px;
        }

        .scanner-card {
          padding: 30px;
          text-align: center;
        }

        .scanner-start .scanner-icon {
          font-size: 4rem;
          margin-bottom: 20px;
        }

        .scanner-start h2 {
          color: #2c3e50;
          margin-bottom: 10px;
        }

        .scanner-start p {
          color: #666;
          margin-bottom: 30px;
        }

        .scanner-actions {
          display: flex;
          gap: 15px;
          justify-content: center;
          flex-wrap: wrap;
        }

        .scanner-active {
          position: relative;
        }

        .video-container {
          position: relative;
          margin-bottom: 20px;
        }

        .scanner-video {
          width: 100%;
          max-width: 400px;
          border: 2px solid #ddd;
          border-radius: 8px;
        }

        .scanner-overlay {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          pointer-events: none;
        }

        .scanner-frame {
          width: 200px;
          height: 200px;
          border: 3px solid #3498db;
          border-radius: 8px;
          position: relative;
        }

        .scanner-frame::before,
        .scanner-frame::after {
          content: '';
          position: absolute;
          width: 20px;
          height: 20px;
          border: 3px solid #3498db;
        }

        .scanner-frame::before {
          top: -3px;
          left: -3px;
          border-right: none;
          border-bottom: none;
        }

        .scanner-frame::after {
          bottom: -3px;
          right: -3px;
          border-left: none;
          border-top: none;
        }

        .scanner-controls p {
          margin: 15px 0;
          color: #666;
        }

        .scanner-error .error-icon {
          font-size: 3rem;
          color: #e74c3c;
          margin-bottom: 15px;
        }

        .scanner-error p {
          color: #e74c3c;
          margin-bottom: 20px;
        }

        .scanner-result .success-icon {
          font-size: 3rem;
          color: #27ae60;
          margin-bottom: 15px;
        }

        .scanner-result h2 {
          color: #2c3e50;
          margin-bottom: 20px;
        }

        .citizen-info {
          text-align: left;
          margin: 30px 0;
        }

        .citizen-info h3 {
          color: #2c3e50;
          margin-bottom: 15px;
          text-align: center;
        }

        .info-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 15px;
        }

        .info-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 10px;
          background-color: #f8f9fa;
          border-radius: 4px;
        }

        .info-item label {
          font-weight: 500;
          color: #2c3e50;
        }

        .status-badge {
          background-color: #27ae60;
          color: white;
          padding: 4px 12px;
          border-radius: 20px;
          font-size: 0.8rem;
          font-weight: bold;
          text-transform: uppercase;
        }

        .result-actions {
          display: flex;
          gap: 15px;
          justify-content: center;
          margin-top: 30px;
          flex-wrap: wrap;
        }

        @media (max-width: 768px) {
          .scanner-actions,
          .result-actions {
            flex-direction: column;
          }

          .info-grid {
            grid-template-columns: 1fr;
          }

          .scanner-video {
            max-width: 100%;
          }

          .scanner-frame {
            width: 150px;
            height: 150px;
          }
        }
      `}</style>
    </div>
  );
};

export default QRScanner;
