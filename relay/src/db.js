"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.db = void 0;
const web3_js_1 = require("@solana/web3.js");
// In-memory database
class Database {
    tasks = new Map();
    providers = new Map();
    createTask(task) {
        this.tasks.set(task.id, task);
    }
    getTask(id) {
        return this.tasks.get(id);
    }
    updateTask(id, updates) {
        const existing = this.tasks.get(id);
        if (existing) {
            this.tasks.set(id, { ...existing, ...updates });
        }
    }
    getPendingTasks(minBounty = 0) {
        return Array.from(this.tasks.values()).filter((t) => t.status === "Pending" && t.bounty >= minBounty);
    }
    registerProvider(pubkey, data) {
        this.providers.set(pubkey, data);
    }
    getProvider(pubkey) {
        return this.providers.get(pubkey);
    }
}
exports.db = new Database();
//# sourceMappingURL=db.js.map