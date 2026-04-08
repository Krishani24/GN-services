import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Modal from '../../components/common/Modal';
import Input from '../../components/common/Input';

const QueueManagement = () => {
  const { user } = useAuth();
  const { handleError } = useApp();

  const [queue, setQueue] = useState([]);
  const [currentServing, setCurrentServing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [estimatedWaitTime, setEstimatedWaitTime] = useState(0);

  useEffect(() => {
    fetchQueueData();
    // Set up real-time updates (in a real app, use WebSocket or polling)
    const interval = setInterval(fetchQueueData, 30000); // Update every 30 seconds
    return () => clearInterval(interval);
  }, []);

  const fetchQueueData = async () => {
    try {
      setLoading(true);
      // In a real app, fetch from API
      const mockQueue = [
        {
          id: 1,
          ticketNumber: 'A001',
          citizenName: 'John Doe',
          citizenId: 'CIT001',
          serviceType: 'Birth Certificate',
          priority: 'normal',
          estimatedWait: 15,
          status: 'waiting',
          checkInTime: '2024-01-15T10:30:00Z',
        },
        {
          id: 2,
          ticketNumber: 'A002',
          citizenName: 'Jane Smith',
          citizenId: 'CIT002',
          serviceType: 'Property Deed',
          priority: 'high',
          estimatedWait: 30,
          status: 'waiting',
          checkInTime: '2024-01-15T10:35:00Z',
        },
        {
          id: 3,
          ticketNumber: 'A003',
          citizenName: 'Bob Johnson',
          citizenId: 'CIT003',
          serviceType: 'Marriage Certificate',
          priority: 'normal',
          estimatedWait: 45,
          status: 'waiting',
          checkInTime: '2024-01-15T10:40:00Z',
        },
        {
          id: 4,
          ticketNumber: 'A004',
          citizenName: 'Alice Brown',
          citizenId: 'CIT004',
          serviceType: 'Identity Card',
          priority: 'normal',
          estimatedWait: 60,
          status: 'waiting',
          checkInTime: '2024-01-15T10:45:00Z',
        },
      ];

      const mockCurrentServing = {
        id: 5,
        ticketNumber: 'A005',
        citizenName: 'Charlie Wilson',
        citizenId: 'CIT005',
        serviceType: 'Business License',
        priority: 'high',
        status: 'serving',
        startTime: '2024-01-15T11:00:00Z',
      };

      setQueue(mockQueue);
      setCurrentServing(mockCurrentServing);
      calculateEstimatedWaitTime(mockQueue);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  };

  const calculateEstimatedWaitTime = (queueData) => {
    const avgServiceTime = 10; // minutes per person
    const totalWaitTime = queueData.length * avgServiceTime;
    setEstimatedWaitTime(totalWaitTime);
  };

  const handleCallNext = async () => {
    if (queue.length === 0) return;

    try {
      const nextCitizen = queue[0];
      // In a real app, make API call to update status
      setCurrentServing({
        ...nextCitizen,
        status: 'serving',
        startTime: new Date().toISOString(),
      });
      setQueue(prev => prev.slice(1));
      calculateEstimatedWaitTime(queue.slice(1));
    } catch (error) {
      handleError(error);
    }
  };

  const handleCompleteService = async () => {
    if (!currentServing) return;

    try {
      // In a real app, make API call to mark as completed
      setCurrentServing(null);
    } catch (error) {
      handleError(error);
    }
  };

  const handleSkipCitizen = async () => {
    if (!currentServing) return;

    try {
      // Move current citizen to end of queue
      const skippedCitizen = { ...currentServing, status: 'waiting' };
      setQueue(prev => [...prev, skippedCitizen]);
      setCurrentServing(null);
      calculateEstimatedWaitTime([...queue, skippedCitizen]);
    } catch (error) {
      handleError(error);
    }
  };

  const handleSendBroadcast = async () => {
    if (!broadcastMessage.trim()) return;

    try {
      // In a real app, make API call to send broadcast
      alert(`Broadcast sent: ${broadcastMessage}`);
      setBroadcastMessage('');
      setShowModal(false);
    } catch (error) {
      handleError(error);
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

  const formatWaitTime = (minutes) => {
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h ${mins}m`;
  };

  if (loading) {
    return <div className="loading">Loading queue...</div>;
  }

  return (
    <div className="queue-management">
      <div className="page-header">
        <h1>Queue Management</h1>
        <p>Manage citizen queue and service flow</p>
      </div>

      {/* Current Serving */}
      <Card className="current-serving-card">
        <div className="current-serving">
          <div className="serving-header">
            <h2>Currently Serving</h2>
            <div className="queue-stats">
              <span className="queue-length">Queue: {queue.length}</span>
              <span className="wait-time">Est. wait: {formatWaitTime(estimatedWaitTime)}</span>
            </div>
          </div>

          {currentServing ? (
            <div className="serving-citizen">
              <div className="citizen-info">
                <div className="ticket-number">{currentServing.ticketNumber}</div>
                <div className="citizen-details">
                  <h3>{currentServing.citizenName}</h3>
                  <p>{currentServing.serviceType}</p>
                  <small>Citizen ID: {currentServing.citizenId}</small>
                </div>
                <div className="priority-badge" style={{ background: getPriorityColor(currentServing.priority) }}>
                  {currentServing.priority.toUpperCase()}
                </div>
              </div>

              <div className="service-actions">
                <Button variant="success" onClick={handleCompleteService}>
                  Complete Service
                </Button>
                <Button variant="warning" onClick={handleSkipCitizen}>
                  Skip to Next
                </Button>
              </div>
            </div>
          ) : (
            <div className="no-serving">
              <p>No citizen currently being served</p>
              <Button onClick={handleCallNext} disabled={queue.length === 0}>
                Call Next Citizen
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* Queue List */}
      <Card title={`Waiting Queue (${queue.length})`}>
        {queue.length === 0 ? (
          <div className="empty-queue">
            <p>No citizens in queue</p>
          </div>
        ) : (
          <div className="queue-list">
            {queue.map((citizen, index) => (
              <div key={citizen.id} className="queue-item">
                <div className="queue-position">#{index + 1}</div>
                <div className="citizen-info">
                  <div className="ticket-number">{citizen.ticketNumber}</div>
                  <div className="citizen-details">
                    <h4>{citizen.citizenName}</h4>
                    <p>{citizen.serviceType}</p>
                    <small>Citizen ID: {citizen.citizenId}</small>
                  </div>
                  <div className="wait-info">
                    <span className="estimated-wait">
                      Est. wait: {formatWaitTime(citizen.estimatedWait)}
                    </span>
                    <div className="priority-badge" style={{ background: getPriorityColor(citizen.priority) }}>
                      {citizen.priority.toUpperCase()}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Quick Actions */}
      <div className="quick-actions">
        <Card title="Quick Actions">
          <div className="action-buttons">
            <Button onClick={handleCallNext} disabled={queue.length === 0}>
              Call Next Citizen
            </Button>
            <Button variant="secondary" onClick={() => setShowModal(true)}>
              Send Broadcast
            </Button>
            <Button variant="secondary">
              Print Queue List
            </Button>
            <Button variant="secondary">
              Emergency Override
            </Button>
          </div>
        </Card>
      </div>

      {/* Broadcast Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Send Broadcast Message"
      >
        <div className="broadcast-modal">
          <div className="broadcast-form">
            <label htmlFor="broadcast-message">Message:</label>
            <textarea
              id="broadcast-message"
              value={broadcastMessage}
              onChange={(e) => setBroadcastMessage(e.target.value)}
              placeholder="Enter your broadcast message..."
              rows={4}
              maxLength={200}
            />
            <small>{broadcastMessage.length}/200 characters</small>
          </div>

          <div className="broadcast-actions">
            <Button onClick={handleSendBroadcast} disabled={!broadcastMessage.trim()}>
              Send Broadcast
            </Button>
            <Button variant="secondary" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
          </div>
        </div>
      </Modal>

      <style jsx>{`
        .queue-management {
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

        .current-serving-card {
          margin-bottom: 20px;
        }

        .current-serving {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 20px;
          border-radius: 8px;
        }

        .serving-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 20px;
        }

        .serving-header h2 {
          margin: 0;
          font-size: 24px;
        }

        .queue-stats {
          display: flex;
          gap: 15px;
          font-size: 14px;
        }

        .serving-citizen {
          background: rgba(255, 255, 255, 0.1);
          padding: 20px;
          border-radius: 8px;
          backdrop-filter: blur(10px);
        }

        .citizen-info {
          display: flex;
          align-items: center;
          gap: 20px;
          margin-bottom: 20px;
        }

        .ticket-number {
          font-size: 32px;
          font-weight: bold;
          background: white;
          color: #333;
          padding: 10px 20px;
          border-radius: 8px;
          min-width: 80px;
          text-align: center;
        }

        .citizen-details h3 {
          margin: 0 0 5px 0;
          font-size: 20px;
        }

        .citizen-details p {
          margin: 0 0 5px 0;
          opacity: 0.9;
        }

        .citizen-details small {
          opacity: 0.8;
        }

        .priority-badge {
          color: white;
          padding: 4px 8px;
          border-radius: 4px;
          font-size: 12px;
          font-weight: bold;
        }

        .service-actions {
          display: flex;
          gap: 10px;
          justify-content: center;
        }

        .no-serving {
          text-align: center;
          padding: 40px;
        }

        .no-serving p {
          margin-bottom: 20px;
          font-size: 18px;
        }

        .empty-queue {
          text-align: center;
          padding: 40px;
          color: #666;
        }

        .queue-list {
          max-height: 400px;
          overflow-y: auto;
        }

        .queue-item {
          display: flex;
          align-items: center;
          padding: 15px;
          border: 1px solid #eee;
          border-radius: 8px;
          margin-bottom: 10px;
          background: white;
        }

        .queue-position {
          font-size: 24px;
          font-weight: bold;
          color: #007bff;
          min-width: 50px;
          text-align: center;
        }

        .citizen-info {
          display: flex;
          align-items: center;
          gap: 20px;
          flex: 1;
        }

        .citizen-details h4 {
          margin: 0 0 5px 0;
          color: #333;
        }

        .citizen-details p {
          margin: 0 0 5px 0;
          color: #666;
        }

        .citizen-details small {
          color: #999;
        }

        .wait-info {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 5px;
        }

        .estimated-wait {
          font-size: 14px;
          color: #666;
        }

        .quick-actions {
          margin-bottom: 30px;
        }

        .action-buttons {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
          gap: 10px;
        }

        .broadcast-modal {
          max-width: 500px;
        }

        .broadcast-form {
          margin-bottom: 20px;
        }

        .broadcast-form label {
          display: block;
          margin-bottom: 5px;
          font-weight: bold;
          color: #333;
        }

        .broadcast-form textarea {
          width: 100%;
          padding: 10px;
          border: 1px solid #ddd;
          border-radius: 4px;
          font-family: inherit;
          resize: vertical;
        }

        .broadcast-form small {
          display: block;
          margin-top: 5px;
          color: #666;
          text-align: right;
        }

        .broadcast-actions {
          display: flex;
          gap: 10px;
          justify-content: flex-end;
        }

        @media (max-width: 768px) {
          .serving-header {
            flex-direction: column;
            gap: 10px;
            align-items: flex-start;
          }

          .citizen-info {
            flex-direction: column;
            gap: 15px;
            align-items: flex-start;
          }

          .service-actions {
            flex-direction: column;
          }

          .queue-item {
            flex-direction: column;
            gap: 15px;
            align-items: flex-start;
          }

          .citizen-info {
            flex-direction: column;
            gap: 10px;
            align-items: flex-start;
          }

          .wait-info {
            align-items: flex-start;
          }

          .action-buttons {
            grid-template-columns: 1fr;
          }

          .broadcast-actions {
            flex-direction: column;
          }
        }
      `}</style>
    </div>
  );
};

export default QueueManagement;
