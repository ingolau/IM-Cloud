import { spawn } from "child_process";
import { Keypair } from "@solana/web3.js";
import { IMCloudClient } from "../sdk/src/client";
import { storageClient } from "../sdk/src/storage";
import { app, server } from "../relay/src/index";
import * as path from "path";

async function runE2E() {
  console.log("🚀 Starting E2E Integration Test...");

  // 1. Start the Relay Server
  const PORT = 8899; // Using custom port for e2e
  await new Promise<void>((resolve) => {
    server.listen(PORT, () => {
      console.log(`📡 Relay Server started on port ${PORT}`);
      resolve();
    });
  });

  const relayUrl = `http://localhost:${PORT}`;

  // 2. Start the Rust Provider Client
  console.log("⚙️ Starting Provider Client (Rust)...");
  
  const clientProcess = spawn("cargo", ["run", "--", "--relay-url", relayUrl, "--keypair-path", "e2e_provider.json", "listen", "--min-bounty", "0"], {
    cwd: path.join(__dirname, "../client"),
    stdio: "pipe",
  });

  clientProcess.stdout.on("data", (data) => {
    console.log(`[Provider] ${data.toString().trim()}`);
  });

  clientProcess.stderr.on("data", (data) => {
    console.error(`[Provider Error] ${data.toString().trim()}`);
  });

  // Give provider client a couple of seconds to start and register/listen
  await new Promise((resolve) => setTimeout(resolve, 5000));

  try {
    const originalFetch = storageClient.fetch;
    storageClient.fetch = async (uri: string) => {
      if (uri.startsWith("ipfs://mockHash")) {
        return { data: Buffer.from("Mocked data because PINATA key was missing") };
      }
      return originalFetch.call(storageClient, uri);
    };

    // 3. Setup Consumer SDK
    console.log("🧑‍💻 Setup Consumer SDK...");
    const consumerWallet = Keypair.generate();
    const sdkClient = new IMCloudClient({
      relayUrl,
      wallet: consumerWallet,
    });

    // 4. Submit Task
    console.log("📝 Submitting Task...");
    const task = await sdkClient.submitTask({
      modelId: "qwen2:0.5b",
      prompt: "Tell me a short joke about a programmer.",
      bounty: 100,
    });

    console.log(`✅ Task Submitted! Task ID: ${task.taskId}`);
    console.log(`💰 Transaction Payload to lock escrow: ${task.txPayload}`);

    // 5. Wait for result
    console.log("⏳ Waiting for result (polling)...");
    const result = await sdkClient.waitForResult(task.taskId, 15000, 2000);

    console.log("🎉 Task Completed Successfully!");
    console.log(`📄 Result Data: ${result.data}`);
    console.log(`🔒 Proof: ${result.proof}`);
    
    console.log("✅ E2E Test Passed!");
  } catch (err: any) {
    console.error("❌ E2E Test Failed:", err.message);
    if (err.response) {
      console.error("Response data:", err.response.data);
    }
    process.exitCode = 1;
  } finally {
    console.log("🛑 Cleaning up...");
    clientProcess.kill("SIGINT");
    server.close();
  }
}

runE2E();
