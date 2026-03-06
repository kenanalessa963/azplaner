'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Download, FileText, Users, TrendingUp } from 'lucide-react';

interface ReportData {
  type: string;
  employees?: Array<{
    employee: { fullName: string; hourlyRate: number };
    totalHours: number;
    totalPayment: number;
    entryCount: number;
  }>;
  contracts?: Array<{
    companyName: string;
    totalHours: number;
    totalRevenue: number;
    totalPayroll: number;
    netProfit: number;
    profitMargin: number;
  }>;
  daily?: Array<{
    date: string;
    hours: number;
    revenue: number;
    payroll: number;
    profit: number;
    margin: number;
  }>;
  totals?: {
    totalHours: number;
    totalRevenue: number;
    totalPayroll: number;
    netProfit: number;
  };
  summary?: {
    totalRevenue: number;
    totalPayroll: number;
    netProfit: number;
    profitMargin: number;
  };
}

export function ReportsPage() {
  const { user } = useAuthStore();
  const [reportType, setReportType] = useState('payroll');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchReport = async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = { type: reportType };
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const data = await api.getFinanceReport(params);
      setReportData(data as ReportData);
    } catch (error) {
      console.error('Failed to fetch report:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      fetchReport();
    }
  }, [reportType]);

  const handleExport = async (format: 'csv' | 'excel') => {
    try {
      const params: Record<string, string> = { type: reportType, format };
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const response = await fetch(`/api/reports?${new URLSearchParams(params)}`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('accessToken')}`,
        },
      });

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportType}_report.${format === 'csv' ? 'csv' : 'xlsx'}`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to export report:', error);
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('de-DE', {
      style: 'currency',
      currency: 'EUR',
    }).format(value);
  };

  const formatPercent = (value: number) => {
    return `${value.toFixed(1)}%`;
  };

  if (user?.role !== 'admin') {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Access denied. Admin only.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
        <p className="text-gray-500">Financial reports and analytics</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Report Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col md:flex-row gap-4">
            <div className="w-full md:w-48">
              <label className="text-sm font-medium">Report Type</label>
              <Select value={reportType} onValueChange={setReportType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="payroll">Payroll Report</SelectItem>
                  <SelectItem value="contracts">Contract Report</SelectItem>
                  <SelectItem value="profit">Profit Report</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full md:w-48">
              <label className="text-sm font-medium">Start Date</label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="w-full md:w-48">
              <label className="text-sm font-medium">End Date</label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <div className="flex items-end gap-2">
              <Button onClick={fetchReport} className="bg-emerald-600 hover:bg-emerald-700">
                Generate
              </Button>
              <Button variant="outline" onClick={() => handleExport('csv')}>
                <Download className="h-4 w-4 mr-2" />
                CSV
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="text-center py-12">Loading report...</div>
      ) : reportData ? (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500">Total Hours</p>
                    <p className="text-2xl font-bold">
                      {reportData.totals?.totalHours?.toFixed(1) || 0}h
                    </p>
                  </div>
                  <Clock className="h-8 w-8 text-gray-400" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500">Total Revenue</p>
                    <p className="text-2xl font-bold text-emerald-600">
                      {formatCurrency(reportData.totals?.totalRevenue || reportData.summary?.totalRevenue || 0)}
                    </p>
                  </div>
                  <TrendingUp className="h-8 w-8 text-emerald-400" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500">Total Payroll</p>
                    <p className="text-2xl font-bold text-orange-500">
                      {formatCurrency(reportData.totals?.totalPayroll || reportData.summary?.totalPayroll || 0)}
                    </p>
                  </div>
                  <Users className="h-8 w-8 text-orange-400" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500">Net Profit</p>
                    <p className="text-2xl font-bold">
                      {formatCurrency(reportData.totals?.netProfit || reportData.summary?.netProfit || 0)}
                    </p>
                  </div>
                  <FileText className="h-8 w-8 text-gray-400" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Report Table */}
          <Card>
            <CardHeader>
              <CardTitle>
                {reportType === 'payroll' && 'Employee Payroll'}
                {reportType === 'contracts' && 'Contract Performance'}
                {reportType === 'profit' && 'Daily Profit Breakdown'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                {reportType === 'payroll' && reportData.employees && (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Rate</TableHead>
                        <TableHead>Hours</TableHead>
                        <TableHead>Entries</TableHead>
                        <TableHead className="text-right">Payment</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reportData.employees.map((emp, i) => (
                        <TableRow key={i}>
                          <TableCell className="font-medium">
                            {emp.employee?.fullName || 'N/A'}
                          </TableCell>
                          <TableCell>{formatCurrency(emp.employee?.hourlyRate || 0)}/hr</TableCell>
                          <TableCell>{emp.totalHours.toFixed(1)}h</TableCell>
                          <TableCell>{emp.entryCount}</TableCell>
                          <TableCell className="text-right font-medium">
                            {formatCurrency(emp.totalPayment)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}

                {reportType === 'contracts' && reportData.contracts && (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Contract</TableHead>
                        <TableHead>Hours</TableHead>
                        <TableHead className="text-right">Revenue</TableHead>
                        <TableHead className="text-right">Payroll</TableHead>
                        <TableHead className="text-right">Profit</TableHead>
                        <TableHead className="text-right">Margin</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reportData.contracts.map((contract, i) => (
                        <TableRow key={i}>
                          <TableCell className="font-medium">{contract.companyName}</TableCell>
                          <TableCell>{contract.totalHours.toFixed(1)}h</TableCell>
                          <TableCell className="text-right text-emerald-600">
                            {formatCurrency(contract.totalRevenue)}
                          </TableCell>
                          <TableCell className="text-right text-orange-500">
                            {formatCurrency(contract.totalPayroll)}
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            {formatCurrency(contract.netProfit)}
                          </TableCell>
                          <TableCell className="text-right">
                            {formatPercent(contract.profitMargin)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}

                {reportType === 'profit' && reportData.daily && (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Hours</TableHead>
                        <TableHead className="text-right">Revenue</TableHead>
                        <TableHead className="text-right">Payroll</TableHead>
                        <TableHead className="text-right">Profit</TableHead>
                        <TableHead className="text-right">Margin</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reportData.daily.map((day, i) => (
                        <TableRow key={i}>
                          <TableCell className="font-medium">{day.date}</TableCell>
                          <TableCell>{day.hours.toFixed(1)}h</TableCell>
                          <TableCell className="text-right text-emerald-600">
                            {formatCurrency(day.revenue)}
                          </TableCell>
                          <TableCell className="text-right text-orange-500">
                            {formatCurrency(day.payroll)}
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            {formatCurrency(day.profit)}
                          </TableCell>
                          <TableCell className="text-right">{formatPercent(day.margin)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}

function Clock({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}
