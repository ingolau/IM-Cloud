#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod cli;
mod commands;
mod engine;
mod storage;
mod gui;

use clap::Parser;
use cli::{Cli, Commands};
use std::process;
use std::env;

fn main() {
    env_logger::init();

    // If there are arguments provided (other than the binary itself), run in CLI mode.
    let args: Vec<String> = env::args().collect();
    if args.len() > 1 {
        // Run CLI asynchronously
        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(async {
            let cli = Cli::parse();

            let result = match &cli.command.unwrap() {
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
                    commands::listen(
                        &cli.relay_url,
                        &cli.rpc_url,
                        &cli.keypair_path,
                        *min_bounty,
                        cli.token.as_deref(),
                        "Unknown GPU",
                        0,
                        0,
                    ).await
                }
            };

            if let Err(e) = result {
                eprintln!("Error executing command: {}", e);
                process::exit(1);
            }
        });
    } else {
        // Run GUI synchronously on the main thread
        if let Err(e) = gui::run_gui() {
            eprintln!("GUI Error: {}", e);
            process::exit(1);
        }
    }
}
