// API Client for AZ Security Plan

const API_BASE = '/api';

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
}

class ApiClient {
  private accessToken: string | null = null;

  setAccessToken(token: string | null) {
    this.accessToken = token;
    if (typeof window !== 'undefined') {
      if (token) {
        localStorage.setItem('accessToken', token);
      } else {
        localStorage.removeItem('accessToken');
      }
    }
  }

  getAccessToken(): string | null {
    if (this.accessToken) return this.accessToken;
    if (typeof window !== 'undefined') {
      this.accessToken = localStorage.getItem('accessToken');
    }
    return this.accessToken;
  }

  async request<T>(endpoint: string, options: ApiOptions = {}): Promise<T> {
    const { method = 'GET', body, headers = {} } = options;

    const token = this.getAccessToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    headers['Content-Type'] = 'application/json';

    const response = await fetch(`${API_BASE}${endpoint}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'API request failed');
    }

    return data;
  }

  // Auth endpoints
  async login(username: string, password: string) {
    const response = await this.request<{
      user: { id: string; username: string; fullName: string; role: string };
      accessToken: string;
      refreshToken: string;
    }>('/auth/login', {
      method: 'POST',
      body: { username, password },
    });

    this.setAccessToken(response.accessToken);
    if (typeof window !== 'undefined') {
      localStorage.setItem('refreshToken', response.refreshToken);
    }

    return response;
  }

  async logout() {
    const refreshToken = typeof window !== 'undefined'
      ? localStorage.getItem('refreshToken')
      : null;

    try {
      await this.request('/auth/logout', {
        method: 'POST',
        body: { refreshToken },
      });
    } finally {
      this.setAccessToken(null);
      if (typeof window !== 'undefined') {
        localStorage.removeItem('refreshToken');
      }
    }
  }

  async refreshTokens() {
    const refreshToken = typeof window !== 'undefined'
      ? localStorage.getItem('refreshToken')
      : null;

    if (!refreshToken) {
      throw new Error('No refresh token');
    }

    const response = await this.request<{
      accessToken: string;
      refreshToken: string;
    }>('/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
    });

    this.setAccessToken(response.accessToken);
    if (typeof window !== 'undefined') {
      localStorage.setItem('refreshToken', response.refreshToken);
    }

    return response;
  }

  async getCurrentUser() {
    return this.request<{ user: {
      id: string;
      username: string;
      fullName: string;
      role: string;
      hourlyRate: number;
    } }>('/auth/me');
  }

  // Users endpoints
  async getUsers(params?: Record<string, string>) {
    const query = params ? `?${new URLSearchParams(params)}` : '';
    return this.request<{ users: Array<{
      id: string;
      username: string;
      fullName: string;
      role: string;
      hourlyRate: number;
      isActive: boolean;
      _count?: { timeEntries: number; plannedShifts: number };
    }> }>(`/users${query}`);
  }

  async createUser(data: {
    username: string;
    password: string;
    fullName: string;
    role?: string;
    hourlyRate?: number;
  }) {
    return this.request('/users', { method: 'POST', body: data });
  }

  async updateUser(id: string, data: Record<string, unknown>) {
    return this.request(`/users/${id}`, { method: 'PUT', body: data });
  }

  async deleteUser(id: string) {
    return this.request(`/users/${id}`, { method: 'DELETE' });
  }

  // Contracts endpoints
  async getContracts(params?: Record<string, string>) {
    const query = params ? `?${new URLSearchParams(params)}` : '';
    return this.request<{ contracts: Array<{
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
    }> }>(`/contracts${query}`);
  }

  async getContract(id: string) {
    return this.request<{ contract: Record<string, unknown> }>(`/contracts/${id}`);
  }

  async createContract(data: Record<string, unknown>) {
    return this.request('/contracts', { method: 'POST', body: data });
  }

  async updateContract(id: string, data: Record<string, unknown>) {
    return this.request(`/contracts/${id}`, { method: 'PUT', body: data });
  }

  async deleteContract(id: string) {
    return this.request(`/contracts/${id}`, { method: 'DELETE' });
  }

  // Shifts endpoints
  async getShifts(params?: Record<string, string>) {
    const query = params ? `?${new URLSearchParams(params)}` : '';
    return this.request<{ shifts: Array<Record<string, unknown>>; pagination: Record<string, number> }>(`/shifts${query}`);
  }

  async createShift(data: Record<string, unknown>) {
    return this.request('/shifts', { method: 'POST', body: data });
  }

  async updateShift(id: string, data: Record<string, unknown>) {
    return this.request(`/shifts/${id}`, { method: 'PUT', body: data });
  }

  async deleteShift(id: string) {
    return this.request(`/shifts/${id}`, { method: 'DELETE' });
  }

  // Time entries endpoints
  async getTimeEntries(params?: Record<string, string>) {
    const query = params ? `?${new URLSearchParams(params)}` : '';
    return this.request<{ timeEntries: Array<Record<string, unknown>>; pagination: Record<string, number> }>(`/time-entries${query}`);
  }

  async createTimeEntry(data: Record<string, unknown>) {
    return this.request('/time-entries', { method: 'POST', body: data });
  }

  async updateTimeEntry(id: string, data: Record<string, unknown>) {
    return this.request(`/time-entries/${id}`, { method: 'PUT', body: data });
  }

  async deleteTimeEntry(id: string) {
    return this.request(`/time-entries/${id}`, { method: 'DELETE' });
  }

  // Dashboard endpoints
  async getDashboardStats(params?: Record<string, string>) {
    const query = params ? `?${new URLSearchParams(params)}` : '';
    return this.request(`/dashboard${query}`);
  }

  // Finance endpoints
  async getFinanceReport(params?: Record<string, string>) {
    const query = params ? `?${new URLSearchParams(params)}` : '';
    return this.request(`/finance${query}`);
  }

  // Audit logs endpoints
  async getAuditLogs(params?: Record<string, string>) {
    const query = params ? `?${new URLSearchParams(params)}` : '';
    return this.request(`/audit-logs${query}`);
  }

  // Reports endpoints
  async getReport(params: Record<string, string>) {
    const query = `?${new URLSearchParams(params)}`;
    return this.request(`/reports${query}`);
  }
}

export const api = new ApiClient();
