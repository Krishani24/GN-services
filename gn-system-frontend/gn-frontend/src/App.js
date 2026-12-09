// ── src/App.js ───────────────────────────────────────────────────────────────
import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ChatWidget from './components/ChatWidget';
import './index.css';

// Auth pages
import LoginPage              from './pages/LoginPage';
import RegisterPage           from './pages/RegisterPage';
import OTPVerifyPage          from './pages/OTPVerifyPage';
import RegistrationSuccessPage from './pages/RegistrationSuccessPage';

// Citizen pages
import CitizenDashboard       from './pages/citizen/CitizenDashboard';
import ApplyServicePage       from './pages/citizen/ApplyServicePage';
import CitizenProfilePage     from './pages/citizen/CitizenProfilePage';
import CitizenApplications    from './pages/citizen/CitizenApplications';
import CitizenDocuments       from './pages/citizen/CitizenDocuments';
import CitizenAppointmentsPage from './pages/citizen/CitizenAppointmentsPage';
import CitizenQueueStatus     from './pages/citizen/CitizenQueueStatus';
import CitizenRequestsPage    from './pages/citizen/CitizenRequestsPage';
import CitizenMeetingPage     from './pages/citizen/CitizenMeetingPage';

// Officer pages
import OfficerDashboard       from './pages/officer/OfficerDashboard';
import OfficerQueueControl    from './pages/officer/OfficerQueueControl';
import OfficerRequestsQueue   from './pages/officer/OfficerRequestsQueue';
import OfficerMeetingPage     from './pages/officer/OfficerMeetingPage';
import OfficerProfilePage     from './pages/officer/OfficerProfilePage';
import OfficerApplications    from './pages/officer/OfficerApplications';
import OfficerAppointments    from './pages/officer/OfficerAppointments';
import OfficerBroadcast       from './pages/officer/OfficerBroadcast';
import OfficerQrScan          from './pages/officer/OfficerQrScan';
import OfficerCitizensPage    from './pages/officer/OfficerCitizensPage';

// Admin pages
import AdminDashboard         from './pages/admin/AdminDashboard';
import GNDivisionMapPage      from './pages/admin/GNDivisionMapPage';

// ── Protected route wrapper ───────────────────────────────────────────────────
function Protected({ children, allowedRole }) {
  const { role, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!role)   return <Navigate to="/login" replace />;
  if (allowedRole && role !== allowedRole) return <Navigate to={`/${role}/dashboard`} replace />;
  return children;
}

// Only citizens get the assistant widget — officers/admins have their own tools.
function CitizenChatGate() {
  const { role } = useAuth();
  return role === 'citizen' ? <ChatWidget /> : null;
}

function FullPageLoader() {
  return (
    <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'#f0f3ff' }}>
      <div style={{ textAlign:'center' }}>
        <div style={{ width:48,height:48,borderRadius:'50%',border:'3px solid #dee8ff',borderTopColor:'#0d2348',animation:'spin 0.7s linear infinite',margin:'0 auto 16px' }}/>
        <div style={{ fontSize:12,fontWeight:700,letterSpacing:'0.15em',color:'#75777f' }}>LOADING GOVPORTAL LK…</div>
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    </div>
  );
}

// ── App ───────────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <ThemeProvider>
    <AuthProvider>
      <BrowserRouter>
        <Routes>

          {/* Public routes */}
          <Route path="/"              element={<Navigate to="/login" replace />} />
          <Route path="/login"         element={<LoginPage />} />
          <Route path="/register"      element={<RegisterPage />} />
          <Route path="/verify-otp"    element={<OTPVerifyPage />} />
          <Route path="/register/success" element={<RegistrationSuccessPage />} />

          {/* Citizen routes */}
          <Route path="/citizen/dashboard" element={
            <Protected allowedRole="citizen"><CitizenDashboard /></Protected>
          }/>
          <Route path="/citizen/apply/:type" element={
            <Protected allowedRole="citizen"><ApplyServicePage /></Protected>
          }/>
          <Route path="/citizen/applications" element={
            <Protected allowedRole="citizen"><CitizenApplications /></Protected>
          }/>
          <Route path="/citizen/appointments" element={
            <Protected allowedRole="citizen"><CitizenAppointmentsPage /></Protected>
          }/>
          <Route path="/citizen/documents" element={
            <Protected allowedRole="citizen"><CitizenDocuments /></Protected>
          }/>
          <Route path="/citizen/documents/:id" element={
            <Protected allowedRole="citizen"><CitizenDocuments /></Protected>
          }/>
          <Route path="/citizen/profile" element={
            <Protected allowedRole="citizen"><CitizenProfilePage /></Protected>
          }/>
          <Route path="/citizen/queue" element={
            <Protected allowedRole="citizen"><CitizenQueueStatus /></Protected>
          }/>
          <Route path="/citizen/requests" element={
            <Protected allowedRole="citizen"><CitizenRequestsPage /></Protected>
          }/>
          <Route path="/citizen/meetings" element={
            <Protected allowedRole="citizen"><CitizenMeetingPage /></Protected>
          }/>

          {/* Officer routes */}
          <Route path="/officer/dashboard" element={
            <Protected allowedRole="gn"><OfficerDashboard /></Protected>
          }/>
          <Route path="/officer/applications" element={
            <Protected allowedRole="gn"><OfficerApplications /></Protected>
          }/>
          <Route path="/officer/appointments" element={
            <Protected allowedRole="gn"><OfficerAppointments /></Protected>
          }/>
          <Route path="/officer/queue" element={
            <Protected allowedRole="gn"><OfficerQueueControl /></Protected>
          }/>
          <Route path="/officer/requests" element={
            <Protected allowedRole="gn"><OfficerRequestsQueue /></Protected>
          }/>
          <Route path="/officer/meetings" element={
            <Protected allowedRole="gn"><OfficerMeetingPage /></Protected>
          }/>
          <Route path="/officer/broadcast" element={
            <Protected allowedRole="gn"><OfficerBroadcast /></Protected>
          }/>
          <Route path="/officer/qr-scan" element={
            <Protected allowedRole="gn"><OfficerQrScan /></Protected>
          }/>
          <Route path="/officer/profile" element={
            <Protected allowedRole="gn"><OfficerProfilePage /></Protected>
          }/>
          <Route path="/officer/citizens" element={
            <Protected allowedRole="gn"><OfficerCitizensPage /></Protected>
          }/>

          {/* Admin routes */}
          <Route path="/admin/dashboard" element={
            <Protected allowedRole="admin"><AdminDashboard /></Protected>
          }/>
          <Route path="/admin/gn-map" element={
            <Protected allowedRole="admin"><GNDivisionMapPage /></Protected>
          }/>
          <Route path="/admin/*" element={
            <Protected allowedRole="admin"><AdminDashboard /></Protected>
          }/>

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/login" replace />} />

        </Routes>
        <CitizenChatGate />
      </BrowserRouter>
    </AuthProvider>
    </ThemeProvider>
  );
}
