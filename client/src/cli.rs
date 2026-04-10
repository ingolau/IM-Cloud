use clap::{Parser, Subcommand};

#[derive(Parser)]
#[command(author, version, about, long_about = None)]
pub struct Cli {
    #[command(subcommand)]
    pub command: Commands,

    /// URL for the Off-chain Relay
    #[arg(short = 'l', long, default_value = "http://localhost:3000")]
    pub relay_url: String,

    /// RPC URL for Solana
    #[arg(short = 'r', long, default_value = "http://127.0.0.1:8899")]
    pub rpc_url: String,

    /// Path to the provider's keypair JSON file
    #[arg(short, long, default_value = "provider_keypair.json")]
    pub keypair_path: String,
}

#[derive(Subcommand)]
pub enum Commands {
    /// Register the provider's hardware capabilities on-chain
    Register {
        #[arg(long, default_value = "RTX 4090")]
        gpu_model: String,

        #[arg(long, default_value_t = 24)]
        vram_gb: u8,

        #[arg(long, default_value_t = 20000)]
        performance_score: u32,
    },
    /// Listen to the relay for pending tasks and execute them
    Listen {
        #[arg(long, default_value_t = 0)]
        min_bounty: u64,
    },
}
