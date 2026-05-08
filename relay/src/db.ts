import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { config } from "./config";

export interface Task {
  id: string;
  consumerPubkey: string;
  modelId: string;
  prompt?: string;
  parameters?: any;
  bounty: number;
  status: "Pending" | "Assigned" | "Completed" | "Failed";
  providerPubkey?: string;
  resultUri?: string;
  resultData?: string;
  proof?: string;
  createdAt: number;
  completedAt?: number;
}

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: "provider" | "consumer";
  solanaPubkey?: string;
  totalEarnings: number;
  totalSpent: number;
  createdAt: string;
}

export interface ProviderNodeRecord {
  id: string;
  userId: string;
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

// ── Row mappers ────────────────────────────────────────────
function rowToTask(row: any): Task {
  return {
    id: row.id, consumerPubkey: row.consumer_pubkey, modelId: row.model_id,
    prompt: row.prompt ?? undefined,
    parameters: row.parameters ? JSON.parse(row.parameters) : undefined,
    bounty: row.bounty, status: row.status,
    providerPubkey: row.provider_pubkey ?? undefined,
    resultUri: row.result_uri ?? undefined, resultData: row.result_data ?? undefined,
    proof: row.proof ?? undefined, createdAt: row.created_at,
    completedAt: row.completed_at ?? undefined,
  };
}

function rowToNode(row: any): ProviderNodeRecord {
  return {
    id: row.id, userId: row.user_id, pubkey: row.pubkey, gpuModel: row.gpu_model,
    vramGb: row.vram_gb, performanceScore: row.performance_score,
    isActive: !!row.is_active, reputation: row.reputation,
    tasksCompleted: row.tasks_completed, totalEarnings: row.total_earnings,
    lastSeen: row.last_seen, lastHeartbeat: row.last_heartbeat ?? null,
  };
}

function rowToUser(row: any): UserRecord {
  return {
    id: row.id, email: row.email, passwordHash: row.password_hash,
    role: row.role, solanaPubkey: row.solana_pubkey ?? undefined,
    totalEarnings: row.total_earnings, totalSpent: row.total_spent,
    createdAt: row.created_at,
  };
}

// ── Database singleton ─────────────────────────────────────
class AppDatabase {
  private db: Database.Database;

