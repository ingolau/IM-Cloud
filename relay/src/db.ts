import { PublicKey } from "@solana/web3.js";

export interface Task {
  id: string; // The Solana task PDA pubkey or a generated UUID
  consumerPubkey: string;
  modelId: string;
  prompt?: string;
  parameters?: any;
  bounty: number; // in lamports or tokens
  status: "Pending" | "Assigned" | "Completed" | "Failed";
  providerPubkey?: string;
  resultUri?: string;
  resultData?: string; // The actual inference output text
  proof?: string;
  createdAt: number;
}

// In-memory database
class Database {
  private tasks: Map<string, Task> = new Map();
  private providers: Map<string, any> = new Map();

  createTask(task: Task) {
    this.tasks.set(task.id, task);
  }

  getTask(id: string): Task | undefined {
    return this.tasks.get(id);
  }

  updateTask(id: string, updates: Partial<Task>) {
    const existing = this.tasks.get(id);
    if (existing) {
      this.tasks.set(id, { ...existing, ...updates });
    }
  }

  getPendingTasks(minBounty: number = 0): Task[] {
    return Array.from(this.tasks.values()).filter(
      (t) => t.status === "Pending" && t.bounty >= minBounty
    );
  }

  registerProvider(pubkey: string, data: any) {
    this.providers.set(pubkey, data);
  }

  getProvider(pubkey: string) {
    return this.providers.get(pubkey);
  }
}

export const db = new Database();
