# IM-Cloud User Guide

Welcome to the IM-Cloud network! This guide will explain how to interact with the platform as either a **Consumer** (someone requesting AI inference) or a **Provider** (someone sharing their compute power to earn tokens).

## 1. Overview

IM-Cloud is a decentralized GPU marketplace built on Solana. It leverages a hybrid architecture:
- **Off-Chain Relay**: For high-speed task discovery, assigning tasks, and IPFS metadata handling.
- **On-Chain Smart Contracts**: To secure token escrows, verifying proofs of inference, and ensuring trustless settlement.

## 2. Participating as a Consumer

As a consumer, you interact with the network primarily through the `ImCloudClient` SDK. You use your Solana wallet to create inference tasks and lock SPL tokens in an escrow account to guarantee payment.

### Step 1: Initialize the Client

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

### Step 2: Submit a Task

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

### Step 3: Fetch Results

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

## 3. Participating as a Provider

Providers run a Rust-based CLI client to discover tasks, perform local inference, and submit cryptographic proofs back to the blockchain to claim their bounty.

### Prerequisites

- Rust and Cargo installed
- A compatible GPU (NVIDIA CUDA recommended)
- A Pinata API key (if manually handling large file pins)
- A Solana Wallet (`keypair.json`)

### Step 1: Register Your Node

Before accepting tasks, you must register your hardware capabilities on-chain. This helps the network assign appropriate tasks to your machine.

```bash
# Registering with your keypair and GPU name
./im-cloud-provider register --keypair ./provider-wallet.json --gpu "NVIDIA RTX 4090"
```

### Step 2: Start Listening for Tasks

Run the client in listen mode. The client will continuously query the off-chain relay for tasks matching your hardware specifications.

```bash
# Starting the listening loop
./im-cloud-provider listen \
  --keypair ./provider-wallet.json \
  --relay-url https://relay.imcloud.network \
  --rpc-url https://api.devnet.solana.com
```

### The Execution Flow

1. **Discovery:** The client fetches pending tasks from the relay.
2. **Claiming:** When a suitable task is found, the client cryptographically signs a claim message using your Ed25519 keypair and assigns the task to your node.
3. **Execution:** The ONNX/TensorRT inference engine runs the requested model locally with the provided prompt.
4. **Submission:** The generated result and a mock/actual zero-knowledge proof are sent to the relay. The relay handles uploading to IPFS and returns a transaction payload.
5. **Settlement:** The client signs and submits the payload to the Solana blockchain, claiming the escrowed tokens directly into your wallet.

---

For technical API details or deployment infrastructure, please refer to the `API.md` and `DEPLOYMENT.md` files.
