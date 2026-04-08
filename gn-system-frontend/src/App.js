import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import Layout from './components/common/Layout';

// Auth Pages
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';

// Citizen Pages
import CitizenDashboard from './pages/citizen/CitizenDashboard';
import MyAppointments from './pages/citizen/MyAppointments';
import AppointmentQR from './pages/citizen/AppointmentQR';
import DocumentRequest from './pages/citizen/DocumentRequest';
import MyDocuments from './pages/citizen/MyDocuments';
import QueueStatus from './pages/citizen/QueueStatus';
import BroadcastFeed from './pages/citizen/BroadcastFeed';
import CitizenProfile from './pages/citizen/CitizenProfile';

// GN Pages
import GNDashboard from './pages/gn/GNDashboard';
import GNAppointments from './pages/gn/GNAppointments';
import QRScanner from './pages/gn/QRScanner';
import GNDocumentReview from './pages/gn/GNDocumentReview';
import GNQueueManager from './pages/gn/GNQueueManager';
import GNBroadcast from './pages/gn/GNBroadcast';
import GNMFASetup from './pages/gn/GNMFASetup';

// Route Guards
const PrivateRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <div>Loading...</div>;
  }

  return isAuthenticated ? children : <Navigate to="/auth/login" />;
};

const RoleRoute = ({ children, allowedRoles }) => {
  const { user } = useAuth();

  if (!user || !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" />;
  }

  return children;
};

function App() {
  return (
    <AppProvider>
      <AuthProvider>
        <Router>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<Navigate to="/auth/login" replace />} />

          {/* Auth Routes */}
          <Route path="/auth/login" element={<LoginPage />} />
          <Route path="/auth/register" element={<RegisterPage />} />

          {/* Protected Routes */}
          <Route path="/dashboard" element={
            <PrivateRoute>
              <Layout />
            </PrivateRoute>
          }>
            {/* Citizen Routes */}
            <Route path="citizen" element={
              <RoleRoute allowedRoles={['citizen']}>
                <CitizenDashboard />
              </RoleRoute>
            } />
            <Route path="citizen/appointments" element={
              <RoleRoute allowedRoles={['citizen']}>
                <MyAppointments />
              </RoleRoute>
            } />
            <Route path="citizen/appointment-qr" element={
              <RoleRoute allowedRoles={['citizen']}>
                <AppointmentQR />
              </RoleRoute>
            } />
            <Route path="citizen/document-request" element={
              <RoleRoute allowedRoles={['citizen']}>
                <DocumentRequest />
              </RoleRoute>
            } />
            <Route path="citizen/documents" element={
              <RoleRoute allowedRoles={['citizen']}>
                <MyDocuments />
              </RoleRoute>
            } />
            <Route path="citizen/queue" element={
              <RoleRoute allowedRoles={['citizen']}>
                <QueueStatus />
              </RoleRoute>
            } />
            <Route path="citizen/broadcast-feed" element={
              <RoleRoute allowedRoles={['citizen']}>
                <BroadcastFeed />
              </RoleRoute>
            } />
            <Route path="citizen/profile" element={
              <RoleRoute allowedRoles={['citizen']}>
                <CitizenProfile />
              </RoleRoute>
            } />

            {/* GN Routes */}
            <Route path="gn" element={
              <RoleRoute allowedRoles={['gn']}>
                <GNDashboard />
              </RoleRoute>
            } />
            <Route path="gn/appointments" element={
              <RoleRoute allowedRoles={['gn']}>
                <GNAppointments />
              </RoleRoute>
            } />
            <Route path="gn/qr-scanner" element={
              <RoleRoute allowedRoles={['gn']}>
                <QRScanner />
              </RoleRoute>
            } />
            <Route path="gn/document-review" element={
              <RoleRoute allowedRoles={['gn']}>
                <GNDocumentReview />
              </RoleRoute>
            } />
            <Route path="gn/queue-manager" element={
              <RoleRoute allowedRoles={['gn']}>
                <GNQueueManager />
              </RoleRoute>
            } />
            <Route path="gn/broadcast" element={
              <RoleRoute allowedRoles={['gn']}>
                <GNBroadcast />
              </RoleRoute>
            } />
            <Route path="gn/mfa-setup" element={
              <RoleRoute allowedRoles={['gn']}>
                <GNMFASetup />
              </RoleRoute>
            } />
          </Route>

          {/* Fallback Route */}
          <Route path="*" element={<div>Page not found</div>} />
        </Routes>
      </Router>
    </AuthProvider>
    </AppProvider>
  );
}

export default App;
