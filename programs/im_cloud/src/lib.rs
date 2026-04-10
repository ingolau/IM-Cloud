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
    use crate::state::*;
    use crate::errors::ImCloudError;

    #[test]
    fn test_sizes() {
        // Make sure size calculations are somewhat correct
        assert_eq!(NetworkConfig::SIZE, 8 + 32 + 8 + 32);
        assert_eq!(Provider::MAX_GPU_MODEL_LENGTH, 32);
        assert_eq!(TaskEscrow::MAX_MODEL_ID_LENGTH, 32);
        assert_eq!(TaskEscrow::MAX_HASH_LENGTH, 64);
    }

    #[test]
    fn test_initialize_network_logic() {
        let mut config = NetworkConfig {
            admin_pubkey: Pubkey::default(),
            base_fee: 0,
            fee_recipient: Pubkey::default(),
        };

        let admin_pubkey = Pubkey::new_unique();
        let fee_recipient = Pubkey::new_unique();
        let base_fee = 1000;

        let result = initialize_network_logic(&mut config, admin_pubkey, base_fee, fee_recipient);
        assert!(result.is_ok());
        assert_eq!(config.admin_pubkey, admin_pubkey);
        assert_eq!(config.base_fee, base_fee);
        assert_eq!(config.fee_recipient, fee_recipient);
    }

    #[test]
    fn test_register_provider_logic_success() {
        let mut provider_account = Provider {
            provider_pubkey: Pubkey::default(),
            gpu_model: String::new(),
            vram_gb: 0,
            performance_score: 0,
            is_active: false,
            reputation: 0,
            tasks_completed: 0,
        };

        let provider_pubkey = Pubkey::new_unique();
        let gpu_model = "RTX 3090".to_string();
        let vram_gb = 24;
        let performance_score = 15000;

        let result = register_provider_logic(&mut provider_account, provider_pubkey, gpu_model.clone(), vram_gb, performance_score);
        assert!(result.is_ok());

        assert_eq!(provider_account.provider_pubkey, provider_pubkey);
        assert_eq!(provider_account.gpu_model, gpu_model);
        assert_eq!(provider_account.vram_gb, vram_gb);
        assert_eq!(provider_account.performance_score, performance_score);
        assert_eq!(provider_account.is_active, true);
        assert_eq!(provider_account.reputation, 0);
        assert_eq!(provider_account.tasks_completed, 0);
    }

    #[test]
    fn test_register_provider_logic_gpu_model_too_long() {
        let mut provider_account = Provider {
            provider_pubkey: Pubkey::default(),
            gpu_model: String::new(),
            vram_gb: 0,
            performance_score: 0,
            is_active: false,
            reputation: 0,
            tasks_completed: 0,
        };

        let provider_pubkey = Pubkey::new_unique();
        // 33 characters
        let gpu_model = "A".repeat(33);
        let vram_gb = 24;
        let performance_score = 15000;

        let result = register_provider_logic(&mut provider_account, provider_pubkey, gpu_model, vram_gb, performance_score);
        assert!(result.is_err());
        assert_eq!(result.unwrap_err(), ImCloudError::StringTooLong.into());
    }

    #[test]
    fn test_create_task_logic_success() {
        let mut task = TaskEscrow {
            task_id: [0; 32],
            consumer_pubkey: Pubkey::default(),
            assigned_provider: None,
            model_id: String::new(),
            input_hash: String::new(),
            bounty_amount: 0,
            status: TaskStatus::Disputed, // Setting randomly to ensure it's overwritten
            created_at: 0,
            timeout_at: 0,
            result_hash: None,
        };

        let consumer_pubkey = Pubkey::new_unique();
        let task_id = [1; 32];
        let model_id = "llama2-7b".to_string();
        let input_hash = "abcdef1234567890".to_string();
        let bounty_amount = 5000;
        let base_fee = 1000;
        let current_time = 1000000;
        let timeout_at = current_time + 3600;

        let result = create_task_logic(
            &mut task,
            consumer_pubkey,
            task_id,
            model_id.clone(),
            input_hash.clone(),
            bounty_amount,
            base_fee,
            timeout_at,
            current_time,
        );

        assert!(result.is_ok());
        assert_eq!(task.task_id, task_id);
        assert_eq!(task.consumer_pubkey, consumer_pubkey);
        assert_eq!(task.assigned_provider, None);
        assert_eq!(task.model_id, model_id);
        assert_eq!(task.input_hash, input_hash);
        assert_eq!(task.bounty_amount, bounty_amount);
        assert_eq!(task.status, TaskStatus::Pending);
        assert_eq!(task.created_at, current_time);
        assert_eq!(task.timeout_at, timeout_at);
        assert_eq!(task.result_hash, None);
    }

    #[test]
    fn test_create_task_logic_model_id_too_long() {
        let mut task = create_default_task();
        let model_id = "A".repeat(TaskEscrow::MAX_MODEL_ID_LENGTH + 1);
        
        let result = create_task_logic(&mut task, Pubkey::new_unique(), [0; 32], model_id, "hash".to_string(), 5000, 1000, 2000, 1000);
        assert_eq!(result.unwrap_err(), ImCloudError::StringTooLong.into());
    }

    #[test]
    fn test_create_task_logic_input_hash_too_long() {
        let mut task = create_default_task();
        let input_hash = "A".repeat(TaskEscrow::MAX_HASH_LENGTH + 1);
        
        let result = create_task_logic(&mut task, Pubkey::new_unique(), [0; 32], "model".to_string(), input_hash, 5000, 1000, 2000, 1000);
        assert_eq!(result.unwrap_err(), ImCloudError::StringTooLong.into());
    }

    #[test]
    fn test_create_task_logic_insufficient_bounty() {
        let mut task = create_default_task();
        let bounty_amount = 500;
        let base_fee = 1000;
        
        let result = create_task_logic(&mut task, Pubkey::new_unique(), [0; 32], "model".to_string(), "hash".to_string(), bounty_amount, base_fee, 2000, 1000);
        assert_eq!(result.unwrap_err(), ImCloudError::InsufficientBounty.into());
    }

    #[test]
    fn test_create_task_logic_invalid_timeout() {
        let mut task = create_default_task();
        let current_time = 2000;
        let timeout_at = 1000;
        
        let result = create_task_logic(&mut task, Pubkey::new_unique(), [0; 32], "model".to_string(), "hash".to_string(), 5000, 1000, timeout_at, current_time);
        assert_eq!(result.unwrap_err(), ImCloudError::InvalidTimeout.into());
    }

    fn create_default_task() -> TaskEscrow {
        TaskEscrow {
            task_id: [0; 32],
            consumer_pubkey: Pubkey::default(),
            assigned_provider: None,
            model_id: String::new(),
            input_hash: String::new(),
            bounty_amount: 0,
            status: TaskStatus::Pending,
            created_at: 0,
            timeout_at: 0,
            result_hash: None,
        }
    }
}
