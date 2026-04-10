"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../db");
const web3_js_1 = require("@solana/web3.js");
const tweetnacl_1 = __importDefault(require("tweetnacl"));
const bs58_1 = __importDefault(require("bs58"));
const crypto_1 = __importDefault(require("crypto"));
const events_1 = require("../events");
const router = (0, express_1.Router)();
// Endpoint for Provider to fetch pending tasks
router.get("/tasks/pending", (req, res) => {
    const minBounty = parseInt(req.query.min_bounty) || 0;
    const pendingTasks = db_1.db.getPendingTasks(minBounty);
    return res.json(pendingTasks.map((t) => ({
        task_id: t.id,
        model_id: t.modelId,
        prompt: t.prompt,
        bounty: t.bounty,
        created_at: t.createdAt,
    })));
});
// Endpoint to Claim/Assign Task
router.post("/tasks/:task_id/claim", async (req, res) => {
    try {
        const { task_id } = req.params;
        const { provider_pubkey, signature, message } = req.body;
        if (!provider_pubkey || !signature || !message) {
            return res.status(400).json({ error: "Missing authentication fields" });
        }
        const task = db_1.db.getTask(task_id);
        if (!task) {
            return res.status(404).json({ error: "Task not found" });
        }
        if (task.status !== "Pending") {
            return res.status(400).json({ error: "Task is not available" });
        }
        // Verify ED25519 signature of the provider to authenticate
        const isValidSignature = tweetnacl_1.default.sign.detached.verify(new TextEncoder().encode(message), bs58_1.default.decode(signature), new web3_js_1.PublicKey(provider_pubkey).toBytes());
        if (!isValidSignature) {
            return res.status(401).json({ error: "Invalid provider signature" });
        }
        // Assign task
        db_1.db.updateTask(task_id, {
            status: "Assigned",
            providerPubkey: provider_pubkey,
        });
        (0, events_1.broadcastEvent)({ event: "task_assigned", data: { task_id, provider: provider_pubkey } });
        return res.json({ status: "Assigned" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// Endpoint to submit the inference result
router.post("/tasks/:task_id/result", async (req, res) => {
    try {
        const { task_id } = req.params;
        const { provider_pubkey, result_data, proof, signature, message } = req.body;
        if (!provider_pubkey || !result_data || !proof) {
            return res.status(400).json({ error: "Missing required fields" });
        }
        const task = db_1.db.getTask(task_id);
        if (!task) {
            return res.status(404).json({ error: "Task not found" });
        }
        if (task.status !== "Assigned") {
            return res.status(400).json({ error: "Task is not assigned" });
        }
        if (task.providerPubkey !== provider_pubkey) {
            return res.status(403).json({ error: "Task assigned to a different provider" });
        }
        // Ideally, upload to IPFS/Arweave and get URI
        // Here we will mock it
        const resultUri = `ipfs://mockHash-${crypto_1.default.randomBytes(8).toString("hex")}`;
        db_1.db.updateTask(task_id, {
            status: "Completed",
            resultUri,
            proof,
        });
        (0, events_1.broadcastEvent)({ event: "task_completed", data: { task_id, result_uri: resultUri, proof } });
        // We build the SubmitResultAndClaim Solana Transaction here for the provider
        // to sign and send, or we just send back a payload.
        const txPayload = Buffer.from(`SubmitResultAndClaim PDA tx payload for task ${task_id}`).toString("base64");
        return res.json({ tx_payload: txPayload, result_uri: resultUri });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.default = router;
//# sourceMappingURL=provider.js.map