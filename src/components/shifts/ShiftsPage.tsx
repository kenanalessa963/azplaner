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
import { Plus, Pencil, Trash2, Search, Calendar, Clock, Euro } from 'lucide-react';

interface Shift {
  id: string;
  contractId: string;
  employeeId: string;
  plannedStart: string;
  plannedEnd: string;
  employeeHourlyRate: number;
  breakMinutes: number;
  plannedMinutes: number;
  contract?: {
    id: string;
    companyName: string;
    locationName: string;
  };
  employee?: {
    id: string;
    fullName: string;
    username: string;
  };
  timeEntry?: {
    id: string;
    status: string;
    workedMinutes: number;
    differenceMinutes: number;
  };
}

interface Contract {
  id: string;
  companyName: string;
}

interface Employee {
  id: string;
  fullName: string;
}

// Default hourly rates for different shift types
const DEFAULT_RATES = {
  morning: 16.0,
  evening: 17.0,
  night: 20.0,
  weekend: 18.0,
};

export function ShiftsPage() {
  const { user } = useAuthStore();
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [formData, setFormData] = useState({
    contractId: '',
    employeeId: '',
    plannedStart: '',
    plannedEnd: '',
    breakMinutes: '30',
    employeeHourlyRate: '16',
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [shiftsData, contractsData, employeesData] = await Promise.all([
        api.getShifts(),
        api.getContracts(),
        api.getUsers({ role: 'employee' }),
      ]);
      setShifts(shiftsData.shifts as Shift[]);
      setContracts((contractsData.contracts as Contract[]).map((c) => ({
        id: c.id,
        companyName: c.companyName,
      })));
      setEmployees(employeesData.users as Employee[]);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  // Suggest hourly rate based on shift time
  const suggestHourlyRate = (startDateTime: string) => {
    if (!startDateTime) return DEFAULT_RATES.morning.toString();
    
    const date = new Date(startDateTime);
    const hour = date.getHours();
    const dayOfWeek = date.getDay();
    
    // Weekend rate
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      return DEFAULT_RATES.weekend.toString();
    }
    // Night shift (22:00 - 06:00)
    if (hour >= 22 || hour < 6) {
      return DEFAULT_RATES.night.toString();
    }
    // Evening shift (14:00 - 22:00)
    if (hour >= 14) {
      return DEFAULT_RATES.evening.toString();
    }
    // Morning shift (06:00 - 14:00)
    return DEFAULT_RATES.morning.toString();
  };

  const handleOpenDialog = (shift?: Shift) => {
    if (shift) {
      setEditingShift(shift);
      setFormData({
        contractId: shift.contractId,
        employeeId: shift.employeeId,
        plannedStart: new Date(shift.plannedStart).toISOString().slice(0, 16),
        plannedEnd: new Date(shift.plannedEnd).toISOString().slice(0, 16),
        breakMinutes: shift.breakMinutes.toString(),
        employeeHourlyRate: shift.employeeHourlyRate.toString(),
      });
    } else {
      setEditingShift(null);
      setFormData({
        contractId: '',
        employeeId: '',
        plannedStart: '',
        plannedEnd: '',
        breakMinutes: '30',
        employeeHourlyRate: DEFAULT_RATES.morning.toString(),
      });
    }
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const data = {
        contractId: formData.contractId,
        employeeId: formData.employeeId,
        plannedStart: new Date(formData.plannedStart).toISOString(),
        plannedEnd: new Date(formData.plannedEnd).toISOString(),
        breakMinutes: parseInt(formData.breakMinutes),
        employeeHourlyRate: parseFloat(formData.employeeHourlyRate),
      };

      if (editingShift) {
        await api.updateShift(editingShift.id, data);
      } else {
        await api.createShift(data);
      }

      setDialogOpen(false);
      fetchData();
    } catch (error) {
      console.error('Failed to save shift:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this shift?')) {
      try {
        await api.deleteShift(id);
        fetchData();
      } catch (error) {
        console.error('Failed to delete shift:', error);
      }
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

  const getStatusBadge = (status?: string) => {
    if (!status) return null;
    switch (status) {
      case 'matched':
        return <Badge className="bg-emerald-500">Matched</Badge>;
      case 'minor_diff':
        return <Badge className="bg-yellow-500">Minor Diff</Badge>;
      case 'major_diff':
        return <Badge variant="destructive">Major Diff</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const filteredShifts = shifts.filter(
    (s) =>
      s.contract?.companyName.toLowerCase().includes(search.toLowerCase()) ||
      s.employee?.fullName.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Planned Shifts</h1>
          <p className="text-gray-500">Schedule shifts with hourly rates per assignment</p>
        </div>
        {user?.role === 'admin' && (
          <Button onClick={() => handleOpenDialog()} className="bg-emerald-600 hover:bg-emerald-700">
            <Plus className="h-4 w-4 mr-2" />
            Add Shift
          </Button>
        )}
      </div>

      <div className="flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Search shifts..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      <div className="grid gap-4">
        {filteredShifts.map((shift) => (
          <Card key={shift.id}>
            <CardContent className="pt-4">
              <div className="flex flex-col md:flex-row justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-gray-500" />
                    <span className="font-medium">{formatDateTime(shift.plannedStart)}</span>
                    <span className="text-gray-400">-</span>
                    <span>{formatDateTime(shift.plannedEnd)}</span>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-gray-600">
                    <span>
                      <strong>Contract:</strong> {shift.contract?.companyName}
                    </span>
                    <span>
                      <strong>Employee:</strong> {shift.employee?.fullName}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <span>
                      <Clock className="h-3 w-3 inline mr-1" />
                      {formatDuration(shift.plannedMinutes)}
                    </span>
                    <span>Break: {shift.breakMinutes}m</span>
                    <span className="text-emerald-600 font-medium">
                      <Euro className="h-3 w-3 inline mr-1" />
                      {formatCurrency(shift.employeeHourlyRate)}/hr
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {shift.timeEntry ? (
                    <div className="text-right">
                      {getStatusBadge(shift.timeEntry.status)}
                      <p className="text-sm text-gray-500 mt-1">
                        Actual: {formatDuration(shift.timeEntry.workedMinutes)}
                      </p>
                    </div>
                  ) : (
                    <Badge variant="outline">Pending</Badge>
                  )}
                  {user?.role === 'admin' && !shift.timeEntry && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleOpenDialog(shift)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(shift.id)}
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingShift ? 'Edit Shift' : 'Add New Shift'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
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
            <div>
              <Label htmlFor="employeeId">Employee</Label>
              <Select
                value={formData.employeeId}
                onValueChange={(value) => setFormData({ ...formData, employeeId: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select employee" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="plannedStart">Start Time</Label>
                <Input
                  id="plannedStart"
                  type="datetime-local"
                  value={formData.plannedStart}
                  onChange={(e) => {
                    const newStart = e.target.value;
                    setFormData({ 
                      ...formData, 
                      plannedStart: newStart,
                      // Auto-suggest rate based on start time
                      employeeHourlyRate: suggestHourlyRate(newStart),
                    });
                  }}
                  required
                />
              </div>
              <div>
                <Label htmlFor="plannedEnd">End Time</Label>
                <Input
                  id="plannedEnd"
                  type="datetime-local"
                  value={formData.plannedEnd}
                  onChange={(e) => setFormData({ ...formData, plannedEnd: e.target.value })}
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
                <Label htmlFor="employeeHourlyRate">Hourly Rate (€)</Label>
                <Input
                  id="employeeHourlyRate"
                  type="number"
                  step="0.5"
                  value={formData.employeeHourlyRate}
                  onChange={(e) => setFormData({ ...formData, employeeHourlyRate: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="text-sm text-gray-500 bg-gray-50 p-3 rounded-lg">
              <p className="font-medium mb-1">Suggested Rates:</p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <span>Morning (6-14): €{DEFAULT_RATES.morning}/hr</span>
                <span>Evening (14-22): €{DEFAULT_RATES.evening}/hr</span>
                <span>Night (22-6): €{DEFAULT_RATES.night}/hr</span>
                <span>Weekend: €{DEFAULT_RATES.weekend}/hr</span>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700">
                {editingShift ? 'Update' : 'Create'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
