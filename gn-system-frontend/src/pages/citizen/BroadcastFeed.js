import React, { useState, useEffect } from 'react';
import { broadcastAPI } from '../../services/api';
import socketService from '../../services/socket';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';

const BroadcastFeed = () => {
  const [broadcasts, setBroadcasts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all, unread, read

  useEffect(() => {
    fetchBroadcasts();

    // Connect to socket for real-time broadcasts
    socketService.connect();
    socketService.onBroadcast(handleNewBroadcast);

    return () => {
      socketService.offBroadcast(handleNewBroadcast);
    };
  }, []);

  const fetchBroadcasts = async () => {
    try {
      const response = await broadcastAPI.getBroadcasts();
      setBroadcasts(response.data || []);
    } catch (error) {
      console.error('Error fetching broadcasts:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleNewBroadcast = (newBroadcast) => {
    setBroadcasts(prev => [newBroadcast, ...prev]);
  };

  const markAsRead = async (broadcastId) => {
    try {
      await broadcastAPI.markAsRead(broadcastId);
      setBroadcasts(prev =>
        prev.map(broadcast =>
          broadcast._id === broadcastId
            ? { ...broadcast, read: true }
            : broadcast
        )
      );
    } catch (error) {
      console.error('Error marking broadcast as read:', error);
    }
  };

  const filteredBroadcasts = broadcasts.filter(broadcast => {
    if (filter === 'unread') return !broadcast.read;
    if (filter === 'read') return broadcast.read;
    return true;
  });

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'high': return '#e74c3c';
      case 'medium': return '#f39c12';
      case 'low': return '#27ae60';
      default: return '#3498db';
    }
  };

  const getPriorityIcon = (priority) => {
    switch (priority) {
      case 'high': return '🚨';
      case 'medium': return '⚠️';
      case 'low': return 'ℹ️';
      default: return '📢';
    }
  };

  if (loading) return <Loader />;

  return (
    <div className="broadcast-feed">
      <div className="feed-header">
        <h1>Broadcast Feed</h1>
        <div className="filter-controls">
          <Button
            variant={filter === 'all' ? 'primary' : 'secondary'}
            size="small"
            onClick={() => setFilter('all')}
          >
            All ({broadcasts.length})
          </Button>
          <Button
            variant={filter === 'unread' ? 'primary' : 'secondary'}
            size="small"
            onClick={() => setFilter('unread')}
          >
            Unread ({broadcasts.filter(b => !b.read).length})
          </Button>
          <Button
            variant={filter === 'read' ? 'primary' : 'secondary'}
            size="small"
            onClick={() => setFilter('read')}
          >
            Read ({broadcasts.filter(b => b.read).length})
          </Button>
        </div>
      </div>

      <div className="broadcasts-container">
        {filteredBroadcasts.length === 0 ? (
          <Card>
            <div className="empty-state">
              <div className="empty-icon">📭</div>
              <h3>No broadcasts found</h3>
              <p>
                {filter === 'unread'
                  ? 'You have read all broadcasts!'
                  : 'No broadcasts available at the moment.'}
              </p>
            </div>
          </Card>
        ) : (
          filteredBroadcasts.map(broadcast => (
            <Card
              key={broadcast._id}
              className={`broadcast-card ${!broadcast.read ? 'unread' : ''}`}
            >
              <div className="broadcast-header">
                <div className="broadcast-meta">
                  <span
                    className="priority-badge"
                    style={{ backgroundColor: getPriorityColor(broadcast.priority) }}
                  >
                    {getPriorityIcon(broadcast.priority)} {broadcast.priority}
                  </span>
                  <span className="broadcast-date">
                    {new Date(broadcast.createdAt).toLocaleString()}
                  </span>
                </div>
                {!broadcast.read && (
                  <Button
                    variant="link"
                    size="small"
                    onClick={() => markAsRead(broadcast._id)}
                  >
                    Mark as Read
                  </Button>
                )}
              </div>

              <div className="broadcast-content">
                <h3>{broadcast.title}</h3>
                <p>{broadcast.message}</p>

                {broadcast.attachments && broadcast.attachments.length > 0 && (
                  <div className="broadcast-attachments">
                    <h4>Attachments:</h4>
                    <ul>
                      {broadcast.attachments.map((attachment, index) => (
                        <li key={index}>
                          <a href={attachment.url} target="_blank" rel="noopener noreferrer">
                            {attachment.name}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="broadcast-footer">
                <span className="broadcast-author">
                  From: {broadcast.author || 'GN Office'}
                </span>
                {broadcast.expiresAt && (
                  <span className="broadcast-expiry">
                    Expires: {new Date(broadcast.expiresAt).toLocaleDateString()}
                  </span>
                )}
              </div>
            </Card>
          ))
        )}
      </div>

      <style jsx>{`
        .broadcast-feed {
          padding: 20px;
          max-width: 1000px;
          margin: 0 auto;
        }

        .feed-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 30px;
          flex-wrap: wrap;
          gap: 15px;
        }

        .feed-header h1 {
          margin: 0;
          color: #2c3e50;
        }

        .filter-controls {
          display: flex;
          gap: 10px;
        }

        .broadcasts-container {
          display: flex;
          flex-direction: column;
          gap: 15px;
        }

        .broadcast-card {
          padding: 20px;
          transition: all 0.3s ease;
        }

        .broadcast-card.unread {
          border-left: 4px solid #3498db;
          background-color: #f8f9ff;
        }

        .broadcast-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 15px;
        }

        .broadcast-meta {
          display: flex;
          align-items: center;
          gap: 15px;
        }

        .priority-badge {
          padding: 4px 12px;
          border-radius: 20px;
          color: white;
          font-size: 0.8rem;
          font-weight: bold;
          text-transform: uppercase;
          display: flex;
          align-items: center;
          gap: 5px;
        }

        .broadcast-date {
          color: #666;
          font-size: 0.9rem;
        }

        .broadcast-content h3 {
          margin: 0 0 10px 0;
          color: #2c3e50;
        }

        .broadcast-content p {
          margin: 0 0 15px 0;
          line-height: 1.6;
          color: #555;
        }

        .broadcast-attachments {
          margin-top: 15px;
          padding: 15px;
          background-color: #f8f9fa;
          border-radius: 4px;
        }

        .broadcast-attachments h4 {
          margin: 0 0 10px 0;
          color: #2c3e50;
        }

        .broadcast-attachments ul {
          margin: 0;
          padding-left: 20px;
        }

        .broadcast-attachments li {
          margin-bottom: 5px;
        }

        .broadcast-attachments a {
          color: #3498db;
          text-decoration: none;
        }

        .broadcast-attachments a:hover {
          text-decoration: underline;
        }

        .broadcast-footer {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-top: 15px;
          padding-top: 15px;
          border-top: 1px solid #eee;
          font-size: 0.9rem;
          color: #666;
        }

        .empty-state {
          text-align: center;
          padding: 40px 20px;
        }

        .empty-icon {
          font-size: 3rem;
          margin-bottom: 20px;
        }

        .empty-state h3 {
          color: #2c3e50;
          margin-bottom: 10px;
        }

        .empty-state p {
          color: #666;
          margin: 0;
        }

        @media (max-width: 768px) {
          .feed-header {
            flex-direction: column;
            align-items: flex-start;
          }

          .filter-controls {
            width: 100%;
            justify-content: center;
          }

          .broadcast-header {
            flex-direction: column;
            align-items: flex-start;
            gap: 10px;
          }

          .broadcast-footer {
            flex-direction: column;
            align-items: flex-start;
            gap: 5px;
          }
        }
      `}</style>
    </div>
  );
};

export default BroadcastFeed;
