import { Router, Request, Response } from "express";
import { authMiddleware, users, DashboardUserRecord, ProviderNodeRecord } from "../routes/auth";
import { db } from "../db";
import crypto from "crypto";

const router = Router();

// All dashboard routes require auth
router.use(authMiddleware);

// Helper to get current user
function getUser(req: Request): DashboardUserRecord {
  return users.get((req as any).userId)!;
}

// GET /api/v1/dashboard/stats
router.get("/stats", (req: Request, res: Response): any => {
  const user = getUser(req);
  const allTasks = Array.from({ length: 0 }, () => null);

  // Gather all tasks from the relay DB
  const pendingTasks = db.getPendingTasks(0);
  const allTaskData = (db as any).tasks ? Array.from((db as any).tasks.values()) : [];

  if (user.role === "provider") {
    const completedTasks = allTaskData.filter((t: any) => t.status === "Completed" && t.providerPubkey).length;
    return res.json({
      totalTasks: allTaskData.length,
      completedTasks,
      pendingTasks: pendingTasks.length,
      failedTasks: allTaskData.filter((t: any) => t.status === "Failed").length,
      totalEarnings: user.totalEarnings,
      totalSpent: 0,
      activeProviders: user.nodes.filter((n) => n.isActive).length,
      avgBounty: allTaskData.length > 0
        ? Math.round(allTaskData.reduce((s: number, t: any) => s + t.bounty, 0) / allTaskData.length)
        : 0,
    });
  } else {
    const consumerTasks = allTaskData.filter((t: any) => t.consumerPubkey);
    const completedTasks = consumerTasks.filter((t: any) => t.status === "Completed").length;
    return res.json({
      totalTasks: consumerTasks.length,
      completedTasks,
      pendingTasks: consumerTasks.filter((t: any) => t.status === "Pending").length,
      failedTasks: consumerTasks.filter((t: any) => t.status === "Failed").length,
      totalEarnings: 0,
      totalSpent: user.totalSpent,
      activeProviders: 0,
      avgBounty: consumerTasks.length > 0
        ? Math.round(consumerTasks.reduce((s: number, t: any) => s + t.bounty, 0) / consumerTasks.length)
        : 0,
    });
  }
});

// GET /api/v1/dashboard/tasks/recent
router.get("/tasks/recent", (req: Request, res: Response): any => {
  const limit = parseInt(req.query.limit as string) || 10;
  const allTaskData = (db as any).tasks ? Array.from((db as any).tasks.values()) : [];
  const recent = allTaskData
    .sort((a: any, b: any) => b.createdAt - a.createdAt)
    .slice(0, limit);
  return res.json(recent);
});

// PROVIDER ROUTES

// GET /api/v1/dashboard/provider/nodes
router.get("/provider/nodes", (req: Request, res: Response): any => {
  const user = getUser(req);
  if (user.role !== "provider") {
    return res.status(403).json({ error: "Provider access required" });
  }
  return res.json(user.nodes);
});

// POST /api/v1/dashboard/provider/nodes
router.post("/provider/nodes", (req: Request, res: Response): any => {
  const user = getUser(req);
  if (user.role !== "provider") {
    return res.status(403).json({ error: "Provider access required" });
  }

  const { gpuModel, vramGb, performanceScore } = req.body;
  if (!gpuModel || !vramGb || !performanceScore) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  const node: ProviderNodeRecord = {
    id: crypto.randomUUID(),
    pubkey: crypto.randomBytes(32).toString("base64").slice(0, 44),
    gpuModel,
    vramGb,
    performanceScore,
    isActive: true,
    reputation: 0,
    tasksCompleted: 0,
    totalEarnings: 0,
    lastSeen: new Date().toISOString(),
  };

  user.nodes.push(node);
  users.set(user.id, user);

  return res.json(node);
});

// PATCH /api/v1/dashboard/provider/nodes/:nodeId/toggle
router.patch("/provider/nodes/:nodeId/toggle", (req: Request, res: Response): any => {
  const user = getUser(req);
  if (user.role !== "provider") {
    return res.status(403).json({ error: "Provider access required" });
  }

  const { nodeId } = req.params;
  const { active } = req.body;

  const node = user.nodes.find((n) => n.id === nodeId);
  if (!node) {
    return res.status(404).json({ error: "Node not found" });
  }

  node.isActive = active;
  node.lastSeen = new Date().toISOString();
  users.set(user.id, user);

  return res.json(node);
});

// GET /api/v1/dashboard/provider/earnings
router.get("/provider/earnings", (req: Request, res: Response): any => {
  const user = getUser(req);
  if (user.role !== "provider") {
    return res.status(403).json({ error: "Provider access required" });
  }

  // Generate mock daily earnings for the last 30 days
  const daily = [];
  const now = new Date();
  for (let i = 29; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    const dateStr = date.toISOString().split("T")[0];
    const baseEarnings = user.nodes.length > 0 ? 50000000 + Math.random() * 100000000 : 0;
    daily.push({
      date: dateStr,
      earnings: Math.round(baseEarnings),
    });
  }

  return res.json({ daily });
});

// CONSUMER ROUTES

// GET /api/v1/dashboard/consumer/tasks
router.get("/consumer/tasks", (req: Request, res: Response): any => {
  const user = getUser(req);
  if (user.role !== "consumer") {
    return res.status(403).json({ error: "Consumer access required" });
  }

  const allTaskData = (db as any).tasks ? Array.from((db as any).tasks.values()) : [];
  return res.json(
    allTaskData.map((t: any) => ({
      id: t.id,
      modelId: t.modelId,
      status: t.status,
      bounty: t.bounty,
      createdAt: t.createdAt,
      completedAt: t.status === "Completed" ? t.createdAt + 30000 : undefined,
    }))
  );
});

// GET /api/v1/dashboard/consumer/spending
router.get("/consumer/spending", (req: Request, res: Response): any => {
  const user = getUser(req);
  if (user.role !== "consumer") {
    return res.status(403).json({ error: "Consumer access required" });
  }

  // Generate mock daily spending for the last 30 days
  const daily = [];
  const now = new Date();
  for (let i = 29; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    const dateStr = date.toISOString().split("T")[0];
    const baseSpending = Math.random() > 0.3 ? 20000000 + Math.random() * 80000000 : 0;
    daily.push({
      date: dateStr,
      spent: Math.round(baseSpending),
    });
  }

  return res.json({ daily });
});

export default router;
