/**
 * IM-Cloud — User Demo
 * 
 * Simulates a consumer submitting an AI inference task,
 * waiting for a provider to complete it, and fetching the result.
 * Uses only native Node.js fetch — no dependencies needed.
 */

import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

// ─── Configuration ───────────────────────────────────────────────
const RELAY_URL = "http://localhost:3001";
const MODEL_ID  = "qwen2:0.5b";
const BOUNTY    = 100;

// ─── Helpers ─────────────────────────────────────────────────────
const KEYPAIR_FILE = resolve(import.meta.dirname, "demo_consumer_key.json");

async function getOrCreateKeypair() {
  // For this demo, we generate 32 random bytes as a "keypair"
  // In production, this would be a proper Ed25519 keypair
  try {
    const data = JSON.parse(await readFile(KEYPAIR_FILE, "utf8"));
    return data.publicKey;
  } catch {
    // Generate a mock base58 public key (32 random bytes → base58)
    const bytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(bytes);
    // Simple base58 encoding
    const chars = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
    let num = 0n;
    for (const b of bytes) num = num * 256n + BigInt(b);
    let b58 = "";
    while (num > 0n) {
      b58 = chars[Number(num % 58n)] + b58;
      num = num / 58n;
    }
    const pubkey = b58;
    await writeFile(KEYPAIR_FILE, JSON.stringify({ publicKey: pubkey }));
    return pubkey;
  }
}

// ─── Main ────────────────────────────────────────────────────────
console.log("\n" + "=".repeat(60));
console.log("  👤  IM-Cloud User Demo — Submit an AI Task");
console.log("=".repeat(60) + "\n");

// Step 1: Consumer identity
const consumerPubkey = await getOrCreateKeypair();
console.log("📦 Consumer Wallet");
console.log(`   Public Key: ${consumerPubkey.slice(0, 20)}...${consumerPubkey.slice(-8)}`);
console.log("");

// Step 2: Health check
console.log("🔍 Checking relay health...");
try {
  const health = await fetch(`${RELAY_URL}/health`);
  const h = await health.json();
  console.log(`   ✅ Relay is ${h.status}\n`);
} catch {
  console.log(`   ❌ Relay unreachable at ${RELAY_URL}`);
  console.log(`   Start it with: docker compose up -d\n`);
  process.exit(1);
}

// Step 3: Show available models
console.log("🤖 Model Info");
console.log(`   Model:     ${MODEL_ID}`);
console.log(`   Engine:    Ollama (provider-side)`);
console.log(`   Parameters: ~0.5B\n`);

// Step 4: Submit task
const PROMPT = "Explain quantum computing in 3 simple sentences.";

console.log("📝 Submitting inference task...");
console.log(`   Prompt: "${PROMPT}"`);
console.log(`   Bounty: ${BOUNTY} lamports\n`);

const submitResp = await fetch(`${RELAY_URL}/api/v1/consumer/tasks`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    consumer_pubkey: consumerPubkey,
    model_id: MODEL_ID,
    prompt: PROMPT,
    bounty: BOUNTY,
  }),
});

if (!submitResp.ok) {
  const err = await submitResp.text();
  console.log(`   ❌ Failed to submit: ${err}\n`);
  process.exit(1);
}

const submitData = await submitResp.json();
const taskId = submitData.task_id;
console.log(`   ✅ Task submitted successfully!`);
console.log(`   Task ID: ${taskId}\n`);

// Step 5: Poll for result
console.log("⏳ Waiting for a provider to pick up the task...");
console.log("   (The provider polls every 5 seconds)\n");

const MAX_WAIT_MS   = 60_000;
const POLL_INTERVAL = 2_000;
const startMs       = Date.now();
let completed       = false;
let lastStatus      = "";

while (Date.now() - startMs < MAX_WAIT_MS) {
  await new Promise(r => setTimeout(r, POLL_INTERVAL));

  const statusResp = await fetch(`${RELAY_URL}/api/v1/consumer/tasks/${taskId}`);
  const task = await statusResp.json();
  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);

  if (task.status !== lastStatus) {
    lastStatus = task.status;
    const icon = { Pending: "⏸️", Assigned: "🔧", Completed: "✅", Failed: "❌" }[task.status] || "❓";
    console.log(`   [${elapsed}s] ${icon}  Status: ${task.status}`);

    if (task.provider && task.status === "Assigned") {
      console.log(`           Provider: ${task.provider.slice(0, 20)}...`);
    }
  }

  if (task.status === "Completed") {
    console.log("");
    console.log("─".repeat(60));
    console.log("  📊  Task Result");
    console.log("─".repeat(60));
    console.log(`   Task ID:    ${taskId}`);
    console.log(`   Status:     Completed ✅`);
    console.log(`   Provider:   ${task.provider}`);
    console.log(`   Bounty:     ${task.bounty} lamports`);
    console.log(`   Proof:      ${task.proof}`);
    console.log(`   Result URI: ${task.result_uri}`);
    console.log("");

    // Display the actual AI inference output
    if (task.result_data) {
      console.log("─".repeat(60));
      console.log("  💬  AI Response");
      console.log("─".repeat(60) + "\n");
      // Wrap long lines for readability
      const lines = task.result_data.split("\n");
      for (const line of lines) {
        // Simple word-wrap at 54 chars
        let remaining = line;
        while (remaining.length > 54) {
          let breakAt = remaining.lastIndexOf(" ", 54);
          if (breakAt <= 0) breakAt = 54;
          console.log("   " + remaining.slice(0, breakAt));
          remaining = remaining.slice(breakAt).trimStart();
        }
        if (remaining) console.log("   " + remaining);
      }
      console.log("\n   " + "-".repeat(50));
    } else if (task.result_uri) {
      console.log("📥 Fetching from storage...");
      try {
        if (task.result_uri.startsWith("http")) {
          const resultResp = await fetch(task.result_uri);
          const text = await resultResp.text();
          console.log(`   AI Response: ${text}`);
        } else {
          console.log(`   Result URI: ${task.result_uri}`);
          console.log("   (Resolve via IPFS gateway in production)");
        }
      } catch (fetchErr) {
        console.log(`   ⚠️  Fetch failed: ${fetchErr.message}`);
      }
    }

    completed = true;
    break;
  }

  if (task.status === "Failed") {
    console.log(`\n   ❌ Task failed: ${task.error || "Unknown error"}\n`);
    break;
  }
}

if (!completed && lastStatus !== "Failed") {
  console.log(`\n   ⏰ Timed out after ${MAX_WAIT_MS / 1000}s`);
  console.log("   Is the provider running? Check with:");
  console.log("   Get-Process -Name im-cloud-provider");
}

console.log("\n" + "=".repeat(60));
console.log("  🎉 Demo complete!");
console.log("=".repeat(60) + "\n");
