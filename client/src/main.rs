mod cli;
mod commands;
mod engine;
mod storage;

use clap::Parser;
use cli::{Cli, Commands};
use std::process;

#[tokio::main]
async fn main() {
    env_logger::init();

    let cli = Cli::parse();

    let result = match &cli.command {
        Commands::Register {
            gpu_model,
            vram_gb,
            performance_score,
        } => {
            commands::register(
                &cli.rpc_url,
                &cli.keypair_path,
                gpu_model,
                *vram_gb,
                *performance_score,
            )
            .await
        }
        Commands::Listen { min_bounty } => {
            commands::listen(&cli.relay_url, &cli.rpc_url, &cli.keypair_path, *min_bounty).await
        }
    };

    if let Err(e) = result {
        eprintln!("Error executing command: {}", e);
        process::exit(1);
    }
}
