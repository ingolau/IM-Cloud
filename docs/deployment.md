# Deployment Guide

This guide will walk you through deploying the IM-Cloud network components for production or testing environments:
1. Solana Smart Contracts (Anchor)
2. Off-Chain Relay + Web Dashboard (Node.js)
3. Provider Client (Rust)
4. Consumer SDK (TypeScript)

## 1. Prerequisites

Before you begin, ensure you have the following installed and configured on your deployment machine:
- Node.js v18+ and `pnpm`
- Rust toolchain (1.70+) and Cargo
- Solana CLI installed and configured
- Anchor CLI (`anchor-cli`)
- A Pinata (IPFS) API Key and Secret (for the Relay)
- A dedicated server or cloud instance (e.g., AWS, GCP, DigitalOcean) for hosting the Relay
- Docker and Docker Compose (for one-command deployment)

---

## 2. One-Command Deployment (Docker Compose)

The fastest way to get the entire IM-Cloud stack running locally:

```bash
docker compose up --build
```

This starts:
- **Solana** test validator on `:8899` (JSON-RPC) and `:8900` (WebSocket)
- **Relay + Dashboard** on `:3001` (REST API, WebSocket, and Web UI)

Once running:
- 🖥️ **Dashboard**: http://localhost:3001
- 📡 **API**: http://localhost:3001/api/v1/
- ⛓️ **Solana RPC**: http://localhost:8899

### Environment Variables

Create a `.env` file in the project root:

```env
# JWT secret for dashboard authentication (CHANGE IN PRODUCTION!)
JWT_SECRET=your-secure-random-secret

# Pinata IPFS Credentials (optional, uses mock storage if not set)
PINATA_API_KEY=your_pinata_api_key
PINATA_SECRET_API_KEY=your_pinata_secret_key
```

### Detached Mode

```bash
docker compose up --build -d    # run in background
docker compose logs -f          # follow logs
docker compose down             # stop
```

---

## 2. Environment Configuration

### Relay Configuration
The relay handles high-throughput, off-chain task discovery and metadata management. Create a `.env` file in the `relay` directory:

```env
# Server Port
PORT=3001

# Solana RPC Endpoint (Devnet/Mainnet/Localnet)
SOLANA_RPC_URL=https://api.devnet.solana.com

# Pinata IPFS Credentials
PINATA_API_KEY=your_pinata_api_key
PINATA_SECRET_API_KEY=your_pinata_secret_key

# Relay's Solana Keypair Path
RELAY_KEYPAIR_PATH=/home/user/.config/solana/id.json
```

---

## 3. Deployment Steps

### 3.1. Deploy Solana Program

The core logic resides in a Solana program built with the Anchor framework.

1. **Set the Solana Network:**
   Set your Solana CLI to the desired network (`localnet`, `devnet`, or `mainnet-beta`):
   ```bash
   solana config set --url devnet
   ```

2. **Build the Program:**
   Navigate to the IM-Cloud root directory and build the program:
   ```bash
   anchor build
   ```
   *Note: Ensure the program ID in `programs/im_cloud/src/lib.rs` and `Anchor.toml` matches the deployed program ID. If this is a new deployment, you may need to run `anchor keys sync` after the first build.*

3. **Deploy to the Network:**
   ```bash
   anchor deploy
   ```
   Ensure you have sufficient SOL in your deployment wallet to cover the deployment costs (usually a few SOL on Mainnet).

### 3.2. Deploy Off-Chain Relay

1. **Navigate to the relay directory:**
   ```bash
   cd relay
   ```
2. **Install dependencies:**
   ```bash
   pnpm install
   ```
3. **Build the TypeScript code:**
   ```bash
   pnpm build
   ```
4. **Start the server:**
   In a production environment, it is recommended to use PM2 or Docker to manage the Node.js process to ensure it stays alive and restarts on failure.
   
   Using PM2:
   ```bash
   npm install -g pm2
   pm2 start dist/index.js --name "im-cloud-relay"
   ```

### 3.3. Run Provider Client

The provider client allows a worker node to register hardware and execute tasks.

1. **Navigate to the client directory:**
   ```bash
   cd client
   ```
2. **Build the binary (release mode for better performance):**
   ```bash
   cargo build --release
   ```

3. **Execution:**
   The client requires a Solana wallet. You can use an existing keypair or generate a new one.

   Register as a provider:
   ```bash
   ./target/release/im-cloud-provider register \
     --keypair ./my-wallet.json \
     --gpu "RTX 4090"
   ```
   
   Start listening for tasks:
   ```bash
   ./target/release/im-cloud-provider listen \
     --keypair ./my-wallet.json \
     --relay-url https://relay.imcloud.network \
     --rpc-url https://api.devnet.solana.com
   ```

### 3.4. Using the Consumer SDK

Consumers interact with the network via the TypeScript SDK.

1. **Navigate to the SDK directory and build it:**
   ```bash
   cd sdk
   pnpm install
   pnpm build
   ```

2. **Publish or link the SDK (optional):**
   If you plan to use this in other projects locally, you can use `pnpm link` or publish it to npm if it's open source.

---

## 4. Monitoring and Logging

For production deployments, maintaining visibility into your services is crucial.

### Relay Monitoring
- **PM2 Logs**: If you are using PM2 to run the relay, you can view real-time logs using:
  ```bash
  pm2 logs im-cloud-relay
  ```
- **Application Logging**: Ensure that the `Winston` or `Pino` logger is configured to output JSON logs. You can pipe these logs into an ELK stack (Elasticsearch, Logstash, Kibana) or Datadog for centralized monitoring.
- **Health Checks**: Configure uptime monitoring (e.g., UptimeRobot, Pingdom) to poll the `/api/v1/health` endpoint (if available) or a lightweight route to ensure the relay API is responsive.

### Smart Contract Monitoring
- **Solana Explorer**: Use the Solana Explorer or Solscan to monitor transactions sent to your Program ID.
- **RPC Nodes**: Ensure your chosen RPC provider (e.g., QuickNode, Alchemy) dashboard is monitored for rate limits and high error rates.

### Provider Monitoring
- Providers running the Rust client should route `stdout` and `stderr` to a log file or systemd journal for debugging:
  ```bash
  ./target/release/im-cloud-provider listen ... > provider.log 2>&1 &
  ```
- Set up alerts if the listening loop crashes unexpectedly. 
