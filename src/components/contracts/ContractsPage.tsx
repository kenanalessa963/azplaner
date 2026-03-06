'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Pencil, Trash2, Search } from 'lucide-react';

interface Contract {
  id: string;
  companyName: string;
  locationName: string;
  clientHourlyRate: number;
  totalContractedHours: number;
  consumedHours: number;
  remainingHours: number;
  status: string;
  startDate: string;
  endDate: string;
  notes?: string;
  totalRevenueGenerated?: number;
  totalPayrollCost?: number;
  netProfit?: number;
}

export function ContractsPage() {
  const { user } = useAuthStore();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<Contract | null>(null);
  const [formData, setFormData] = useState({
    companyName: '',
    locationName: '',
    clientHourlyRate: '',
    totalContractedHours: '',
    startDate: '',
    endDate: '',
    notes: '',
  });

  useEffect(() => {
    fetchContracts();
  }, []);

  const fetchContracts = async () => {
    try {
      const data = await api.getContracts();
      setContracts(data.contracts as Contract[]);
    } catch (error) {
      console.error('Failed to fetch contracts:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (contract?: Contract) => {
    if (contract) {
      setEditingContract(contract);
      setFormData({
        companyName: contract.companyName,
        locationName: contract.locationName,
        clientHourlyRate: contract.clientHourlyRate.toString(),
        totalContractedHours: contract.totalContractedHours.toString(),
        startDate: contract.startDate.split('T')[0],
        endDate: contract.endDate.split('T')[0],
        notes: contract.notes || '',
      });
    } else {
      setEditingContract(null);
      setFormData({
        companyName: '',
        locationName: '',
        clientHourlyRate: '',
        totalContractedHours: '',
        startDate: '',
        endDate: '',
        notes: '',
      });
    }
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const data = {
        companyName: formData.companyName,
        locationName: formData.locationName,
        clientHourlyRate: parseFloat(formData.clientHourlyRate),
        totalContractedHours: parseInt(formData.totalContractedHours),
        startDate: formData.startDate,
        endDate: formData.endDate,
        notes: formData.notes,
      };

      if (editingContract) {
        await api.updateContract(editingContract.id, data);
      } else {
        await api.createContract(data);
      }

      setDialogOpen(false);
      fetchContracts();
    } catch (error) {
      console.error('Failed to save contract:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this contract?')) {
      try {
        await api.deleteContract(id);
        fetchContracts();
      } catch (error) {
        console.error('Failed to delete contract:', error);
      }
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge className="bg-emerald-500">Active</Badge>;
      case 'completed':
        return <Badge className="bg-slate-500">Completed</Badge>;
      case 'over_consumed':
        return <Badge variant="destructive">Over Consumed</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('de-DE', {
      style: 'currency',
      currency: 'EUR',
    }).format(value);
  };

  const filteredContracts = contracts.filter(
    (c) =>
      c.companyName.toLowerCase().includes(search.toLowerCase()) ||
      c.locationName.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Contracts</h1>
          <p className="text-gray-500">Manage client contracts and hours</p>
        </div>
        {user?.role === 'admin' && (
          <Button onClick={() => handleOpenDialog()} className="bg-emerald-600 hover:bg-emerald-700">
            <Plus className="h-4 w-4 mr-2" />
            Add Contract
          </Button>
        )}
      </div>

      <div className="flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Search contracts..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      <div className="grid gap-4">
        {filteredContracts.map((contract) => (
          <Card key={contract.id}>
            <CardHeader className="pb-2">
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-lg">{contract.companyName}</CardTitle>
                  <p className="text-sm text-gray-500">{contract.locationName}</p>
                </div>
                <div className="flex items-center gap-2">
                  {getStatusBadge(contract.status)}
                  {user?.role === 'admin' && (
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleOpenDialog(contract)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(contract.id)}
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                <div>
                  <p className="text-sm text-gray-500">Client Rate</p>
                  <p className="font-semibold">{formatCurrency(contract.clientHourlyRate)}/hr</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Contracted Hours</p>
                  <p className="font-semibold">{contract.totalContractedHours}h</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Consumed</p>
                  <p className="font-semibold">{Math.round(contract.consumedHours)}h</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500">Remaining</p>
                  <p className="font-semibold">{Math.round(contract.remainingHours)}h</p>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span>Progress</span>
                  <span>
                    {((contract.consumedHours / contract.totalContractedHours) * 100).toFixed(1)}%
                  </span>
                </div>
                <Progress
                  value={(contract.consumedHours / contract.totalContractedHours) * 100}
                  className={contract.status === 'over_consumed' ? 'bg-red-100' : ''}
                />
              </div>

              {contract.netProfit !== undefined && (
                <div className="mt-4 pt-4 border-t grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="text-sm text-gray-500">Revenue</p>
                    <p className="font-semibold text-emerald-600">
                      {formatCurrency(contract.totalRevenueGenerated || 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Payroll</p>
                    <p className="font-semibold text-orange-500">
                      {formatCurrency(contract.totalPayrollCost || 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Net Profit</p>
                    <p className="font-semibold">{formatCurrency(contract.netProfit || 0)}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingContract ? 'Edit Contract' : 'Add New Contract'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="companyName">Company Name</Label>
              <Input
                id="companyName"
                value={formData.companyName}
                onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="locationName">Location</Label>
              <Input
                id="locationName"
                value={formData.locationName}
                onChange={(e) => setFormData({ ...formData, locationName: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="clientHourlyRate">Client Rate (€/hour)</Label>
                <Input
                  id="clientHourlyRate"
                  type="number"
                  step="0.01"
                  value={formData.clientHourlyRate}
                  onChange={(e) => setFormData({ ...formData, clientHourlyRate: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label htmlFor="totalContractedHours">Contracted Hours</Label>
                <Input
                  id="totalContractedHours"
                  type="number"
                  value={formData.totalContractedHours}
                  onChange={(e) => setFormData({ ...formData, totalContractedHours: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="startDate">Start Date</Label>
                <Input
                  id="startDate"
                  type="date"
                  value={formData.startDate}
                  onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label htmlFor="endDate">End Date</Label>
                <Input
                  id="endDate"
                  type="date"
                  value={formData.endDate}
                  onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                  required
                />
              </div>
            </div>
            <div>
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                rows={3}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700">
                {editingContract ? 'Update' : 'Create'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
