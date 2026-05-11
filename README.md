# IM-Cloud: Decentralized GPU Marketplace on Solana

## Project Overview
IM-Cloud is a decentralized GPU marketplace built on the Solana blockchain. It connects millions of idle mid-range GPUs (e.g., RTX 3060) from gamers and netcafes into a unified network, providing ultra-low-cost inference for Generative AI (LLMs and Image Generation). By bypassing traditional cloud monopolies, IM-Cloud brings inference costs down by 40x through a sharing economy model, while giving a "second life" to consumer hardware.

## Features
- **Aggregated Supply**: Connects idle consumer GPUs into a unified AI compute network.
- **On-Chain Orchestration**: Utilizes Solana smart contracts for task routing and capability-based assignment.
- **Generative AI Focus**: Optimized for real-time LLM text generation and high-speed 2D image synthesis (Stable Diffusion).
- **One-Click Deployment**: Lightweight client allows providers to join instantly without complex dependencies.
- **SPL Token Micropayments**: Settles worker compensation in real-time ($0.14/hr) with Solana's high-throughput ledger.
- **Verification Layer**: Implements "Proof of Inference" recorded on-chain to prevent fraudulent results.

## Installation Instructions

### Prerequisites
- Node.js v18+ and `pnpm`
- Rust toolchain (1.70+) and Cargo
- Solana CLI
- Anchor CLI

### Repository Setup
```bash
git clone https://github.com/im-cloud/im-cloud.git
cd im-cloud

# Install Node dependencies
pnpm install

# Build the Solana programs
cd programs/im_cloud
cargo build-sbf
cd ../..

# Build the Relay
cd relay
pnpm build
cd ..

# Build the SDK
cd sdk
pnpm build
cd ..

# Build the Provider Client
cd client
cargo build --release
cd ..
```

## Quick Start Guide

### Start the Local Environment
1. Start a local Solana test validator:
```bash
solana-test-validator
```

2. Deploy the smart contract:
```bash
anchor deploy
```

3. Start the Relay off-chain indexer:
```bash
cd relay
cp .env.example .env # Configure your environment variables
pnpm start
```

4. Run a Provider Node:
```bash
cd client
./target/release/im-cloud-provider register --keypair ./wallet.json --gpu "RTX 3060"
./target/release/im-cloud-provider listen --keypair ./wallet.json --relay-url http://localhost:3001
```

5. Submit a Task as a Consumer:
```typescript
import { ImCloudClient } from "@im-cloud/sdk";
// Initialize client and submit task
const client = new ImCloudClient(connection, keypair, "http://localhost:3001");
await client.submitTask("llama3-8b", "Hello world!", 1000);
```

## Configuration Options

### Relay Configuration (`relay/.env`)
- `PORT`: Port for the relay API (default: 3001)
- `SOLANA_RPC_URL`: URL of the Solana RPC node
- `PINATA_API_KEY`: API key for IPFS storage
- `PINATA_SECRET_API_KEY`: Secret key for IPFS storage
- `RELAY_KEYPAIR_PATH`: Path to the relay's Solana keypair

### Client Configuration
The provider client accepts command-line arguments:
- `--keypair`: Path to the Solana wallet keypair
- `--relay-url`: URL of the off-chain relay
- `--rpc-url`: Solana RPC URL
- `--gpu`: GPU model identifier

For more details, see the [Documentation](docs/) directory.
2026-May
