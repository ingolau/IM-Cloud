#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod cli;
mod commands;
mod engine;
mod hardware;
mod storage;
mod gui;

use clap::Parser;
use cli::{Cli, Commands};
use log::{info, warn};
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
                    // Auto-detect GPU if user didn't override the defaults
                    let (gpu_model, vram_gb, performance_score) =
                        if gpu_model == "RTX 4090" && *vram_gb == 24 && *performance_score == 20000 {
                            match crate::hardware::detect_gpu() {
                                Some(info) => {
                                    info!("Auto-detected GPU: {} ({}GB, score {})", info.gpu_model, info.vram_gb, info.performance_score);
                                    (info.gpu_model, info.vram_gb, info.performance_score)
                                }
                                None => {
                                    warn!("Could not auto-detect GPU. Using provided defaults.");
                                    (gpu_model.clone(), *vram_gb, *performance_score)
                                }
                            }
                        } else {
                            (gpu_model.clone(), *vram_gb, *performance_score)
                        };
                    commands::register(
                        &cli.rpc_url,
                        &cli.keypair_path,
                        &gpu_model,
                        vram_gb,
                        performance_score,
                    )
                    .await
                }
                Commands::Listen { min_bounty } => {
                    // Auto-detect GPU hardware
                    let (gpu_model, vram_gb, performance_score) =
                        match crate::hardware::detect_gpu() {
                            Some(info) => {
                                info!("Auto-detected GPU: {} ({}GB, score {})", info.gpu_model, info.vram_gb, info.performance_score);
                                (info.gpu_model.clone(), info.vram_gb, info.performance_score)
                            }
                            None => {
                                warn!("Could not auto-detect GPU. Using defaults (Unknown GPU).");
                                ("Unknown GPU".to_string(), 0u8, 0u32)
                            }
                        };
                    commands::listen(
                        &cli.relay_url,
                        &cli.rpc_url,
                        &cli.keypair_path,
                        *min_bounty,
                        cli.token.as_deref(),
                        &gpu_model,
                        vram_gb,
                        performance_score,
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
