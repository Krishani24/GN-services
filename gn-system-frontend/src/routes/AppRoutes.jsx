import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
// eslint-disable-next-line no-unused-vars
import { useAuth } from '../context/AuthContext';

// Layouts
import AuthLayout from '../layouts/AuthLayout';
import DashboardLayout from '../layouts/DashboardLayout';

// Auth Pages
import Login from '../pages/auth/Login';
import Register from '../pages/auth/Register';

// Citizen Pages
import CitizenDashboard from '../pages/citizen/CitizenDashboard';
import BookAppointment from '../pages/citizen/BookAppointment';
import MyDocuments from '../pages/citizen/MyDocuments';
import QueueStatus from '../pages/citizen/QueueStatus';
import CitizenProfile from '../pages/citizen/Profile';

// GN Pages
import GNDashboard from '../pages/gn/GNDashboard';
import ManageAppointments from '../pages/gn/ManageAppointments';
import QueueManagement from '../pages/gn/QueueManagement';

// Admin Pages
import AdminDashboard from '../pages/admin/AdminDashboard';
import UserManagement from '../pages/admin/UserManagement';

// Shared Pages
import NotFound from '../pages/shared/NotFound';

// Route Guards
import PrivateRoute from './PrivateRoute';
import RoleRoute from './RoleRoute';

const AppRoutes = () => {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/" element={<Navigate to="/login" replace />} />

      {/* Auth Routes */}
      <Route path="/auth" element={<AuthLayout />}>
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
      </Route>

      {/* Protected Routes */}
      <Route
        path="/dashboard"
        element={
          <PrivateRoute>
            <DashboardLayout />
          </PrivateRoute>
        }
      >
        {/* Citizen Routes */}
        <Route
          path="citizen"
          element={
            <RoleRoute allowedRoles={['citizen']}>
              <CitizenDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="citizen/appointments"
          element={
            <RoleRoute allowedRoles={['citizen']}>
              <BookAppointment />
            </RoleRoute>
          }
        />
        <Route
          path="citizen/documents"
          element={
            <RoleRoute allowedRoles={['citizen']}>
              <MyDocuments />
            </RoleRoute>
          }
        />
        <Route
          path="citizen/queue"
          element={
            <RoleRoute allowedRoles={['citizen']}>
              <QueueStatus />
            </RoleRoute>
          }
        />
        <Route
          path="citizen/profile"
          element={
            <RoleRoute allowedRoles={['citizen']}>
              <CitizenProfile />
            </RoleRoute>
          }
        />

        {/* GN Routes */}
        <Route
          path="gn"
          element={
            <RoleRoute allowedRoles={['gn']}>
              <GNDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="gn/appointments"
          element={
            <RoleRoute allowedRoles={['gn']}>
              <ManageAppointments />
            </RoleRoute>
          }
        />
        <Route
          path="gn/queue"
          element={
            <RoleRoute allowedRoles={['gn']}>
              <QueueManagement />
            </RoleRoute>
          }
        />

        {/* Admin Routes */}
        <Route
          path="admin"
          element={
            <RoleRoute allowedRoles={['admin']}>
              <AdminDashboard />
            </RoleRoute>
          }
        />
        <Route
          path="admin/users"
          element={
            <RoleRoute allowedRoles={['admin']}>
              <UserManagement />
            </RoleRoute>
          }
        />

        {/* Shared Routes */}
      </Route>

      {/* Fallback Routes */}
      <Route path="/login" element={<Navigate to="/auth/login" replace />} />
      <Route path="/register" element={<Navigate to="/auth/register" replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

export default AppRoutes;
