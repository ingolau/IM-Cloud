use anchor_lang::prelude::*;

pub mod state;
pub mod instructions;
pub mod errors;

pub use instructions::*;

declare_id!("11111111111111111111111111111111"); // Replace with actual program ID later

#[program]
pub mod im_cloud {
    use super::*;

    pub fn initialize_network(ctx: Context<InitializeNetwork>, base_fee: u64, fee_recipient: Pubkey) -> Result<()> {
        initialize_network_handler(ctx, base_fee, fee_recipient)
    }

    pub fn register_provider(ctx: Context<RegisterProvider>, gpu_model: String, vram_gb: u8, performance_score: u32) -> Result<()> {
        register_provider_handler(ctx, gpu_model, vram_gb, performance_score)
    }

    pub fn create_task(ctx: Context<CreateTask>, task_id: [u8; 32], model_id: String, input_hash: String, bounty_amount: u64, timeout_at: i64) -> Result<()> {
        create_task_handler(ctx, task_id, model_id, input_hash, bounty_amount, timeout_at)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sizes() {
        // Make sure size calculations are somewhat correct
        assert_eq!(state::NetworkConfig::SIZE, 8 + 32 + 8 + 32);
        assert_eq!(state::Provider::MAX_GPU_MODEL_LENGTH, 32);
    }
}
