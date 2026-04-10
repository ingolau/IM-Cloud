# IM-Cloud Relay API Documentation

The IM-Cloud off-chain relay provides high-throughput, low-latency task discovery and metadata management, ensuring the blockchain is only used for settlement and proof.

## Base URL

By default, the relay API runs on `http://localhost:3001`.

## Authentication

The off-chain relay relies on cryptographic signatures of the user's Solana wallet (Ed25519) to authenticate requests. For example, a Provider claiming a task or submitting a result must sign a specific message proving they own the registered `provider_pubkey`.

---

## Consumer Endpoints

### 1. Submit a New Task

Submits a new inference task (LLM prompt or Image Gen params) to the off-chain relay.

- **URL:** `/api/v1/consumer/tasks`
- **Method:** `POST`
- **Content-Type:** `application/json`

#### Request Body

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `consumer_pubkey` | String | Yes | The Solana public key of the consumer creating the task. |
| `model_id` | String | Yes | The ID of the AI model to use (e.g., `llama3-8b`). |
| `prompt` | String | No | The input prompt for the AI model. |
| `parameters` | Object | No | Additional parameters for the inference (e.g., `temperature`, `max_tokens`). |
| `bounty` | Number | Yes | The amount of tokens/lamports offered as a bounty for completing the task. |

#### Example Request

```json
{
  "consumer_pubkey": "5YwQ...3jPZ",
  "model_id": "llama3-8b",
  "prompt": "Write a haiku about decentralized computing.",
  "parameters": {
    "temperature": 0.7
  },
  "bounty": 1000
}
```

#### Success Response

- **Code:** `200 OK`
- **Content:**
  ```json
  {
    "task_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "tx_payload": "TW9jayB0cmFuc2FjdGlvbiBwYXlsb2FkIGZvciBTdWJtaXRUYXNrIFBEQSBmb3IgdGFzayBhMWIyYzNkNC1lNWY2LTc4OTAtYWJjZC1lZjEyMzQ1Njc4OTA="
  }
  ```
  *(Note: `tx_payload` is a base64 encoded transaction payload that the consumer should sign and submit to the Solana network).*

#### Error Response

- **Code:** `400 Bad Request`
- **Content:** `{"error": "Missing required fields"}`

---

### 2. Get Task Status

Retrieves the current status and results (if completed) of a specific task.

- **URL:** `/api/v1/consumer/tasks/:task_id`
- **Method:** `GET`

#### URL Parameters

| Parameter | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `task_id` | String | Yes | The ID of the task to retrieve. |

#### Success Response (Pending/Assigned)

- **Code:** `200 OK`
- **Content:**
  ```json
  {
    "id": "a1b2c3d4...",
    "status": "Pending",
    "bounty": 1000
  }
  ```

#### Success Response (Completed)

- **Code:** `200 OK`
- **Content:**
  ```json
  {
    "id": "a1b2c3d4...",
    "status": "Completed",
    "result_uri": "ipfs://Qm...",
    "proof": "zk-proof-data...",
    "provider": "9xQe...Lp1M",
    "bounty": 1000
  }
  ```

#### Error Response

- **Code:** `404 Not Found`
- **Content:** `{"error": "Task not found"}`

---

## Provider Endpoints

### 1. List Pending Tasks

Fetches a list of available tasks that have not yet been assigned to a provider.

- **URL:** `/api/v1/provider/tasks/pending`
- **Method:** `GET`

#### Query Parameters

| Parameter | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `min_bounty` | Number | No | Filter tasks to only include those with a bounty greater than or equal to this value. Default is `0`. |

#### Success Response

- **Code:** `200 OK`
- **Content:**
  ```json
  [
    {
      "task_id": "a1b2c3d4...",
      "model_id": "llama3-8b",
      "prompt": "Write a haiku...",
      "bounty": 1000,
      "created_at": 1698765432100
    }
  ]
  ```

---

### 2. Claim a Task

A provider signals intent to execute a task. The relay temporarily removes it from the pending list and assigns it to the provider.

- **URL:** `/api/v1/provider/tasks/:task_id/claim`
- **Method:** `POST`
- **Content-Type:** `application/json`

#### URL Parameters

| Parameter | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `task_id` | String | Yes | The ID of the task to claim. |

