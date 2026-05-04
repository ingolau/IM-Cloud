import { Router, Request, Response } from "express";
import { authMiddleware } from "../routes/auth";
import { db } from "../db";
import crypto from "crypto";

const router = Router();

// All dashboard routes require auth
router.use(authMiddleware);

// GET /api/v1/dashboard/stats
router.get("/stats", (req: Request, res: Response): any => {
  const userId = (req as any).userId;
  const user = db.getUserById(userId);
  if (!user) return res.status(401).json({ error: "User not found" });

  if (user.role === "provider") {
    return res.json(db.getProviderStats(userId));
  } else {
    return res.json(db.getConsumerStats(userId));
  }
});

// GET /api/v1/dashboard/tasks/recent
router.get("/tasks/recent", (req: Request, res: Response): any => {
  const userId = (req as any).userId;
  const user = db.getUserById(userId);
  const limit = parseInt(req.query.limit as string) || 10;

  // For consumers, show their own tasks; for providers, show all recent
  if (user && user.role === "consumer") {
    const consumerKey = user.solanaPubkey || userId;
    const tasks = db.getTasksByConsumer(consumerKey).slice(0, limit);
    return res.json(tasks);
  }
  return res.json(db.getRecentTasks(limit));
});

// PROVIDER ROUTES

// GET /api/v1/dashboard/provider/nodes
router.get("/provider/nodes", (req: Request, res: Response): any => {
  const userId = (req as any).userId;
  const user = db.getUserById(userId);
  if (!user || user.role !== "provider") {
    return res.status(403).json({ error: "Provider access required" });
  }
  return res.json(db.getNodesByUserId(userId));
});

// POST /api/v1/dashboard/provider/nodes
router.post("/provider/nodes", (req: Request, res: Response): any => {
  const userId = (req as any).userId;
  const user = db.getUserById(userId);
  if (!user || user.role !== "provider") {
    return res.status(403).json({ error: "Provider access required" });
  }

  const { gpuModel, vramGb, performanceScore } = req.body;
  if (!gpuModel || !vramGb || !performanceScore) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  const node = db.createNode({
    id: crypto.randomUUID(),
    userId,
    pubkey: crypto.randomBytes(32).toString("base64").slice(0, 44),
    gpuModel,
    vramGb,
    performanceScore,
    isActive: true,
    reputation: 0,
    tasksCompleted: 0,
    totalEarnings: 0,
    lastSeen: new Date().toISOString(),
    lastHeartbeat: null,
  });

  return res.json(node);
});

  // PATCH /api/v1/dashboard/provider/nodes/:nodeId/toggle
router.patch("/provider/nodes/:nodeId/toggle", (req: Request, res: Response): any => {
  const userId = (req as any).userId;
  const user = db.getUserById(userId);
  if (!user || user.role !== "provider") {
    return res.status(403).json({ error: "Provider access required" });
  }

  const nodeId = String(req.params.nodeId);
  const { active } = req.body;

  const node = db.getNodeById(nodeId);
  if (!node) {
    return res.status(404).json({ error: "Node not found" });
  }
  if (node.userId !== userId) {
    return res.status(403).json({ error: "Not your node" });
  }

  const updated = db.toggleNode(nodeId, active);
  return res.json(updated);
});

// DELETE /api/v1/dashboard/provider/nodes/:nodeId
router.delete("/provider/nodes/:nodeId", (req: Request, res: Response): any => {
  const userId = (req as any).userId;
  const user = db.getUserById(userId);
  if (!user || user.role !== "provider") {
    return res.status(403).json({ error: "Provider access required" });
  }

  const nodeId = String(req.params.nodeId);
  const node = db.getNodeById(nodeId);
  if (!node) {
    return res.status(404).json({ error: "Node not found" });
  }
  if (node.userId !== userId) {
    return res.status(403).json({ error: "Not your node" });
  }

  db.deleteNode(nodeId);
  return res.json({ ok: true });
});

// GET /api/v1/dashboard/provider/earnings
router.get("/provider/earnings", (req: Request, res: Response): any => {
  const userId = (req as any).userId;
  const user = db.getUserById(userId);
  if (!user || user.role !== "provider") {
    return res.status(403).json({ error: "Provider access required" });
  }

  return res.json({ daily: db.getProviderEarningsDaily(userId) });
});

// CONSUMER ROUTES

// GET /api/v1/dashboard/consumer/tasks
router.get("/consumer/tasks", (req: Request, res: Response): any => {
  const userId = (req as any).userId;
  const user = db.getUserById(userId);
  if (!user || user.role !== "consumer") {
    return res.status(403).json({ error: "Consumer access required" });
  }

  // Get tasks for this consumer — match by solana_pubkey, or by userId (dashboard chat tasks)
  let allTasks;
  if (user.solanaPubkey) {
    allTasks = db.getTasksByConsumer(user.solanaPubkey);
  } else {
    allTasks = db.getTasksByConsumer(userId);
  }

  return res.json(
    allTasks.map((t) => ({
      id: t.id,
      modelId: t.modelId,
      status: t.status,
      bounty: t.bounty,
      prompt: t.prompt,
      createdAt: t.createdAt,
      completedAt: t.completedAt,
    }))
  );
});

// GET /api/v1/dashboard/consumer/spending
router.get("/consumer/spending", (req: Request, res: Response): any => {
  const userId = (req as any).userId;
  const user = db.getUserById(userId);
  if (!user || user.role !== "consumer") {
    return res.status(403).json({ error: "Consumer access required" });
  }

  return res.json({ daily: db.getConsumerSpendingDaily(userId) });
});

export default router;
