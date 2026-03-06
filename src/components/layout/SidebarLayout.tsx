'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/stores/authStore';
import { api } from '@/lib/api/client';
import {
  LayoutDashboard,
  FileText,
  Users,
  Calendar,
  Clock,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Shield,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

const adminNavItems = [
  { href: '/?page=dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/?page=contracts', label: 'Contracts', icon: FileText },
  { href: '/?page=employees', label: 'Employees', icon: Users },
  { href: '/?page=shifts', label: 'Shifts', icon: Calendar },
  { href: '/?page=time-entries', label: 'Time Entries', icon: Clock },
  { href: '/?page=reports', label: 'Reports', icon: BarChart3 },
  { href: '/?page=settings', label: 'Settings', icon: Settings },
];

const employeeNavItems = [
  { href: '/?page=dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/?page=my-shifts', label: 'My Shifts', icon: Calendar },
  { href: '/?page=my-time', label: 'My Time', icon: Clock },
];

export function SidebarLayout({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, logout, checkAuth } = useAuthStore();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    // Initialize auth state on mount
    const token = localStorage.getItem('accessToken');
    if (token) {
      api.setAccessToken(token);
      checkAuth();
    }
  }, [checkAuth]);

  useEffect(() => {
    // Check auth on mount
    if (!isAuthenticated) {
      const token = localStorage.getItem('accessToken');
      if (token) {
        api.setAccessToken(token);
        checkAuth();
      }
    }
  }, [isAuthenticated, checkAuth]);

  const handleLogout = async () => {
    await logout();
    window.location.href = '/';
  };

  const navItems = user?.role === 'admin' ? adminNavItems : employeeNavItems;

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase();
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed top-0 left-0 z-50 h-full w-64 bg-slate-900 text-white transform transition-transform duration-200 lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-center justify-between h-16 px-4 border-b border-slate-700">
          <div className="flex items-center gap-2">
            <Shield className="h-8 w-8 text-emerald-400" />
            <span className="font-bold text-lg">AZ Security</span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden text-white hover:bg-slate-700"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || (item.href.includes('dashboard') && pathname === '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                )}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-700">
          <div className="flex items-center gap-3 mb-4">
            <Avatar className="h-10 w-10 bg-emerald-600">
              <AvatarFallback className="bg-emerald-600 text-white">
                {user?.fullName ? getInitials(user.fullName) : 'U'}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{user?.fullName}</p>
              <p className="text-xs text-slate-400 capitalize">{user?.role}</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full border-slate-600 text-slate-300 hover:bg-slate-800 hover:text-white"
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4 mr-2" />
            Logout
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <div className="lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b shadow-sm flex items-center px-4 lg:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-lg font-semibold text-gray-900">
              AZ Security Plan
            </h1>
          </div>
        </header>

        {/* Page content */}
        <main className="p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