#### Request Body

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `provider_pubkey` | String | Yes | The Solana public key of the provider claiming the task. |
| `signature` | String | Yes | Base58 encoded Ed25519 signature of the `message`. |
| `message` | String | Yes | The exact string: `claim-task-{task_id}`. |

#### Example Request

```json
{
  "provider_pubkey": "9xQe...Lp1M",
  "signature": "3KjG...",
  "message": "claim-task-a1b2c3d4..."
}
```

#### Success Response

- **Code:** `200 OK`
- **Content:** `{"status": "Assigned"}`

#### Error Responses

- **Code:** `400 Bad Request` (Missing fields, invalid pubkey format, or task not available)
- **Code:** `401 Unauthorized` (Invalid signature or message format)
- **Code:** `404 Not Found` (Task does not exist)

---

### 3. Submit Task Result

The provider uploads the inference result and proof. The relay handles uploading large results to IPFS and returns a transaction payload for the provider to claim their bounty on-chain.

- **URL:** `/api/v1/provider/tasks/:task_id/result`
- **Method:** `POST`
- **Content-Type:** `application/json`

#### URL Parameters

| Parameter | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `task_id` | String | Yes | The ID of the task being submitted. |

#### Request Body

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `provider_pubkey` | String | Yes | The Solana public key of the provider submitting the result. |
| `result_data` | String | Yes | The output of the AI inference (text or base64 encoded data). |
| `proof` | String | Yes | The proof of inference (e.g., a zero-knowledge proof or a deterministic hash). |
| `signature` | String | Yes | Base58 encoded Ed25519 signature of the `message`. |
| `message` | String | Yes | The exact string: `submit-result-{task_id}-{dataHash}-{proof}`, where `dataHash` is the `sha256` hash of `result_data` in hex format. |

#### Example Request

```json
{
  "provider_pubkey": "9xQe...Lp1M",
  "result_data": "Here is the haiku:\nDecentralized nodes,\nComputing power shared fast,\nAI everywhere.",
  "proof": "zk-proof-data-12345",
  "signature": "5tYh...",
  "message": "submit-result-a1b2c3d4...-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855-zk-proof-data-12345"
}
```

#### Success Response

- **Code:** `200 OK`
- **Content:**
  ```json
  {
    "tx_payload": "U3VibWl0UmVzdWx0QW5kQ2xhaW0gUERBIHR4IHBheWxvYWQgZm9yIHRhc2sgYTFiMmMzZDQuLi4=",
    "result_uri": "ipfs://Qm..."
  }
  ```

#### Error Responses

- **Code:** `400 Bad Request` (Missing fields, task not assigned, invalid pubkey format)
- **Code:** `401 Unauthorized` (Invalid signature or message format)
- **Code:** `403 Forbidden` (Task assigned to a different provider)
- **Code:** `404 Not Found` (Task does not exist)

---

## Real-time Events (WebSocket)

The relay provides a WebSocket endpoint for real-time updates on task status.

- **URL:** `ws://localhost:3001` (or `wss://relay.imcloud.network/events` in production)

### Connection Event
Upon successful connection, the server sends:
```json
{
  "event": "connected",
  "message": "Welcome to IM-Cloud Relay"
}
```

### Task Created Event
Broadcasted when a new task is submitted by a consumer. Providers can listen for this to quickly discover new tasks without polling.
```json
{
  "event": "task_created",
  "data": {
    "id": "a1b2c3d4...",
    "consumerPubkey": "5YwQ...3jPZ",
    "modelId": "llama3-8b",
    "bounty": 1000,
    "status": "Pending",
    "createdAt": 1698765432100
  }
}
```

### Task Assigned Event
Broadcasted when a provider successfully claims a task.
```json
{
  "event": "task_assigned",
  "data": {
    "task_id": "a1b2c3d4...",
    "provider": "9xQe...Lp1M"
  }
}
```

### Task Completed Event
Broadcasted when a provider successfully submits the result. Consumers can listen for this to know when their inference is ready.
```json
{
  "event": "task_completed",
  "data": {
    "task_id": "a1b2c3d4...",
    "result_uri": "ipfs://Qm...",
    "proof": "zk-proof-data..."
  }
}
```
