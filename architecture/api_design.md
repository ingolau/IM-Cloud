# API Design

The IM-Cloud platform utilizes a hybrid architecture:
1. **Solana RPC / Smart Contracts (On-Chain)**: For trustless orchestration, registration, and SPL token micropayments.
2. **Relay API (Off-Chain)**: For high-throughput, low-latency task discovery and metadata management, ensuring the blockchain is only used for settlement and proof.

## 1. On-Chain Solana Program (Anchor Instructions)

### `InitializeNetwork`
- **Description:** Sets up the global state of the IM-Cloud network.
- **Accounts:** `Admin`, `GlobalState PDA`, `System Program`.
- **Arguments:** `base_fee` (u64).

### `RegisterProvider`
- **Description:** A worker node registers its hardware capabilities to start accepting tasks.
- **Accounts:** `Provider Wallet`, `Provider PDA`, `System Program`.
- **Arguments:** `gpu_model` (String), `vram_gb` (u8), `performance_score` (u32).

### `SubmitTask`
- **Description:** A consumer creates a task request and locks SPL tokens in an escrow PDA.
- **Accounts:** `Consumer Wallet`, `Task Escrow PDA`, `Consumer Token Account`, `Escrow Token Account`, `Token Program`, `System Program`.
- **Arguments:** `model_id` (String), `input_hash` (String), `bounty_amount` (u64), `timeout_at` (i64).

### `AssignTask` (Optional / Indexer-Driven)
- **Description:** An available provider claims a pending task, or the relay assigns it based on reputation.
- **Accounts:** `Provider Wallet`, `Provider PDA`, `Task Escrow PDA`.
- **Arguments:** `task_id` (Pubkey).

### `SubmitResultAndClaim`
- **Description:** The assigned provider submits the "Proof of Inference" and the result hash, and the escrow releases the SPL tokens to the provider's wallet.
- **Accounts:** `Provider Wallet`, `Provider PDA`, `Task Escrow PDA`, `Escrow Token Account`, `Provider Token Account`, `Token Program`.
- **Arguments:** `task_id` (Pubkey), `result_hash` (String), `proof_of_inference` (String).

### `RefundTask`
- **Description:** If a task times out without being completed, the consumer can reclaim their escrowed tokens.
- **Accounts:** `Consumer Wallet`, `Task Escrow PDA`, `Escrow Token Account`, `Consumer Token Account`, `Token Program`.
- **Arguments:** `task_id` (Pubkey).

## 2. Off-Chain Relay API (REST / WebSocket)

### Authentication/Authorization
The off-chain relay relies on cryptographic signatures of the user's Solana wallet (Ed25519) to authenticate requests. For example, a Provider claiming a task must sign a message proving they own the registered `provider_pubkey`.

### Endpoints

#### **Consumer Endpoints**

- **POST `/api/v1/consumer/tasks`**
  - **Description:** Submits a new inference task (LLM prompt or Image Gen params) to the off-chain relay. The relay returns a serialized Solana transaction for the consumer to sign and send, which locks the funds on-chain.
  - **Request Body:** `{"consumer_pubkey": "...", "model_id": "...", "prompt": "...", "parameters": {...}, "bounty": 1000}`
  - **Response:** `{"task_id": "...", "tx_payload": "..."}`

- **GET `/api/v1/consumer/tasks/{task_id}`**
  - **Description:** Polls or streams the status of a submitted task.
  - **Response:** `{"status": "Completed", "result_uri": "ipfs://...", "proof": "..."}`

#### **Provider Endpoints**

- **GET `/api/v1/provider/tasks/pending`**
  - **Description:** Providers fetch a list of available tasks that match their hardware capabilities (e.g., VRAM > 8GB).
  - **Query Params:** `?vram=12&min_bounty=500`
  - **Response:** `[{"task_id": "...", "model_id": "...", "prompt": "...", "bounty": 1000}]`

- **POST `/api/v1/provider/tasks/{task_id}/claim`**
  - **Description:** A provider signals intent to execute a task. The relay temporarily removes it from the pending list. Must include a signature proving ownership of the provider wallet.
  - **Request Body:** `{"provider_pubkey": "...", "signature": "..."}`
  - **Response:** `{"status": "Assigned"}`

- **POST `/api/v1/provider/tasks/{task_id}/result`**
  - **Description:** The provider uploads the result (if large, the relay pins it to IPFS) and the proof of inference. The relay then constructs the `SubmitResultAndClaim` transaction for the provider to sign and submit to the Solana network.
  - **Request Body:** `{"provider_pubkey": "...", "result_data": "...", "proof": "..."}`
  - **Response:** `{"tx_payload": "..."}`

#### **WebSocket (Real-time Events)**
- **`wss://relay.imcloud.network/events`**
  - **Description:** Real-time stream of task creation, assignment, and completion events. Consumers listen for their task ID to know when inference is complete. Providers listen for new tasks matching their tier.
