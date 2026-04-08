import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const Sidebar = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/auth/login');
  };

  const getMenuItems = () => {
    if (!user) return [];

    switch (user.role) {
      case 'citizen':
        return [
          { path: '/dashboard/citizen', label: 'Dashboard', icon: '📊' },
          { path: '/dashboard/citizen/appointments', label: 'My Appointments', icon: '📅' },
          { path: '/dashboard/citizen/appointment-qr', label: 'Appointment QR', icon: '📱' },
          { path: '/dashboard/citizen/document-request', label: 'Document Request', icon: '📄' },
          { path: '/dashboard/citizen/documents', label: 'My Documents', icon: '📋' },
          { path: '/dashboard/citizen/queue', label: 'Queue Status', icon: '⏳' },
          { path: '/dashboard/citizen/broadcast-feed', label: 'Broadcast Feed', icon: '📢' },
          { path: '/dashboard/citizen/profile', label: 'Profile', icon: '👤' },
        ];

      case 'gn':
        return [
          { path: '/dashboard/gn', label: 'Dashboard', icon: '📊' },
          { path: '/dashboard/gn/appointments', label: 'Appointments', icon: '📅' },
          { path: '/dashboard/gn/qr-scanner', label: 'QR Scanner', icon: '📱' },
          { path: '/dashboard/gn/document-review', label: 'Document Review', icon: '📄' },
          { path: '/dashboard/gn/queue-manager', label: 'Queue Manager', icon: '⏳' },
          { path: '/dashboard/gn/broadcast', label: 'Broadcast', icon: '📢' },
          { path: '/dashboard/gn/mfa-setup', label: 'MFA Setup', icon: '🔐' },
        ];

      default:
        return [];
    }
  };

  const menuItems = getMenuItems();

  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <h2>GN Services</h2>
      </div>

      <nav className="sidebar-nav">
        {menuItems.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            className={`sidebar-link ${location.pathname === item.path ? 'active' : ''}`}
          >
            <span className="sidebar-icon">{item.icon}</span>
            <span className="sidebar-label">{item.label}</span>
          </Link>
        ))}
      </nav>

      <div className="sidebar-footer">
        <button onClick={handleLogout} className="sidebar-logout">
          <span className="sidebar-icon">🚪</span>
          <span className="sidebar-label">Logout</span>
        </button>
      </div>

      <style jsx>{`
        .sidebar {
          position: fixed;
          left: 0;
          top: 0;
          width: 250px;
          height: 100vh;
          background-color: #2c3e50;
          color: white;
          display: flex;
          flex-direction: column;
          z-index: 1000;
        }

        .sidebar-header {
          padding: 20px;
          border-bottom: 1px solid #34495e;
        }

        .sidebar-header h2 {
          margin: 0;
          font-size: 1.5rem;
          color: #ecf0f1;
        }

        .sidebar-nav {
          flex: 1;
          padding: 10px 0;
        }

        .sidebar-link {
          display: flex;
          align-items: center;
          padding: 12px 20px;
          color: #bdc3c7;
          text-decoration: none;
          transition: all 0.3s ease;
        }

        .sidebar-link:hover {
          background-color: #34495e;
          color: #ecf0f1;
        }

        .sidebar-link.active {
          background-color: #3498db;
          color: white;
        }

        .sidebar-icon {
          margin-right: 12px;
          font-size: 1.2rem;
        }

        .sidebar-label {
          font-size: 0.9rem;
        }

        .sidebar-footer {
          padding: 20px;
          border-top: 1px solid #34495e;
        }

        .sidebar-logout {
          display: flex;
          align-items: center;
          width: 100%;
          padding: 12px;
          background: none;
          border: none;
          color: #bdc3c7;
          cursor: pointer;
          transition: all 0.3s ease;
        }

        .sidebar-logout:hover {
          background-color: #e74c3c;
          color: white;
        }

        @media (max-width: 768px) {
          .sidebar {
            transform: translateX(-100%);
          }

          .sidebar.open {
            transform: translateX(0);
          }
        }
      `}</style>
    </div>
  );
};

export default Sidebar;
