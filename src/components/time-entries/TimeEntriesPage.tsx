'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Plus, Search, Clock, Calendar, Euro } from 'lucide-react';

interface TimeEntry {
  id: string;
  employeeId: string;
  contractId: string;
  actualStart: string;
  actualEnd: string;
  breakMinutes: number;
  workedMinutes: number;
  workedHoursDecimal: number;
  status: string;
  employeeHourlyRate: number;
  employeePayment: number;
  clientRevenueGenerated: number;
  plannedMinutes?: number;
  differenceMinutes?: number;
  employee?: {
    id: string;
    fullName: string;
  };
  contract?: {
    id: string;
    companyName: string;
  };
  shift?: {
    id: string;
    employeeHourlyRate: number;
  };
}

interface Contract {
  id: string;
  companyName: string;
}

export function TimeEntriesPage() {
  const { user } = useAuthStore();
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    contractId: '',
    actualStart: '',
    actualEnd: '',
    breakMinutes: '0',
    hourlyRate: '', // Optional manual rate for unassigned entries
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [entriesData, contractsData] = await Promise.all([
        api.getTimeEntries(),
        api.getContracts(),
      ]);
      setTimeEntries(entriesData.timeEntries as TimeEntry[]);
      setContracts((contractsData.contracts as Contract[]).map((c) => ({
        id: c.id,
        companyName: c.companyName,
      })));
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    
    try {
      const data: Record<string, unknown> = {
        contractId: formData.contractId,
        actualStart: new Date(formData.actualStart).toISOString(),
        actualEnd: new Date(formData.actualEnd).toISOString(),
        breakMinutes: parseInt(formData.breakMinutes),
      };

      // Include manual hourly rate if provided
      if (formData.hourlyRate) {
        data.hourlyRate = parseFloat(formData.hourlyRate);
      }

      await api.createTimeEntry(data);
      setDialogOpen(false);
      fetchData();

      // Reset form
      setFormData({
        contractId: '',
        actualStart: '',
        actualEnd: '',
        breakMinutes: '0',
        hourlyRate: '',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create time entry';
      setError(message);
    }
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h ${mins}m`;
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('de-DE', {
      style: 'currency',
      currency: 'EUR',
    }).format(value);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'matched':
        return <Badge className="bg-emerald-500">Matched</Badge>;
      case 'minor_diff':
        return <Badge className="bg-yellow-500">Minor Diff</Badge>;
      case 'major_diff':
        return <Badge variant="destructive">Major Diff</Badge>;
      case 'unassigned':
        return <Badge variant="secondary">Unassigned</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const filteredEntries = timeEntries.filter((entry) => {
    const matchesSearch =
      entry.contract?.companyName.toLowerCase().includes(search.toLowerCase()) ||
      entry.employee?.fullName.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'all' || entry.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Time Entries</h1>
          <p className="text-gray-500">Track and manage worked hours</p>
        </div>
        <Button onClick={() => setDialogOpen(true)} className="bg-emerald-600 hover:bg-emerald-700">
          <Plus className="h-4 w-4 mr-2" />
          Add Time Entry
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Search entries..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="matched">Matched</SelectItem>
            <SelectItem value="minor_diff">Minor Diff</SelectItem>
            <SelectItem value="major_diff">Major Diff</SelectItem>
            <SelectItem value="unassigned">Unassigned</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-4">
        {filteredEntries.map((entry) => (
          <Card key={entry.id}>
            <CardContent className="pt-4">
              <div className="flex flex-col md:flex-row justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-gray-500" />
                    <span className="font-medium">{formatDateTime(entry.actualStart)}</span>
                    <span className="text-gray-400">-</span>
                    <span>{formatDateTime(entry.actualEnd)}</span>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-gray-600">
                    {user?.role === 'admin' && (
                      <span>
                        <strong>Employee:</strong> {entry.employee?.fullName}
                      </span>
                    )}
                    <span>
                      <strong>Contract:</strong> {entry.contract?.companyName}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <span>
                      <Clock className="h-3 w-3 inline mr-1" />
                      {formatDuration(entry.workedMinutes)}
                    </span>
                    {entry.plannedMinutes && (
                      <span className="text-gray-500">
                        Planned: {formatDuration(entry.plannedMinutes)}
                      </span>
                    )}
                    {entry.differenceMinutes !== undefined && entry.differenceMinutes !== 0 && (
                      <span
                        className={
                          entry.differenceMinutes > 0 ? 'text-emerald-600' : 'text-red-600'
                        }
                      >
                        {entry.differenceMinutes > 0 ? '+' : ''}
                        {formatDuration(entry.differenceMinutes)}
                      </span>
                    )}
                    <span className="text-emerald-600">
                      <Euro className="h-3 w-3 inline mr-1" />
                      {formatCurrency(entry.employeeHourlyRate)}/hr
                    </span>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="text-right">
                    {getStatusBadge(entry.status)}
                    <div className="mt-2 space-y-1 text-sm">
                      <p>
                        <span className="text-gray-500">Revenue: </span>
                        <span className="text-emerald-600 font-medium">
                          {formatCurrency(entry.clientRevenueGenerated)}
                        </span>
                      </p>
                      <p>
                        <span className="text-gray-500">Pay: </span>
                        <span className="text-orange-500 font-medium">
                          {formatCurrency(entry.employeePayment)}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Time Entry</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 text-sm text-red-600 bg-red-50 rounded-lg border border-red-200">
                {error}
              </div>
            )}
            <div>
              <Label htmlFor="contractId">Contract</Label>
              <Select
                value={formData.contractId}
                onValueChange={(value) => setFormData({ ...formData, contractId: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select contract" />
                </SelectTrigger>
                <SelectContent>
                  {contracts.map((contract) => (
                    <SelectItem key={contract.id} value={contract.id}>
                      {contract.companyName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="actualStart">Start Time</Label>
                <Input
                  id="actualStart"
                  type="datetime-local"
                  value={formData.actualStart}
                  onChange={(e) => setFormData({ ...formData, actualStart: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label htmlFor="actualEnd">End Time</Label>
                <Input
                  id="actualEnd"
                  type="datetime-local"
                  value={formData.actualEnd}
                  onChange={(e) => setFormData({ ...formData, actualEnd: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="breakMinutes">Break (minutes)</Label>
                <Input
                  id="breakMinutes"
                  type="number"
                  value={formData.breakMinutes}
                  onChange={(e) => setFormData({ ...formData, breakMinutes: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="hourlyRate">Hourly Rate (€) - Optional</Label>
                <Input
                  id="hourlyRate"
                  type="number"
                  step="0.5"
                  placeholder="e.g. 16.00"
                  value={formData.hourlyRate}
                  onChange={(e) => setFormData({ ...formData, hourlyRate: e.target.value })}
                />
              </div>
            </div>
            <p className="text-sm text-gray-500 bg-blue-50 p-3 rounded-lg">
              If a matching planned shift is found, the hourly rate will be automatically set from that shift.
              Only provide a manual rate if no matching shift exists.
            </p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700">
                Submit
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
