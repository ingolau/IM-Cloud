# User Guide

Welcome to the IM-Cloud network! This guide explains how to interact with the platform as either a **Consumer** (someone requesting AI inference) or a **Provider** (someone sharing their compute power to earn tokens).

## 1. Overview

IM-Cloud is a decentralized GPU marketplace built on Solana. It leverages a hybrid architecture:
- **Off-Chain Relay**: For high-speed task discovery, assigning tasks, and IPFS metadata handling.
- **On-Chain Smart Contracts**: To secure token escrows, verifying proofs of inference, and ensuring trustless settlement.

---

## 2. Getting Started

### Creating a Solana Wallet
Before using IM-Cloud, you need a Solana wallet. You can use the Solana CLI to generate one.

```bash
solana-keygen new -o my-wallet.json
```

Ensure your wallet has some SOL to cover transaction fees. You can get free SOL on the Devnet using the Solana faucet.

```bash
solana airdrop 2 my-wallet.json --url devnet
```

---

## 3. Feature Walkthroughs

### 3.1. Participating as a Consumer

As a consumer, you interact with the network primarily through the `@im-cloud/sdk`. You use your Solana wallet to create inference tasks and lock SPL tokens in an escrow account to guarantee payment.

**Step 1: Initialize the Client**

```typescript
import { ImCloudClient } from "@im-cloud/sdk";
import { Connection, Keypair } from "@solana/web3.js";

// Initialize a connection to the Solana RPC
const connection = new Connection("https://api.devnet.solana.com", "confirmed");

// Load your keypair
const keypair = Keypair.fromSecretKey(new Uint8Array([...]));

// Instantiate the SDK client
const client = new ImCloudClient(
  connection,
  keypair,
  "https://relay.imcloud.network"
);
```

**Step 2: Submit a Task**

You request an AI inference job by specifying a model, prompt, and a bounty. The relay responds with a transaction payload, and your client SDK securely signs and submits the payload to the blockchain, moving your bounty tokens into escrow.

```typescript
const prompt = "Write a short story about an AI that learns to code.";
const bountyAmount = 1_000_000; // In lamports or smallest token denomination

console.log("Submitting task to IM-Cloud...");
const { taskId, txSignature } = await client.submitTask(
  "llama3-8b",
  prompt,
  bountyAmount
);

console.log(`Task ID: ${taskId}`);
console.log(`Transaction Signature: ${txSignature}`);
```

**Step 3: Fetch Results**

Once the transaction is confirmed, the provider network sees the task. You can poll the relay for the status of the inference job.

```typescript
console.log("Waiting for result...");

const interval = setInterval(async () => {
  const statusInfo = await client.getTaskStatus(taskId);
  console.log(`Status: ${statusInfo.status}`);

  if (statusInfo.status === "Completed") {
    console.log("Result URI:", statusInfo.result_uri);
    clearInterval(interval);
  }
}, 2000);
```

The `result_uri` will point to IPFS where the complete output is securely stored.

---

### 3.2. Participating as a Provider

Providers run a Rust-based CLI client to discover tasks, perform local inference, and submit cryptographic proofs back to the blockchain to claim their bounty.

**Prerequisites:**
- Rust and Cargo installed
- A compatible GPU (NVIDIA CUDA recommended)
- A Pinata API key (if manually handling large file pins)
- A Solana Wallet (`my-wallet.json`)

**Step 1: Register Your Node**

Before accepting tasks, you must register your hardware capabilities on-chain. This helps the network assign appropriate tasks to your machine.

```bash
# Registering with your keypair and GPU name
./target/release/im-cloud-provider register --keypair ./my-wallet.json --gpu "NVIDIA RTX 4090"
```

**Step 2: Start Listening for Tasks**

Run the client in listen mode. The client will continuously query the off-chain relay for tasks matching your hardware specifications.

```bash
# Starting the listening loop
./target/release/im-cloud-provider listen \
  --keypair ./my-wallet.json \
  --relay-url https://relay.imcloud.network \
  --rpc-url https://api.devnet.solana.com
```

**The Execution Flow:**
1. **Discovery:** The client fetches pending tasks from the relay.
2. **Claiming:** When a suitable task is found, the client cryptographically signs a claim message using your Ed25519 keypair and assigns the task to your node.
3. **Execution:** The inference engine runs the requested model locally with the provided prompt.
4. **Submission:** The generated result and a mock/actual zero-knowledge proof are sent to the relay. The relay handles uploading to IPFS and returns a transaction payload.
5. **Settlement:** The client signs and submits the payload to the Solana blockchain, claiming the escrowed tokens directly into your wallet.

---

## 4. Troubleshooting

### Invalid Signature or Unauthorized Error (Provider)
- **Symptom:** You see an "Unauthorized" error when claiming tasks or submitting results.
- **Solution:** Verify that your `my-wallet.json` matches the one you registered with. Ensure the Ed25519 signature correctly implements the payload hashing required by the relay.

### Task Never Completes (Consumer)
- **Symptom:** The task stays in a `Pending` state indefinitely.
- **Solution:** It's possible that the bounty you set is too low and no provider is willing to process it, or the model ID you requested is currently unavailable. Try increasing your bounty or ensuring you are requesting a supported model.

### No Tasks Found (Provider)
- **Symptom:** The provider logs "No tasks found" continuously.
- **Solution:** This usually means the network currently has no pending tasks matching your hardware profile, or the relay is unreachable. Double-check your `--relay-url` and ensure your node is registered.

### Missing Dependencies
- **Symptom:** Failed to run or compile the client.
- **Solution:** Ensure you have Rust and Solana CLI installed correctly and are up to date. You might need to run `cargo clean` and try `cargo build --release` again.

For further assistance, check our repository's Issues page or join the IM-Cloud community Discord.
