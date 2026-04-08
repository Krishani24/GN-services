import React from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Sidebar from './Sidebar';
import Loader from './Loader';

const Layout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/auth/login');
  };

  return (
    <div className="dashboard-layout">
      <Sidebar />
      <div className="dashboard-main">
        <div className="dashboard-content">
          <Outlet />
        </div>
      </div>
      <style jsx>{`
        .dashboard-layout {
          display: flex;
          min-height: 100vh;
          background-color: #f5f5f5;
        }

        .dashboard-main {
          flex: 1;
          display: flex;
          flex-direction: column;
          margin-left: 250px;
          transition: margin-left 0.3s ease;
        }

        .dashboard-content {
          flex: 1;
          padding: 20px;
          position: relative;
        }

        @media (max-width: 768px) {
          .dashboard-main {
            margin-left: 0;
          }
        }
      `}</style>
    </div>
  );
};

export default Layout;
