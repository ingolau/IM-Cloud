# Developer Guide

Welcome to the IM-Cloud Developer Guide! This document will help you understand the architecture, set up your development environment, and contribute to the project.

## Architecture Overview

IM-Cloud is a decentralized GPU marketplace built on the Solana blockchain. It connects owners of idle mid-range consumer GPUs with developers who need cost-effective, real-time inference for Generative AI (LLMs and Image Generation).

### High-Level Architecture Diagram
```
+-----------------------------------------------------------------------------------+
|                                 IM-Cloud Ecosystem                                |
|                                                                                   |
|  +--------------------+                                   +--------------------+  |
|  |   AI Developer     |                                   |   GPU Provider     |  |
|  |  (Consumer App)    |                                   |  (Worker Node)     |  |
|  |                    |                                   |                    |  |
|  | - Submits Task     |                                   | - 1-Click Client   |  |
|  | - Funds Escrow     |                                   | - Executes Model   |  |
|  | - Receives Result  |                                   | - Generates Proof  |  |
|  +---------+----------+                                   +---------+----------+  |
|            |                                                        |             |
|            | (API / RPC)                                (API / RPC) |             |
|            v                                                        v             |
|  +------------------------------------------------------------------------------+ |
|  |                            Off-Chain Infrastructure                          | |
|  |  - Task Routing Layer (P2P / Relay)                                          | |
|  |  - Model Registry & IPFS/Arweave for Model Weights                           | |
|  +---------------------------------+--------------------------------------------+ |
|                                    |                                              |
|                                    v                                              |
|  +------------------------------------------------------------------------------+ |
|  |                               Solana Blockchain                              | |
|  |                                                                              | |
|  |  +-------------------------+     +--------------------+   +---------------+  | |
|  |  | Solana RPC Node         | --> | IM-Cloud Program   |   | SPL Token     |  | |
|  |  | (API Interface)         |     | (Anchor/Rust)      |   | (Micropayments|  | |
|  |  +-------------------------+     | - Escrow Mgmt      |   +---------------+  | |
|  |                                  | - State Registry   |                      | |
|  |                                  | - Proof Verifier   |                      | |
|  |                                  +--------------------+                      | |
|  +------------------------------------------------------------------------------+ |
+-----------------------------------------------------------------------------------+
```

### Technology Stack
- **Blockchain**: Solana (high-throughput, low-latency consensus)
- **Smart Contracts**: Rust, Anchor Framework
- **Tokenomics**: SPL Tokens
- **Worker Node Client**: Rust (lightweight, zero-dependency binary)
- **Backend/Relay Services**: Node.js / TypeScript
- **Storage**: IPFS / Arweave
- **SDK**: TypeScript

## Development Setup

### Prerequisites
- Node.js v18+ and `pnpm`
- Rust toolchain (1.70+) and Cargo
- Solana CLI installed and configured
- Anchor CLI (`anchor-cli`)

### Quick Start
1. **Clone the repository:**
   ```bash
   git clone https://github.com/im-cloud/im-cloud.git
   cd im-cloud
   ```

2. **Install Node dependencies:**
   ```bash
   pnpm install
   ```

3. **Build the Smart Contracts:**
   ```bash
   cd programs/im_cloud
   cargo build-sbf
   ```

4. **Run Local Validator:**
   ```bash
   solana-test-validator
   ```

5. **Deploy Smart Contracts (in another terminal):**
   ```bash
   anchor deploy
   ```

## Code Structure

The repository is organized into the following key directories:

- `/programs/im_cloud`: The Solana smart contracts written in Rust using the Anchor framework. It manages state, task queues, and escrow.
- `/relay`: The off-chain Node.js/TypeScript indexer and relay service. It handles high-throughput task discovery and metadata management to reduce on-chain congestion.
- `/client`: The Rust CLI client used by Providers to join the network, claim tasks, and execute AI models locally.
- `/sdk`: The TypeScript SDK used by Consumers to interact with the IM-Cloud network, submit tasks, and retrieve results.
- `/docs`: Documentation files including APIs, deployment, and user guides.

## Contributing Guidelines

We welcome contributions from the community! To ensure a smooth process, please follow these steps:

1. **Fork the repository**: Create your own fork and work on a feature branch (`git checkout -b feature/my-new-feature`).
2. **Coding Standards**:
   - Follow standard Rust formatting (`cargo fmt`).
   - Run `cargo clippy` to ensure no linting warnings in the Solana programs and client.
   - For TypeScript code, follow the existing Prettier/ESLint rules.
3. **Write Tests**: Ensure any new features are covered by unit and integration tests.
4. **Run Tests**:
   - Solana Programs: `anchor test`
   - Relay: `pnpm test` in the `relay` directory
   - SDK: `pnpm test` in the `sdk` directory
5. **Commit Messages**: Write clear and concise commit messages. Prefix them with the component name if possible (e.g., `[Relay] Add new endpoint for task discovery`).
6. **Pull Requests**: Submit a PR to the `main` branch. Provide a detailed description of the changes and link to any relevant issues.

Thank you for contributing to IM-Cloud!
