# System Overview

IM-Cloud is a decentralized GPU marketplace built on the Solana blockchain. It connects owners of idle mid-range consumer GPUs (like the RTX 3060) with developers who need cost-effective, real-time inference for Generative AI (LLMs and Image Generation). By bypassing traditional cloud monopolies, IM-Cloud offers ultra-low-cost compute while giving a "second life" to consumer hardware.

The platform orchestrates task routing, node verification, and payments completely on-chain via Solana Programs (Anchor/Rust) and SPL token micropayments, ensuring a high-throughput, secure, and trustless sharing economy.

## High-Level Architecture Diagram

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

## Technology Stack
- **Blockchain**: Solana (high-throughput, low-latency consensus)
- **Smart Contracts**: Rust, Anchor Framework
- **Tokenomics**: SPL Tokens
- **Worker Node Client**: Go or Rust (lightweight, zero-dependency binary), incorporating ONNX Runtime / TensorRT for AI inference.
- **Backend/Relay Services**: Node.js / TypeScript (for off-chain task discovery and metadata).
- **Storage**: IPFS / Arweave (for decentralized storage of model weights and large inference results).
- **Communication**: Solana JSON RPC API.

## Design Principles
1. **Decentralization**: Minimize centralized points of failure. Orchestration and payments are trustless and verified on-chain.
2. **Frictionless Onboarding**: The provider client must be one-click deployable, requiring no complex environment setup (like CUDA toolkit installations) from the user.
3. **Optimized for GenAI**: Prioritize network routing and client architecture specifically for LLMs and Stable Diffusion.
4. **Verifiability**: Ensure robust Proof of Inference to guarantee computation integrity and prevent fraudulent task submissions.
5. **Cost-Efficiency**: Maintain lean off-chain infrastructure to ensure the target 40x cost reduction compared to AWS/Google.
