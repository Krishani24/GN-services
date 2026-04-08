import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { queueAPI } from '../../services/api';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';

const QueueStatus = () => {
  const { user } = useAuth();
  const { handleError, handleSuccess } = useApp();

  const [queueStatus, setQueueStatus] = useState(null);
  const [userPosition, setUserPosition] = useState(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    fetchQueueStatus();
  }, []);

  const fetchQueueStatus = async () => {
    try {
      setLoading(true);
      const [statusResponse, positionResponse] = await Promise.all([
        queueAPI.getQueueStatus(),
        queueAPI.getUserQueuePosition(),
      ]);

      setQueueStatus(statusResponse);
      setUserPosition(positionResponse);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinQueue = async () => {
    setJoining(true);
    try {
      await queueAPI.joinQueue({ citizenId: user.id });
      handleSuccess('Successfully joined the queue!');
      fetchQueueStatus();
    } catch (error) {
      handleError(error);
    } finally {
      setJoining(false);
    }
  };

  const handleLeaveQueue = async () => {
    try {
      await queueAPI.leaveQueue();
      handleSuccess('Left the queue successfully!');
      fetchQueueStatus();
    } catch (error) {
      handleError(error);
    }
  };

  const getEstimatedWaitTime = () => {
    if (!userPosition || !queueStatus) return 'N/A';

    // Assuming average service time of 10 minutes per person
    const avgServiceTime = 10; // minutes
    const peopleAhead = userPosition.position - 1;
    const estimatedMinutes = peopleAhead * avgServiceTime;

    if (estimatedMinutes < 60) {
      return `${estimatedMinutes} minutes`;
    } else {
      const hours = Math.floor(estimatedMinutes / 60);
      const minutes = estimatedMinutes % 60;
      return `${hours}h ${minutes}m`;
    }
  };

  if (loading) {
    return (
      <div className="queue-status">
        <div className="loading">Loading queue status...</div>
      </div>
    );
  }

  return (
    <div className="queue-status">
      <div className="page-header">
        <h1>Queue Status</h1>
        <p>Check your position in the service queue</p>
      </div>

      <div className="queue-overview">
        <Card className="queue-stats-card">
          <div className="queue-stats">
            <div className="stat-item">
              <div className="stat-number">{queueStatus?.totalInQueue || 0}</div>
              <div className="stat-label">Total in Queue</div>
            </div>
            <div className="stat-item">
              <div className="stat-number">{queueStatus?.serving || 0}</div>
              <div className="stat-label">Currently Serving</div>
            </div>
            <div className="stat-item">
              <div className="stat-number">{queueStatus?.completedToday || 0}</div>
              <div className="stat-label">Completed Today</div>
            </div>
          </div>
        </Card>
      </div>

      {userPosition ? (
        <Card className="user-position-card">
          <div className="position-header">
            <h2>Your Queue Position</h2>
            <div className="position-badge">
              #{userPosition.position}
            </div>
          </div>

          <div className="position-details">
            <div className="detail-item">
              <span className="label">Status:</span>
              <span className={`status ${userPosition.status}`}>
                {userPosition.status.toUpperCase()}
              </span>
            </div>
            <div className="detail-item">
              <span className="label">Estimated Wait Time:</span>
              <span className="value">{getEstimatedWaitTime()}</span>
            </div>
            <div className="detail-item">
              <span className="label">Joined At:</span>
              <span className="value">
                {new Date(userPosition.joinedAt).toLocaleString()}
              </span>
            </div>
          </div>

          {userPosition.status === 'waiting' && (
            <div className="queue-actions">
              <Button variant="danger" onClick={handleLeaveQueue}>
                Leave Queue
              </Button>
            </div>
          )}

          {userPosition.status === 'serving' && (
            <div className="serving-notice">
              <div className="notice-icon">🎯</div>
              <div className="notice-content">
                <h3>It's Your Turn!</h3>
                <p>Please proceed to the service counter.</p>
              </div>
            </div>
          )}
        </Card>
      ) : (
        <Card className="join-queue-card">
          <div className="join-queue-content">
            <div className="join-icon">⏳</div>
            <h2>Join the Queue</h2>
            <p>Get in line for service at your local Grama Niladhari office</p>

            <div className="queue-info">
              <div className="info-item">
                <span className="info-label">Current Queue Length:</span>
                <span className="info-value">{queueStatus?.totalInQueue || 0}</span>
              </div>
              <div className="info-item">
                <span className="info-label">Average Wait Time:</span>
                <span className="info-value">
                  {queueStatus?.totalInQueue ? `${queueStatus.totalInQueue * 10} minutes` : 'N/A'}
                </span>
              </div>
            </div>

            <Button
              onClick={handleJoinQueue}
              loading={joining}
              className="join-queue-btn"
            >
              Join Queue
            </Button>
          </div>
        </Card>
      )}

      <Card className="queue-tips-card">
        <h3>Queue Tips</h3>
        <ul className="tips-list">
          <li>Arrive 5-10 minutes before your estimated service time</li>
          <li>Bring all required documents with you</li>
          <li>Have your appointment confirmation ready</li>
          <li>Follow social distancing guidelines</li>
          <li>Be patient and courteous to other citizens</li>
        </ul>
      </Card>

      <style jsx>{`
        .queue-status {
          padding: 20px;
          max-width: 800px;
          margin: 0 auto;
        }

        .page-header {
          text-align: center;
          margin-bottom: 30px;
        }

        .page-header h1 {
          color: #333;
          margin-bottom: 10px;
        }

        .page-header p {
          color: #666;
        }

        .queue-overview {
          margin-bottom: 30px;
        }

        .queue-stats {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
          gap: 20px;
          text-align: center;
        }

        .stat-item {
          padding: 20px;
          background: #f8f9fa;
          border-radius: 8px;
        }

        .stat-number {
          font-size: 32px;
          font-weight: bold;
          color: #007bff;
          margin-bottom: 5px;
        }

        .stat-label {
          color: #666;
          font-size: 14px;
        }

        .user-position-card {
          margin-bottom: 30px;
        }

        .position-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 20px;
        }

        .position-header h2 {
          color: #333;
        }

        .position-badge {
          background: #007bff;
          color: white;
          padding: 10px 20px;
          border-radius: 20px;
          font-size: 18px;
          font-weight: bold;
        }

        .position-details {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .detail-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 10px 0;
          border-bottom: 1px solid #eee;
        }

        .detail-item:last-child {
          border-bottom: none;
        }

        .label {
          font-weight: 500;
          color: #555;
        }

        .value {
          color: #333;
        }

        .status {
          padding: 4px 8px;
          border-radius: 4px;
          font-size: 12px;
          font-weight: bold;
        }

        .status.waiting {
          background: #ffc107;
          color: #212529;
        }

        .status.serving {
          background: #28a745;
          color: white;
        }

        .status.completed {
          background: #6c757d;
          color: white;
        }

        .queue-actions {
          margin-top: 20px;
          text-align: center;
        }

        .serving-notice {
          display: flex;
          align-items: center;
          gap: 15px;
          background: #d4edda;
          border: 1px solid #c3e6cb;
          border-radius: 8px;
          padding: 20px;
          margin-top: 20px;
        }

        .notice-icon {
          font-size: 32px;
        }

        .notice-content h3 {
          color: #155724;
          margin-bottom: 5px;
        }

        .notice-content p {
          color: #155724;
          margin: 0;
        }

        .join-queue-card {
          margin-bottom: 30px;
        }

        .join-queue-content {
          text-align: center;
        }

        .join-icon {
          font-size: 48px;
          margin-bottom: 15px;
        }

        .join-queue-content h2 {
          color: #333;
          margin-bottom: 10px;
        }

        .join-queue-content p {
          color: #666;
          margin-bottom: 20px;
        }

        .queue-info {
          display: flex;
          justify-content: center;
          gap: 30px;
          margin-bottom: 30px;
          flex-wrap: wrap;
        }

        .info-item {
          text-align: center;
        }

        .info-label {
          display: block;
          color: #666;
          font-size: 14px;
          margin-bottom: 5px;
        }

        .info-value {
          font-size: 18px;
          font-weight: bold;
          color: #007bff;
        }

        .join-queue-btn {
          padding: 12px 30px;
          font-size: 16px;
        }

        .queue-tips-card {
          background: #f8f9fa;
        }

        .queue-tips-card h3 {
          color: #333;
          margin-bottom: 15px;
        }

        .tips-list {
          list-style: none;
          padding: 0;
        }

        .tips-list li {
          padding: 8px 0;
          border-bottom: 1px solid #eee;
          color: #555;
        }

        .tips-list li:before {
          content: "✓";
          color: #28a745;
          font-weight: bold;
          margin-right: 10px;
        }

        @media (max-width: 768px) {
          .queue-stats {
            grid-template-columns: 1fr;
          }

          .position-header {
            flex-direction: column;
            gap: 10px;
            text-align: center;
          }

          .detail-item {
            flex-direction: column;
            align-items: flex-start;
            gap: 5px;
          }

          .queue-info {
            flex-direction: column;
            gap: 15px;
          }
        }
      `}</style>
    </div>
  );
};

export default QueueStatus;
