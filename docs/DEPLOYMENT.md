# IM-Cloud Deployment Guide

This guide will walk you through deploying the IM-Cloud network components:
1. Solana Smart Contracts (Anchor)
2. Off-Chain Relay (Node.js)
3. Provider Client (Rust)
4. Consumer SDK (TypeScript)

## Prerequisites

- Node.js v18+ and `pnpm`
- Rust toolchain and Cargo
- Solana CLI installed and configured
- Anchor CLI (`anchor-cli`)
- A Pinata (IPFS) API Key and Secret

## 1. Deploy Solana Program

The core logic resides in a Solana program built with the Anchor framework.

### Build and Deploy

1. Ensure your Solana CLI is set to the desired network (`localnet`, `devnet`, or `mainnet-beta`):
   ```bash
   solana config set --url localhost
   ```
2. Navigate to the IM-Cloud root directory.
3. Build the program:
   ```bash
   anchor build
   ```
   *Note: Ensure the program ID in `programs/im-cloud/src/lib.rs` and `Anchor.toml` matches the deployed program ID. If this is a new deployment, you may need to run `anchor keys sync` after the first build.*
4. Deploy to the network:
   ```bash
   anchor deploy
   ```

## 2. Deploy Off-Chain Relay

The relay handles high-throughput, off-chain task discovery and metadata management.

### Environment Setup

Create a `.env` file in the `relay` directory:

```env
PORT=3001
SOLANA_RPC_URL=http://127.0.0.1:8899
PINATA_API_KEY=your_pinata_api_key
PINATA_SECRET_API_KEY=your_pinata_secret_key
RELAY_KEYPAIR_PATH=~/.config/solana/id.json
```

### Build and Run

1. Navigate to the relay directory:
   ```bash
   cd relay
   ```
2. Install dependencies:
   ```bash
   pnpm install
   ```
3. Build the TypeScript code:
   ```bash
   pnpm build
   ```
4. Start the server:
   ```bash
   pnpm start
   ```

*In a production environment, it is recommended to use PM2 or Docker to manage the Node.js process.*

## 3. Run Provider Client

The provider client allows a worker node to register hardware and execute tasks.

### Build the Rust Client

1. Navigate to the client directory:
   ```bash
   cd client
   ```
2. Build the binary (release mode for better performance):
   ```bash
   cargo build --release
   ```

### Execution

The client requires a Solana wallet. You can use an existing keypair or the client will generate one automatically if a valid path is not provided.

1. Register as a provider:
   ```bash
   ./target/release/im-cloud-provider register --keypair ./my-wallet.json --gpu "RTX 4090"
   ```
2. Start listening for tasks:
   ```bash
   ./target/release/im-cloud-provider listen --keypair ./my-wallet.json --relay-url http://localhost:3001 --rpc-url http://127.0.0.1:8899
   ```

## 4. Using the Consumer SDK

Consumers interact with the network via the TypeScript SDK.

### Installation

1. Navigate to the SDK directory and build it:
   ```bash
   cd sdk
   pnpm install
   pnpm build
   ```

### Quick Start Example

You can run the end-to-end example script to see the complete flow:

```bash
cd sdk
pnpm dev examples/e2e.ts
```

This script demonstrates generating a consumer wallet, funding it, submitting a task to the relay, and querying the result status.
