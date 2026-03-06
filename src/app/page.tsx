'use client';

import { use } from 'react';
import { useAuthStore } from '@/stores/authStore';
import { LoginForm } from '@/components/auth/LoginForm';
import { SidebarLayout } from '@/components/layout/SidebarLayout';
import { DashboardPage } from '@/components/dashboard/DashboardPage';
import { ContractsPage } from '@/components/contracts/ContractsPage';
import { EmployeesPage } from '@/components/employees/EmployeesPage';
import { ShiftsPage } from '@/components/shifts/ShiftsPage';
import { TimeEntriesPage } from '@/components/time-entries/TimeEntriesPage';
import { ReportsPage } from '@/components/reports/ReportsPage';

export default function Home({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const params = use(searchParams);
  const { isAuthenticated, user } = useAuthStore();
  const page = params.page || 'dashboard';

  // Show login form if not authenticated
  if (!isAuthenticated) {
    return <LoginForm />;
  }

  // Render the appropriate page based on the query parameter
  const renderPage = () => {
    // Admin pages
    if (user?.role === 'admin') {
      switch (page) {
        case 'dashboard':
          return <DashboardPage />;
        case 'contracts':
          return <ContractsPage />;
        case 'employees':
          return <EmployeesPage />;
        case 'shifts':
          return <ShiftsPage />;
        case 'time-entries':
          return <TimeEntriesPage />;
        case 'reports':
          return <ReportsPage />;
        case 'settings':
          return <SettingsPage />;
        default:
          return <DashboardPage />;
      }
    }

    // Employee pages
    switch (page) {
      case 'dashboard':
        return <EmployeeDashboard />;
      case 'my-shifts':
        return <MyShiftsPage />;
      case 'my-time':
        return <TimeEntriesPage />;
      default:
        return <EmployeeDashboard />;
    }
  };

  return <SidebarLayout>{renderPage()}</SidebarLayout>;
}

// Employee Dashboard Component
function EmployeeDashboard() {
  const { user } = useAuthStore();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Welcome, {user?.fullName}</h1>
        <p className="text-gray-500">Your schedule and time tracking</p>
      </div>
      <TimeEntriesPage />
    </div>
  );
}

// My Shifts Page for employees
function MyShiftsPage() {
  return <ShiftsPage />;
}

// Settings Page
function SettingsPage() {
  const { user, logout } = useAuthStore();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-500">Account and system settings</p>
      </div>

      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4">Account Information</h2>
        <div className="space-y-3">
          <div>
            <label className="text-sm text-gray-500">Username</label>
            <p className="font-medium">{user?.username}</p>
          </div>
          <div>
            <label className="text-sm text-gray-500">Full Name</label>
            <p className="font-medium">{user?.fullName}</p>
          </div>
          <div>
            <label className="text-sm text-gray-500">Role</label>
            <p className="font-medium capitalize">{user?.role}</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4">Rate Information</h2>
        <p className="text-sm text-gray-500 mb-3">
          Your hourly rate is set per shift assignment. Check your scheduled shifts to see your assigned rates.
        </p>
      </div>

      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4">Session</h2>
        <button
          onClick={() => logout()}
          className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600"
        >
          Logout
        </button>
      </div>
    </div>
  );
}
