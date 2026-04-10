# Component Breakdown

## 1. Provider Client (Worker Node)
**Responsibilities:**
- Register hardware capabilities (VRAM, GPU model, benchmarking score) on-chain.
- Continuously listen for assigned AI inference tasks via the off-chain relay or Solana RPC.
- Download necessary Generative AI models (LLMs, Stable Diffusion) from decentralized storage (e.g., IPFS).
- Execute inference tasks using an embedded engine (e.g., ONNX Runtime) to avoid dependency hell.
- Generate and submit the "Proof of Inference" hash alongside the result.
- Claim SPL token payments from the on-chain escrow upon successful verification.

**Interactions:**
- Communicates with the Solana Program via Solana RPC for registration, task updates, and claiming tokens.
- Fetches tasks from the Task Relay / Discovery layer.
- Downloads models from IPFS/Arweave.

## 2. Consumer SDK / API (Developer Node)
**Responsibilities:**
- Provide a simple interface for AI developers to submit inference jobs (text prompts, image parameters).
- Calculate required SPL tokens based on task complexity and current network rates.
- Create an on-chain task request and deposit the required SPL tokens into an escrow account.
- Monitor task status and retrieve the final inference result.
- Optionally verify the "Proof of Inference" locally.

**Interactions:**
- Uses the Solana RPC API to create transactions, fund escrows, and read task state.
- Interacts with decentralized storage to retrieve large inference results (e.g., high-res images).

## 3. Solana Program (Smart Contract)
**Responsibilities:**
- **Node Registry**: Maintain a global state of active, verified GPUs and their performance tiers.
- **Task Queue & Routing**: Store pending tasks and emit events for capable workers to pick them up (or assign them directly based on stake/reputation).
- **Automated Escrow**: Hold consumer SPL tokens securely until the task is completed and verified.
- **Verification**: Validate the "Proof of Inference" hash submitted by the worker.
- **Micropayments**: Settle compensation to the worker upon successful verification, or refund the consumer if the task fails or times out.

**Interactions:**
- Receives instructions from both the Consumer SDK and Provider Client via RPC.
- Integrates with the SPL Token Program for all token transfers.

## 4. Off-Chain Task Relay / Indexer
**Responsibilities:**
- While the source of truth is on-chain, an off-chain indexer/relay helps match tasks quickly without bloating the blockchain state.
- Indexes active workers and their availability.
- Facilitates low-latency P2P discovery between Consumers and Providers.
- Provides metadata and analytics (e.g., network capacity, current pricing).

**Interactions:**
- Subscribes to Solana Program events (via WebSocket/RPC).
- Serves HTTP/WebSocket requests to Consumer SDKs and Provider Clients.

## 5. Storage Layer (IPFS/Arweave)
**Responsibilities:**
- Host large Generative AI model weights (e.g., Stable Diffusion checkpoints, LLM GGUF files).
- Temporarily store large inference outputs (images) that are too large to fit in a Solana transaction payload.

**Interactions:**
- Read by the Provider Client to load models.
- Written by the Provider Client to upload results.
- Read by the Consumer SDK to retrieve results.
