#!/bin/bash
set -e

# Create solana config directory
mkdir -p /root/.config/solana

# Generate default payer keypair if not present
if [ ! -f /root/.config/solana/id.json ]; then
    solana-keygen new --no-bip39-passphrase -o /root/.config/solana/id.json
    echo "Generated default payer keypair."
fi

# Extract the program ID from the keypair built during Docker build
PROGRAM_ID=$(solana-keygen pubkey /programs/im_cloud-keypair.json)

echo "============================================"
echo "  IM-Cloud - Local Solana Test Validator"
echo "  Program ID : ${PROGRAM_ID}"
echo "  RPC URL    : http://0.0.0.0:8899"
echo "============================================"

# Start the test validator with the program pre-loaded into genesis.
# Using --bpf-program ensures the program is available immediately
# without needing a separate deploy step.
# --limit-ledger-size reduces memory usage for local dev.
exec solana-test-validator \
    --rpc-port 8899 \
    --bpf-program "${PROGRAM_ID}" /programs/im_cloud.so \
    --limit-ledger-size 100 \
    --reset
