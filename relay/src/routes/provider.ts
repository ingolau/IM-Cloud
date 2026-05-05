import { Router, Request, Response } from "express";
import { db } from "../db";
import { PublicKey } from "@solana/web3.js";
import nacl from "tweetnacl";
import bs58 from "bs58";
import crypto from "crypto";
import { broadcastEvent } from "../events";
import { storageService } from "../services/storage";
import { authMiddleware } from "./auth";

const router = Router();

// POST /api/v1/provider/register — link a Solana keypair to a dashboard account
router.post("/register", authMiddleware, (req: Request, res: Response): any => {
  const userId = (req as any).userId;
  const user = db.getUserById(userId);
  if (!user || user.role !== "provider") {
    return res.status(403).json({ error: "Provider account required" });
  }

  const { provider_pubkey, gpu_model, vram_gb, performance_score } = req.body;
  if (!provider_pubkey) {
    return res.status(400).json({ error: "Missing provider_pubkey" });
  }

  // Validate it looks like a Solana pubkey
  try {
    new PublicKey(provider_pubkey);
  } catch (e) {
    return res.status(400).json({ error: "Invalid provider_pubkey format" });
  }

  // Check if this pubkey is already registered to any user
  const existingNode = db.getNodeByPubkey(provider_pubkey);
  if (existingNode) {
    if (existingNode.userId === userId) {
      // Already registered to this user — update specs if provided
      if (gpu_model || vram_gb || performance_score) {
        db.updateNodeSpecs(existingNode.id, gpu_model, vram_gb, performance_score);
        const updated = db.getNodeById(existingNode.id);
        return res.json({ node: updated, message: "Node specs updated" });
      }
      return res.json({ node: existingNode, message: "Node already registered" });
    }
    return res.status(409).json({ error: "This provider keypair is already linked to a different account" });
  }

  // Create the node linked to this user
  const node = db.createNode({
    id: crypto.randomUUID(),
    userId,
    pubkey: provider_pubkey,
    gpuModel: gpu_model || "Unknown GPU",
    vramGb: vram_gb || 0,
    performanceScore: performance_score || 0,
    isActive: false, // will go online on first heartbeat
    reputation: 0,
    tasksCompleted: 0,
    totalEarnings: 0,
    lastSeen: new Date().toISOString(),
    lastHeartbeat: null,
  });

  return res.json({ node, message: "Provider node registered. Start the client to go online." });
});

// POST /api/v1/provider/heartbeat — provider client reports it's alive
router.post("/heartbeat", (req: Request, res: Response): any => {
  const { provider_pubkey } = req.body;
  if (!provider_pubkey) {
    return res.status(400).json({ error: "Missing provider_pubkey" });
  }

  const node = db.getNodeByPubkey(provider_pubkey);
  if (!node) {
    return res.status(404).json({ error: "Node not found" });
  }

  db.recordHeartbeat(provider_pubkey);
  return res.json({ ok: true, timestamp: Date.now() });
});

// Endpoint for Provider to fetch pending tasks
router.get("/tasks/pending", (req: Request, res: Response): any => {
  const minBounty = parseInt(req.query.min_bounty as string) || 0;
  const pendingTasks = db.getPendingTasks(minBounty);

  return res.json(
    pendingTasks.map((t) => ({
      task_id: t.id,
      model_id: t.modelId,
      prompt: t.prompt,
      bounty: t.bounty,
      created_at: t.createdAt,
    }))
  );
});