  constructor() {
    const dir = path.dirname(config.databasePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new Database(config.databasePath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.migrate();
    this.seedDemoData();
  }

  private migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id              TEXT PRIMARY KEY,
        email           TEXT UNIQUE NOT NULL,
        password_hash   TEXT NOT NULL,
        role            TEXT NOT NULL CHECK(role IN ('provider','consumer')),
        solana_pubkey   TEXT,
        total_earnings  INTEGER NOT NULL DEFAULT 0,
        total_spent     INTEGER NOT NULL DEFAULT 0,
        created_at      TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS provider_nodes (
        id                TEXT PRIMARY KEY,
        user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        pubkey            TEXT NOT NULL,
        gpu_model         TEXT NOT NULL,
        vram_gb           INTEGER NOT NULL,
        performance_score INTEGER NOT NULL,
        is_active         INTEGER NOT NULL DEFAULT 1,
        reputation        INTEGER NOT NULL DEFAULT 0,
        tasks_completed   INTEGER NOT NULL DEFAULT 0,
        total_earnings    INTEGER NOT NULL DEFAULT 0,
        last_seen         TEXT NOT NULL,
        last_heartbeat    INTEGER
      );
      CREATE TABLE IF NOT EXISTS tasks (
        id               TEXT PRIMARY KEY,
        consumer_pubkey  TEXT NOT NULL,
        model_id         TEXT NOT NULL,
        prompt           TEXT,
        parameters       TEXT,
        bounty           INTEGER NOT NULL,
        status           TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Assigned','Completed','Failed')),
        provider_pubkey  TEXT,
        result_uri       TEXT,
        result_data      TEXT,
        proof            TEXT,
        created_at       INTEGER NOT NULL,
        completed_at     INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_status        ON tasks(status);
      CREATE INDEX IF NOT EXISTS idx_tasks_consumer      ON tasks(consumer_pubkey);
      CREATE INDEX IF NOT EXISTS idx_tasks_provider      ON tasks(provider_pubkey);
      CREATE INDEX IF NOT EXISTS idx_tasks_created_at    ON tasks(created_at);
      CREATE INDEX IF NOT EXISTS idx_provider_nodes_user ON provider_nodes(user_id);
    `);

    // Migrate: add last_heartbeat column if missing (for existing DBs)
    const cols = (this.db.prepare("PRAGMA table_info(provider_nodes)").all() as any[]);
    if (!cols.find((c) => c.name === "last_heartbeat")) {
      this.db.exec("ALTER TABLE provider_nodes ADD COLUMN last_heartbeat INTEGER");
    }
  }

  private seedDemoData() {
    const count = (this.db.prepare("SELECT COUNT(*) as c FROM users").get() as any).c;
    if (count > 0) return;
    const hash = (pw: string) => crypto.createHash("sha256").update(pw).digest("hex");
    const now = new Date().toISOString();
    const providerId = crypto.randomUUID();
    this.createUser({
      id: providerId, email: "provider@imcloud.demo", passwordHash: hash("demo123"),
      role: "provider", totalEarnings: 15_360_000_000, totalSpent: 0, createdAt: now,
    });
    this.createNode({
      id: crypto.randomUUID(), userId: providerId, pubkey: "DemoProv1RTX3060xxxxxxxxxxxxxxxxxxxxxxxxxxx",
      gpuModel: "RTX 3060", vramGb: 12, performanceScore: 10000, isActive: true,
      reputation: 47, tasksCompleted: 128, totalEarnings: 2_560_000_000, lastSeen: now, lastHeartbeat: null,
    });
    this.createNode({
      id: crypto.randomUUID(), userId: providerId, pubkey: "DemoProv1RTX4090xxxxxxxxxxxxxxxxxxxxxxxxxxx",
      gpuModel: "RTX 4090", vramGb: 24, performanceScore: 25000, isActive: true,
      reputation: 92, tasksCompleted: 534, totalEarnings: 12_800_000_000, lastSeen: now, lastHeartbeat: null,
    });
    const consumerId = crypto.randomUUID();
    this.createUser({
      id: consumerId, email: "consumer@imcloud.demo", passwordHash: hash("demo123"),
      role: "consumer", totalEarnings: 0, totalSpent: 3_750_000_000, createdAt: now,
    });
    console.log("Seeded 2 demo accounts:");
    console.log("  📧 provider@imcloud.demo / demo123 (provider)");
    console.log("  📧 consumer@imcloud.demo / demo123 (consumer)");
  }

  // ── Task operations ────────────────────────────────────

  createTask(task: Task) {
    this.db.prepare(`
      INSERT INTO tasks (id, consumer_pubkey, model_id, prompt, parameters, bounty, status, provider_pubkey, result_uri, result_data, proof, created_at, completed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      task.id, task.consumerPubkey, task.modelId, task.prompt ?? null,
      task.parameters ? JSON.stringify(task.parameters) : null,
      task.bounty, task.status, task.providerPubkey ?? null,
      task.resultUri ?? null, task.resultData ?? null, task.proof ?? null,
      task.createdAt, task.completedAt ?? null
    );
  }

  getTask(id: string): Task | undefined {
    const row = this.db.prepare("SELECT * FROM tasks WHERE id = ?").get(id) as any;
    return row ? rowToTask(row) : undefined;
  }

  updateTask(id: string, updates: Partial<Task>) {
    const existing = this.getTask(id);
    if (!existing) return;
    const merged = { ...existing, ...updates };

    // On completion: set completedAt, credit provider, debit consumer, update node stats
    if (updates.status === "Completed" && existing.status !== "Completed") {
      merged.completedAt = Date.now();
      if (merged.providerPubkey) {
        const providerUser = this.getUserByNodePubkey(merged.providerPubkey);
        if (providerUser) {
          this.db.prepare("UPDATE users SET total_earnings = total_earnings + ? WHERE id = ?")
            .run(merged.bounty, providerUser.id);
        }
        this.db.prepare(
          "UPDATE provider_nodes SET tasks_completed = tasks_completed + 1, total_earnings = total_earnings + ?, last_seen = ? WHERE pubkey = ?"
        ).run(merged.bounty, new Date().toISOString(), merged.providerPubkey);
      }
      // Debit the consumer's total_spent
      const consumerUser = this.getUserById(merged.consumerPubkey)
        || this.getUserBySolanaPubkey(merged.consumerPubkey);
      if (consumerUser) {
        this.db.prepare("UPDATE users SET total_spent = total_spent + ? WHERE id = ?")
          .run(merged.bounty, consumerUser.id);
      }
    }

    this.db.prepare(`
      UPDATE tasks SET consumer_pubkey=?, model_id=?, prompt=?, parameters=?, bounty=?, status=?, provider_pubkey=?, result_uri=?, result_data=?, proof=?, completed_at=?
      WHERE id=?
    `).run(
      merged.consumerPubkey, merged.modelId, merged.prompt ?? null,
      merged.parameters ? JSON.stringify(merged.parameters) : null,
      merged.bounty, merged.status, merged.providerPubkey ?? null,
      merged.resultUri ?? null, merged.resultData ?? null,
      merged.proof ?? null, merged.completedAt ?? null, id
    );
  }

  getPendingTasks(minBounty: number = 0): Task[] {
    return (this.db.prepare(
      "SELECT * FROM tasks WHERE status = 'Pending' AND bounty >= ? ORDER BY created_at DESC"
    ).all(minBounty) as any[]).map(rowToTask);
  }

  getRecentTasks(limit: number = 10): Task[] {
    return (this.db.prepare(
      "SELECT * FROM tasks ORDER BY created_at DESC LIMIT ?"
    ).all(limit) as any[]).map(rowToTask);
  }

  getAllTasks(): Task[] {
    return (this.db.prepare("SELECT * FROM tasks ORDER BY created_at DESC").all() as any[]).map(rowToTask);
  }

  getTasksByConsumer(consumerPubkey: string): Task[] {
    return (this.db.prepare(
      "SELECT * FROM tasks WHERE consumer_pubkey = ? ORDER BY created_at DESC"
    ).all(consumerPubkey) as any[]).map(rowToTask);
  }

  getTasksByProvider(providerPubkey: string): Task[] {
    return (this.db.prepare(
      "SELECT * FROM tasks WHERE provider_pubkey = ? ORDER BY created_at DESC"
    ).all(providerPubkey) as any[]).map(rowToTask);
  }

  // ── User operations ────────────────────────────────────

  createUser(user: UserRecord): UserRecord {
    this.db.prepare(`
      INSERT INTO users (id, email, password_hash, role, solana_pubkey, total_earnings, total_spent, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(user.id, user.email, user.passwordHash, user.role, user.solanaPubkey ?? null, user.totalEarnings, user.totalSpent, user.createdAt);
    return user;
  }

  getUserById(id: string): UserRecord | undefined {
    const row = this.db.prepare("SELECT * FROM users WHERE id = ?").get(id) as any;
    return row ? rowToUser(row) : undefined;
  }

  getUserByEmail(email: string): UserRecord | undefined {
    const row = this.db.prepare("SELECT * FROM users WHERE email = ?").get(email) as any;
    return row ? rowToUser(row) : undefined;
  }

  /** Find the user who owns a node with the given pubkey */
  getUserByNodePubkey(pubkey: string): UserRecord | undefined {
    const row = this.db.prepare(
      "SELECT u.* FROM users u JOIN provider_nodes n ON n.user_id = u.id WHERE n.pubkey = ? LIMIT 1"
    ).get(pubkey) as any;
    return row ? rowToUser(row) : undefined;
  }

  /** Find a user by their solana_pubkey */
  getUserBySolanaPubkey(solanaPubkey: string): UserRecord | undefined {
    const row = this.db.prepare("SELECT * FROM users WHERE solana_pubkey = ?").get(solanaPubkey) as any;
    return row ? rowToUser(row) : undefined;
  }

  updateUserSolanaPubkey(userId: string, solanaPubkey: string) {
    this.db.prepare("UPDATE users SET solana_pubkey = ? WHERE id = ?").run(solanaPubkey, userId);
  }

  // ── Provider node operations ───────────────────────────

  createNode(node: ProviderNodeRecord): ProviderNodeRecord {
    this.db.prepare(`
      INSERT INTO provider_nodes (id, user_id, pubkey, gpu_model, vram_gb, performance_score, is_active, reputation, tasks_completed, total_earnings, last_seen, last_heartbeat)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(node.id, node.userId, node.pubkey, node.gpuModel, node.vramGb, node.performanceScore, node.isActive ? 1 : 0, node.reputation, node.tasksCompleted, node.totalEarnings, node.lastSeen, node.lastHeartbeat ?? null);
    return node;
  }

  getNodesByUserId(userId: string): ProviderNodeRecord[] {
    return (this.db.prepare(
      "SELECT * FROM provider_nodes WHERE user_id = ? ORDER BY rowid DESC"
    ).all(userId) as any[]).map(rowToNode);
  }

  getNodeById(nodeId: string): ProviderNodeRecord | undefined {
    const row = this.db.prepare("SELECT * FROM provider_nodes WHERE id = ?").get(nodeId) as any;
    return row ? rowToNode(row) : undefined;
  }

  toggleNode(nodeId: string, active: boolean): ProviderNodeRecord | undefined {
    this.db.prepare("UPDATE provider_nodes SET is_active = ?, last_seen = ? WHERE id = ?")
      .run(active ? 1 : 0, new Date().toISOString(), nodeId);
    return this.getNodeById(nodeId);
  }

  deleteNode(nodeId: string) {
    this.db.prepare("DELETE FROM provider_nodes WHERE id = ?").run(nodeId);
  }

  updateNodeSpecs(nodeId: string, gpuModel?: string, vramGb?: number, performanceScore?: number) {
    const existing = this.getNodeById(nodeId);
    if (!existing) return;
    const gpu = gpuModel || existing.gpuModel;
    const vram = vramGb ?? existing.vramGb;
    const score = performanceScore ?? existing.performanceScore;
    this.db.prepare(
      "UPDATE provider_nodes SET gpu_model = ?, vram_gb = ?, performance_score = ? WHERE id = ?"
    ).run(gpu, vram, score, nodeId);
  }

  getActiveNodeCount(userId: string): number {
    const row = this.db.prepare(
      "SELECT COUNT(*) as c FROM provider_nodes WHERE user_id = ? AND is_active = 1"
    ).get(userId) as any;
    return row.c;
  }

  // ── Heartbeat / liveness ───────────────────────────────

  /** Node is considered online if it sent a heartbeat within this window */
  static readonly HEARTBEAT_TIMEOUT_MS = 30_000; // 30 seconds

  /** Record a heartbeat from a provider node (by pubkey) */
  recordHeartbeat(pubkey: string) {
    const now = Date.now();
    this.db.prepare(
      "UPDATE provider_nodes SET last_heartbeat = ?, is_active = 1 WHERE pubkey = ?"
    ).run(now, pubkey);
  }

  /** Mark nodes offline if their last heartbeat is older than the timeout.
   *  Returns the number of nodes that went offline. */
  sweepStaleNodes(): number {
    const cutoff = Date.now() - AppDatabase.HEARTBEAT_TIMEOUT_MS;
    const result = this.db.prepare(
      "UPDATE provider_nodes SET is_active = 0 WHERE last_heartbeat IS NOT NULL AND last_heartbeat < ? AND is_active = 1"
    ).run(cutoff);
    return result.changes;
  }

  /** Reset Assigned tasks older than cutoff back to Pending (provider crashed or timed out) */
  sweepStaleTasks(): number {
    const cutoff = Date.now() - 5 * 60 * 1000; // 5 minutes
    const result = this.db.prepare(
      "UPDATE tasks SET status = 'Pending', provider_pubkey = NULL WHERE status = 'Assigned' AND created_at < ?"
    ).run(cutoff);
    return result.changes;
  }

  /** Get a node by its provider pubkey */
  getNodeByPubkey(pubkey: string): ProviderNodeRecord | undefined {
    const row = this.db.prepare("SELECT * FROM provider_nodes WHERE pubkey = ?").get(pubkey) as any;
    return row ? rowToNode(row) : undefined;
  }

  // ── Dashboard stats ────────────────────────────────────

  getProviderStats(userId: string) {
    const user = this.getUserById(userId);
    const nodes = this.getNodesByUserId(userId);
    const nodePubkeys = nodes.map((n) => n.pubkey);

    let totalTasks = 0, completedTasks = 0, pendingTasks = 0, failedTasks = 0, totalBounty = 0;

    if (nodePubkeys.length > 0) {
      const placeholders = nodePubkeys.map(() => "?").join(",");
      const tasks = this.db.prepare(
        `SELECT * FROM tasks WHERE provider_pubkey IN (${placeholders})`
      ).all(...nodePubkeys) as any[];
      totalTasks = tasks.length;
      completedTasks = tasks.filter((t) => t.status === "Completed").length;
      pendingTasks = tasks.filter((t) => t.status === "Pending").length;
      failedTasks = tasks.filter((t) => t.status === "Failed").length;
      totalBounty = tasks.reduce((s: number, t: any) => s + t.bounty, 0);
    }

    return {
      totalTasks,
      completedTasks,
      pendingTasks,
      failedTasks,
      totalEarnings: user?.totalEarnings ?? 0,
      totalSpent: 0,
      activeProviders: this.getActiveNodeCount(userId),
      avgBounty: totalTasks > 0 ? Math.round(totalBounty / totalTasks) : 0,
    };
  }

  getConsumerStats(userId: string) {
    const user = this.getUserById(userId);
    // Consumer tasks submitted from the dashboard use userId as consumer_pubkey
    const consumerKey = user?.solanaPubkey || userId;
    const myTasks = this.getTasksByConsumer(consumerKey);
    const totalTasks = myTasks.length;
    const completedTasks = myTasks.filter((t) => t.status === "Completed").length;
    const pendingTasks = myTasks.filter((t) => t.status === "Pending").length;
    const failedTasks = myTasks.filter((t) => t.status === "Failed").length;
    const totalBounty = myTasks.reduce((s, t) => s + t.bounty, 0);

    return {
      totalTasks,
      completedTasks,
      pendingTasks,
      failedTasks,
      totalEarnings: 0,
      totalSpent: user?.totalSpent ?? 0,
      activeProviders: 0,
      avgBounty: totalTasks > 0 ? Math.round(totalBounty / totalTasks) : 0,
    };
  }

  /** Get daily earnings for a provider from completed tasks */
  getProviderEarningsDaily(userId: string): { date: string; earnings: number }[] {
    const nodes = this.getNodesByUserId(userId);
    if (nodes.length === 0) return [];
    const nodePubkeys = nodes.map((n) => n.pubkey);
    const placeholders = nodePubkeys.map(() => "?").join(",");

    const rows = this.db.prepare(`
      SELECT date(completed_at / 1000, 'unixepoch') as date, SUM(bounty) as earnings
      FROM tasks
      WHERE provider_pubkey IN (${placeholders}) AND status = 'Completed' AND completed_at IS NOT NULL
      GROUP BY date(completed_at / 1000, 'unixepoch')
      ORDER BY date ASC
    `).all(...nodePubkeys) as any[];

    return rows.map((r) => ({ date: r.date, earnings: r.earnings }));
  }

  /** Get daily spending for a consumer from their tasks (bounty committed at creation time) */
  getConsumerSpendingDaily(userId: string): { date: string; spent: number }[] {
    const user = this.getUserById(userId);
    if (!user) return [];

    // Use solana_pubkey if set, otherwise fall back to matching by user id stored in consumer_pubkey
    const consumerPubkey = user.solanaPubkey || userId;

    const rows = this.db.prepare(`
      SELECT date(created_at / 1000, 'unixepoch') as date, SUM(bounty) as spent
      FROM tasks
      WHERE consumer_pubkey = ? AND status != 'Failed'
      GROUP BY date(created_at / 1000, 'unixepoch')
      ORDER BY date ASC
    `).all(consumerPubkey) as any[];

    return rows.map((r) => ({ date: r.date, spent: r.spent }));
  }

  // ── Legacy provider registration (for provider route compat) ──
  private providerData: Map<string, any> = new Map();

  registerProvider(pubkey: string, data: any) {
    this.providerData.set(pubkey, data);
  }

  getProvider(pubkey: string) {
    return this.providerData.get(pubkey);
  }
}

export const db = new AppDatabase();
