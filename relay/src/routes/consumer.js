"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../db");
const web3_js_1 = require("@solana/web3.js");
const config_1 = require("../config");
const crypto_1 = __importDefault(require("crypto"));
const events_1 = require("../events");
const router = (0, express_1.Router)();
const connection = new web3_js_1.Connection(config_1.config.solanaRpcUrl, "confirmed");
// Mocking creating a task payload.
// Real app would build a transaction instruction for `SubmitTask`
router.post("/tasks", async (req, res) => {
    try {
        const { consumer_pubkey, model_id, prompt, parameters, bounty } = req.body;
        if (!consumer_pubkey || !model_id || !bounty) {
            return res.status(400).json({ error: "Missing required fields" });
        }
        // Using random UUID for demonstration before the tx is on-chain
        const taskId = crypto_1.default.randomUUID();
        const task = {
            id: taskId,
            consumerPubkey: consumer_pubkey,
            modelId: model_id,
            prompt,
            parameters,
            bounty,
            status: "Pending",
            createdAt: Date.now(),
        };
        db_1.db.createTask(task);
        // Broadcast event to listeners
        (0, events_1.broadcastEvent)({ event: "task_created", data: task });
        // Mocking transaction payload return
        const txPayload = Buffer.from(`Mock transaction payload for SubmitTask PDA for task ${taskId}`).toString("base64");
        return res.json({ task_id: taskId, tx_payload: txPayload });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
router.get("/tasks/:task_id", (req, res) => {
    const { task_id } = req.params;
    const task = db_1.db.getTask(task_id);
    if (!task) {
        return res.status(404).json({ error: "Task not found" });
    }
    return res.json({
        id: task.id,
        status: task.status,
        result_uri: task.resultUri,
        proof: task.proof,
        provider: task.providerPubkey,
        bounty: task.bounty
    });
});
exports.default = router;
//# sourceMappingURL=consumer.js.map