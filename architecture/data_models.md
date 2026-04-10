# Data Models & Schemas

## 1. On-Chain Data Models (Solana Program State)

### Provider/Worker Account (PDA)
Maintains the registration and reputation of a GPU worker node.
- `provider_pubkey` (Pubkey): The wallet address of the worker.
- `gpu_model` (String): e.g., "RTX 3060".
- `vram_gb` (u8): e.g., 12.
- `performance_score` (u32): A benchmark score used for task routing.
- `is_active` (bool): Whether the node is currently accepting tasks.
- `reputation` (u32): Successful tasks completed minus failed/fraudulent tasks.
- `tasks_completed` (u64): Total successful tasks.

### Task Escrow Account (PDA)
Created by the consumer when submitting an inference request.
- `task_id` (Pubkey/Hash): Unique identifier for the task.
- `consumer_pubkey` (Pubkey): The wallet address requesting the task.
- `assigned_provider` (Option<Pubkey>): The provider assigned to execute the task.
- `model_id` (String): e.g., "stable-diffusion-v1-5" or "llama-3-8b-instruct".
- `input_hash` (String): Hash of the prompt/parameters (stored off-chain).
- `bounty_amount` (u64): SPL tokens locked in escrow.
- `status` (Enum): `Pending`, `Assigned`, `Completed`, `Failed`, `Disputed`.
- `created_at` (i64): Timestamp of task creation.
- `timeout_at` (i64): Timestamp after which the task can be refunded or reassigned.
- `result_hash` (Option<String>): The Proof of Inference or hash of the result stored off-chain.

### Network Config (Global PDA)
- `admin_pubkey` (Pubkey): The platform admin.
- `base_fee` (u64): The minimum SPL token fee per inference hour (e.g., equivalent to $0.14/hr).
- `fee_recipient` (Pubkey): The wallet receiving platform fees (if any).

## 2. Off-Chain Data Models (Relay/Indexer DB - e.g., PostgreSQL/MongoDB)

### Task Request (Off-Chain Metadata)
- `task_id` (String): Matches the on-chain task ID.
- `model_id` (String): The model to run.
- `prompt` (String): The text prompt (for LLMs) or image description (for Stable Diffusion).
- `parameters` (JSON): e.g., `{"max_tokens": 100, "temperature": 0.7}` or `{"width": 512, "height": 512, "steps": 20}`.
- `status` (String): Synced with on-chain status.
- `result_uri` (String): IPFS/Arweave link to the final output.
- `proof_of_inference` (String): Cryptographic proof of computation.

### Model Registry
- `model_id` (String): e.g., "llama-3-8b".
- `type` (Enum): `LLM`, `IMAGE`.
- `weights_uri` (String): IPFS link to the model file (e.g., GGUF format).
- `min_vram` (u8): Minimum VRAM required to run this model.
- `estimated_cost` (u64): Estimated SPL token cost per request.

## API Contracts

### Consumer -> Relay (Submit Task)
**POST `/api/v1/tasks`**
**Request Body:**
```json
{
  "consumer_pubkey": "...",
  "model_id": "stable-diffusion-v1-5",
  "prompt": "A futuristic decentralized GPU marketplace on Solana, cyberpunk style",
  "parameters": {
    "width": 512,
    "height": 512,
    "steps": 20
  },
  "bounty": 1000000 // In SPL token lamports
}
```
**Response:**
```json
{
  "task_id": "...",
  "transaction_payload": "..." // Base64 encoded serialized Solana transaction to sign and send
}
```

### Provider -> Relay (Fetch Task)
**GET `/api/v1/tasks/pending?vram=12`**
**Response:**
```json
[
  {
    "task_id": "...",
    "model_id": "llama-3-8b",
    "prompt": "Explain Solana smart contracts",
    "parameters": {"max_tokens": 500},
    "bounty": 500000
  }
]
```

### Provider -> Relay (Submit Result)
**POST `/api/v1/tasks/{task_id}/result`**
**Request Body:**
```json
{
  "provider_pubkey": "...",
  "result_uri": "ipfs://...",
  "proof_of_inference": "0xABC123...",
  "transaction_signature": "..." // The tx signature of the on-chain status update and token claim
}
```
