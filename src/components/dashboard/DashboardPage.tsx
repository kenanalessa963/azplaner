'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import { useAuthStore } from '@/stores/authStore';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import {
  FileText,
  Users,
  Clock,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  DollarSign,
  BarChart3,
} from 'lucide-react';

interface DashboardStats {
  contracts: {
    total: number;
    contractedHours: number;
    consumedHours: number;
    expectedRevenue: number;
    nearCompletion: Array<{
      id: string;
      companyName: string;
      remainingHours: number;
    }>;
    overConsumed: Array<{
      id: string;
      companyName: string;
      consumedHours: number;
      totalContractedHours: number;
    }>;
  };
  finance: {
    totalRevenue: number;
    totalPayroll: number;
    netProfit: number;
    profitMargin: number;
  };
  employees: {
    total: number;
  };
  shifts: {
    today: number;
    withTimeEntries: number;
  };
  timeEntries: {
    statusBreakdown: Array<{ status: string; count: number }>;
  };
  charts: {
    monthly: Array<{
      month: string;
      revenue: number;
      payroll: number;
      profit: number;
    }>;
    byContract: Array<{
      contractId: string;
      contractName: string;
      revenue: number;
      payroll: number;
    }>;
  };
}

export function DashboardPage() {
  const { user } = useAuthStore();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const data = await api.getDashboardStats();
        setStats(data as DashboardStats);
      } catch (error) {
        console.error('Failed to fetch dashboard stats:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600"></div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Failed to load dashboard data</p>
      </div>
    );
  }

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('de-DE', {
      style: 'currency',
      currency: 'EUR',
    }).format(value);
  };

  const formatHours = (value: number) => {
    return `${Math.round(value)}h`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500">Welcome back, {user?.fullName}</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(stats.finance.totalRevenue)}</div>
            <p className="text-xs text-gray-500">From {stats.contracts.total} active contracts</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Payroll Cost</CardTitle>
            <Users className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(stats.finance.totalPayroll)}</div>
            <p className="text-xs text-gray-500">{stats.employees.total} active employees</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Net Profit</CardTitle>
            {stats.finance.netProfit >= 0 ? (
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            ) : (
              <TrendingDown className="h-4 w-4 text-red-500" />
            )}
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(stats.finance.netProfit)}</div>
            <p className="text-xs text-gray-500">
              {stats.finance.profitMargin.toFixed(1)}% margin
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Contracted Hours</CardTitle>
            <Clock className="h-4 w-4 text-slate-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatHours(stats.contracts.consumedHours)} / {formatHours(stats.contracts.contractedHours)}
            </div>
            <Progress
              value={(stats.contracts.consumedHours / stats.contracts.contractedHours) * 100}
              className="mt-2"
            />
          </CardContent>
        </Card>
      </div>

      {/* Alerts */}
      {(stats.contracts.nearCompletion.length > 0 || stats.contracts.overConsumed.length > 0) && (
        <Card className="border-orange-200 bg-orange-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-orange-700">
              <AlertTriangle className="h-5 w-5" />
              Contract Alerts
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {stats.contracts.overConsumed.map((contract) => (
              <div key={contract.id} className="flex items-center justify-between p-2 bg-red-100 rounded-lg">
                <div>
                  <p className="font-medium text-red-700">{contract.companyName}</p>
                  <p className="text-sm text-red-600">
                    Over by {formatHours(contract.consumedHours - contract.totalContractedHours)}
                  </p>
                </div>
                <Badge variant="destructive">Over Consumed</Badge>
              </div>
            ))}
            {stats.contracts.nearCompletion.map((contract) => (
              <div key={contract.id} className="flex items-center justify-between p-2 bg-orange-100 rounded-lg">
                <div>
                  <p className="font-medium text-orange-700">{contract.companyName}</p>
                  <p className="text-sm text-orange-600">
                    {formatHours(contract.remainingHours)} remaining
                  </p>
                </div>
                <Badge className="bg-orange-500">Near Completion</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Trend */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Monthly Performance
            </CardTitle>
            <CardDescription>Revenue, payroll, and profit over time</CardDescription>
          </CardHeader>
          <CardContent>
            {stats.charts.monthly.length > 0 ? (
              <div className="space-y-4">
                {stats.charts.monthly.slice(-6).map((month) => (
                  <div key={month.month} className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">{month.month}</span>
                      <span className="text-emerald-600 font-medium">
                        {formatCurrency(month.profit)}
                      </span>
                    </div>
                    <div className="flex gap-1 h-4">
                      <div
                        className="bg-emerald-500 rounded-l"
                        style={{ width: `${(month.revenue / (month.revenue || 1)) * 50}%` }}
                      />
                      <div
                        className="bg-orange-400 rounded-r"
                        style={{ width: `${(month.payroll / (month.revenue || 1)) * 50}%` }}
                      />
                    </div>
                  </div>
                ))}
                <div className="flex gap-4 text-xs text-gray-500 pt-2 border-t">
                  <div className="flex items-center gap-1">
                    <div className="w-3 h-3 bg-emerald-500 rounded" />
                    Revenue
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-3 h-3 bg-orange-400 rounded" />
                    Payroll
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-gray-500 text-center py-4">No data available</p>
            )}
          </CardContent>
        </Card>

        {/* Contract Performance */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Contract Performance
            </CardTitle>
            <CardDescription>Revenue and cost by contract</CardDescription>
          </CardHeader>
          <CardContent>
            {stats.charts.byContract.length > 0 ? (
              <div className="space-y-4">
                {stats.charts.byContract.slice(0, 5).map((contract) => (
                  <div key={contract.contractId} className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium truncate max-w-[150px]">
                        {contract.contractName}
                      </span>
                      <span className="text-emerald-600 font-medium">
                        {formatCurrency(contract.revenue - contract.payroll)}
                      </span>
                    </div>
                    <Progress
                      value={(contract.revenue / (contract.revenue + contract.payroll || 1)) * 100}
                      className="h-2"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 text-center py-4">No data available</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Time Entry Status */}
      <Card>
        <CardHeader>
          <CardTitle>Time Entry Status Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {stats.timeEntries.statusBreakdown.map((item) => (
              <div key={item.status} className="text-center p-4 bg-gray-50 rounded-lg">
                <p className="text-2xl font-bold">{item.count}</p>
                <p className="text-sm text-gray-500 capitalize">{item.status.replace('_', ' ')}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
