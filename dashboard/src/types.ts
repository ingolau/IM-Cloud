export interface User {
  id: string;
  email: string;
  role: 'provider' | 'consumer';
  solanaPubkey?: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface Task {
  id: string;
  consumerPubkey: string;
  modelId: string;
  prompt?: string;
  parameters?: Record<string, unknown>;
  bounty: number;
  status: 'Pending' | 'Assigned' | 'Completed' | 'Failed';
  providerPubkey?: string;
  resultUri?: string;
  resultData?: string;
  proof?: string;
  createdAt: number;
}

export interface ProviderNode {
  id: string;
  pubkey: string;
  gpuModel: string;
  vramGb: number;
  performanceScore: number;
  isActive: boolean;
  reputation: number;
  tasksCompleted: number;
  totalEarnings: number;
  lastSeen: string;
  lastHeartbeat: number | null;
}

export interface DashboardStats {
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  failedTasks: number;
  totalEarnings: number;
  totalSpent: number;
  activeProviders: number;
  avgBounty: number;
}

export interface TaskHistoryItem {
  id: string;
  modelId: string;
  status: Task['status'];
  bounty: number;
  createdAt: number;
  completedAt?: number;
}
