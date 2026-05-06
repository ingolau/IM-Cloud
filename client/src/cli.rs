use clap::{Parser, Subcommand};

#[derive(Parser)]
#[command(author, version, about, long_about = None)]
pub struct Cli {
    #[command(subcommand)]
    pub command: Option<Commands>,

    /// URL for the Off-chain Relay
    #[arg(short = 'l', long, default_value = "https://cloud.im-vizzle.com")]
    pub relay_url: String,

    /// RPC URL for Solana
    #[arg(short = 'r', long, default_value = "http://127.0.0.1:8899")]
    pub rpc_url: String,

    /// Path to the provider's keypair JSON file
    #[arg(short, long, default_value = "provider_keypair.json")]
    pub keypair_path: String,

    /// Dashboard JWT token (links this provider to your web account)
    #[arg(short = 't', long)]
    pub token: Option<String>,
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cli_parse_register() {
        let args = vec!["im-cloud-provider", "register"];
        let cli = Cli::parse_from(args);
        match cli.command.unwrap() {
            Commands::Register { gpu_model, vram_gb, performance_score } => {
                assert_eq!(gpu_model, "RTX 4090");
                assert_eq!(vram_gb, 24);
                assert_eq!(performance_score, 20000);
            }
            _ => panic!("Expected Register command"),
        }
        assert_eq!(cli.relay_url, "https://cloud.im-vizzle.com");
        assert_eq!(cli.rpc_url, "http://127.0.0.1:8899");
        assert_eq!(cli.keypair_path, "provider_keypair.json");
    }

    #[test]
    fn test_cli_parse_listen_with_args() {
        let args = vec![
            "im-cloud-provider",
            "-l",
            "http://custom-relay:3000",
            "-r",
            "http://custom-rpc:8899",
            "-k",
            "custom_keypair.json",
            "listen",
            "--min-bounty",
            "100",
        ];
        let cli = Cli::parse_from(args);
        match cli.command.unwrap() {
            Commands::Listen { min_bounty } => {
                assert_eq!(min_bounty, 100);
            }
            _ => panic!("Expected Listen command"),
        }
        assert_eq!(cli.relay_url, "http://custom-relay:3000");
        assert_eq!(cli.rpc_url, "http://custom-rpc:8899");
        assert_eq!(cli.keypair_path, "custom_keypair.json");
    }
}
