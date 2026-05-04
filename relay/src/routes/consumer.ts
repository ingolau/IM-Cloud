import { Router, Request, Response } from "express";
import { db } from "../db";
import { Connection, PublicKey } from "@solana/web3.js";
import { config } from "../config";
import crypto from "crypto";
import { broadcastEvent } from "../events";
import { authMiddleware, optionalAuthMiddleware } from "./auth";

const router = Router();
const connection = new Connection(config.solanaRpcUrl, "confirmed");

// Mocking creating a task payload.
// Real app would build a transaction instruction for `SubmitTask`
router.post("/tasks", optionalAuthMiddleware, async (req: Request, res: Response): Promise<any> => {
  try {
    const { consumer_pubkey, model_id, prompt, parameters, bounty } = req.body;

    if (!model_id || !bounty) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    // Use userId from JWT if available (dashboard), otherwise use the provided pubkey
    const userId = (req as any).userId;
    const resolvedPubkey = userId
      ? userId
      : (consumer_pubkey || "anonymous");

    // Using random UUID for demonstration before the tx is on-chain
    const taskId = crypto.randomUUID();

    const task = {
      id: taskId,
      consumerPubkey: resolvedPubkey,
      modelId: model_id,
      prompt,
      parameters,
      bounty,
      status: "Pending" as const,
      createdAt: Date.now(),
    };

    db.createTask(task);
    
    // Broadcast event to listeners
    broadcastEvent({ event: "task_created", data: task });

    // Mocking transaction payload return
    const txPayload = Buffer.from(
      `Mock transaction payload for SubmitTask PDA for task ${taskId}`
    ).toString("base64");

    return res.json({ task_id: taskId, tx_payload: txPayload });
  } catch (err: any) {
    console.error("Error creating task:", err);
    return res.status(500).json({ error: err.message });
  }
});

router.get("/tasks/:task_id", (req: Request, res: Response): any => {
  const taskId = req.params.task_id as string;
  const task = db.getTask(taskId);

  if (!task) {
    return res.status(404).json({ error: "Task not found" });
  }

  return res.json({
    id: task.id,
    status: task.status,
    result_uri: task.resultUri,
    result_data: task.resultData,
    proof: task.proof,
    provider: task.providerPubkey,
    bounty: task.bounty
  });
});

export default router;
