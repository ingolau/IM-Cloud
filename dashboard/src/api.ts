const API_BASE = '/api/v1';

class ApiClient {
  private token: string | null = null;

  setToken(token: string | null) {
    this.token = token;
    if (token) {
      localStorage.setItem('imcloud_token', token);
    } else {
      localStorage.removeItem('imcloud_token');
    }
  }

  getToken(): string | null {
    if (!this.token) {
      this.token = localStorage.getItem('imcloud_token');
    }
    return this.token;
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (this.getToken()) {
      headers['Authorization'] = `Bearer ${this.getToken()}`;
    }

    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });

    if (res.status === 401) {
      // Don't clear token on login failures - only on expired session
      try {
        const errBody = await res.json();
        throw new Error(errBody.error || 'Unauthorized');
      } catch (jsonErr: any) {
        if (jsonErr.message && jsonErr.message !== 'Unexpected token') {
          throw jsonErr;
        }
        this.setToken(null);
        throw new Error('Unauthorized');
      }
    }

    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(body.error || `Request failed: ${res.status}`);
    }

    return res.json();
  }

  // Auth
  async login(email: string, password: string) {
    return this.request<import('./types').AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  async register(email: string, password: string, role: 'provider' | 'consumer') {
    return this.request<import('./types').AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, role }),
    });
  }

  async me() {
    return this.request<import('./types').User>('/auth/me');
  }

  // Dashboard
  async getStats() {
    return this.request<import('./types').DashboardStats>('/dashboard/stats');
  }

  // Provider
  async getProviderNodes() {
    return this.request<import('./types').ProviderNode[]>('/dashboard/provider/nodes');
  }

  async registerNode(data: { gpuModel: string; vramGb: number; performanceScore: number }) {
    return this.request<import('./types').ProviderNode>('/dashboard/provider/nodes', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async toggleNode(nodeId: string, active: boolean) {
    return this.request<import('./types').ProviderNode>(`/dashboard/provider/nodes/${nodeId}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    });
  }

  async deleteNode(nodeId: string) {
    return this.request<{ ok: boolean }>(`/dashboard/provider/nodes/${nodeId}`, {
      method: 'DELETE',
    });
  }

  async getProviderEarnings() {
    return this.request<{ daily: { date: string; earnings: number }[] }>('/dashboard/provider/earnings');
  }

  // Consumer — Inference Chat
  async submitInference(modelId: string, prompt: string, bounty: number) {
    return this.request<{ task_id: string; tx_payload: string }>('/consumer/tasks', {
      method: 'POST',
      body: JSON.stringify({
        consumer_pubkey: 'dashboard',
        model_id: modelId,
        prompt,
        bounty,
      }),
    });
  }

  async getTaskResult(taskId: string) {
    return this.request<{
      id: string;
      status: string;
      result_uri: string | null;
      result_data: string | null;
      proof: string | null;
      provider: string | null;
      bounty: number;
    }>(`/consumer/tasks/${taskId}`);
  }

  async getConsumerTasks() {
    return this.request<import('./types').TaskHistoryItem[]>('/dashboard/consumer/tasks');
  }

  async getConsumerSpending() {
    return this.request<{ daily: { date: string; spent: number }[] }>('/dashboard/consumer/spending');
  }

  // Tasks (shared)
  async getRecentTasks(limit = 10) {
    return this.request<import('./types').Task[]>(`/dashboard/tasks/recent?limit=${limit}`);
  }
}

export const api = new ApiClient();