// Endpoint to Claim/Assign Task
router.post("/tasks/:task_id/claim", async (req: Request, res: Response): Promise<any> => {
  try {
    const taskId = req.params.task_id as string;
    const { provider_pubkey, signature, message } = req.body;

    if (!provider_pubkey || !signature || !message) {
      return res.status(400).json({ error: "Missing authentication fields" });
    }

    if (message !== "claim-task-" + taskId) {
      return res.status(401).json({ error: "Invalid signature message" });
    }

    const task = db.getTask(taskId);
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    if (task.status !== "Pending") {
      return res.status(400).json({ error: "Task is not available" });
    }

    let pubkeyBytes: Uint8Array;
    try {
      pubkeyBytes = new PublicKey(provider_pubkey).toBytes();
    } catch (e) {
      return res.status(400).json({ error: "Invalid provider_pubkey format" });
    }

    // Verify ED25519 signature of the provider to authenticate
    const isValidSignature = nacl.sign.detached.verify(
      new TextEncoder().encode(message),
      bs58.decode(signature),
      pubkeyBytes
    );

    if (!isValidSignature) {
      return res.status(401).json({ error: "Invalid provider signature" });
    }

    // Assign task
    db.updateTask(taskId, {
      status: "Assigned",
      providerPubkey: provider_pubkey,
    });
    console.log(`Task ${taskId} claimed by provider ${provider_pubkey}`);

    broadcastEvent({ event: "task_assigned", data: { task_id: taskId, provider: provider_pubkey } });

    return res.json({ status: "Assigned" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/provider/tasks/:task_id/release — provider releases task back to Pending on failure
router.post("/tasks/:task_id/release", async (req: Request, res: Response): Promise<any> => {
  try {
    const taskId = req.params.task_id as string;
    const { provider_pubkey } = req.body;

    const task = db.getTask(taskId);
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }
    if (task.status !== "Assigned") {
      return res.status(400).json({ error: "Task is not assigned" });
    }
    if (task.providerPubkey !== provider_pubkey) {
      return res.status(403).json({ error: "Not your task" });
    }

    db.updateTask(taskId, { status: "Pending", providerPubkey: undefined as any });
    console.log(`Task ${taskId} released back to Pending by ${provider_pubkey}`);
    return res.json({ status: "Pending" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Endpoint to submit the inference result
router.post("/tasks/:task_id/result", async (req: Request, res: Response): Promise<any> => {
  try {
    const taskId = req.params.task_id as string;
    const { provider_pubkey, result_data, proof, signature, message } = req.body;

    if (!provider_pubkey || !result_data || !proof || !signature || !message) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const dataHash = crypto.createHash("sha256").update(result_data).digest("hex");
    const expectedMessage = `submit-result-${taskId}-${dataHash}-${proof}`;

    if (message !== expectedMessage) {
      return res.status(401).json({ error: "Invalid signature message" });
    }

    let pubkeyBytes: Uint8Array;
    try {
      pubkeyBytes = new PublicKey(provider_pubkey).toBytes();
    } catch (e) {
      return res.status(400).json({ error: "Invalid provider_pubkey format" });
    }

    const isValidSignature = nacl.sign.detached.verify(
      new TextEncoder().encode(message),
      bs58.decode(signature),
      pubkeyBytes
    );

    if (!isValidSignature) {
      return res.status(401).json({ error: "Invalid provider signature" });
    }

    const task = db.getTask(taskId);
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    if (task.status !== "Assigned") {
      return res.status(400).json({ error: "Task is not assigned" });
    }

    if (task.providerPubkey !== provider_pubkey) {
      return res.status(403).json({ error: "Task assigned to a different provider" });
    }

    // Upload to IPFS using the storage service
    const resultUri = await storageService.uploadData(result_data, `result-${taskId}.txt`);

    db.updateTask(taskId, {
      status: "Completed",
      resultUri,
      resultData: result_data,
      proof,
    });
    console.log(`Task ${taskId} completed by ${provider_pubkey}, result: ${resultUri}`);

    broadcastEvent({ event: "task_completed", data: { task_id: taskId, result_uri: resultUri, proof } });

    // We build the SubmitResultAndClaim Solana Transaction here for the provider
    // to sign and send, or we just send back a payload.
    const txPayload = Buffer.from(`SubmitResultAndClaim PDA tx payload for task ${taskId}`).toString("base64");

    return res.json({ tx_payload: txPayload, result_uri: resultUri });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
