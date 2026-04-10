use anchor_lang::prelude::*;

#[account]
pub struct Provider {
    pub provider_pubkey: Pubkey,
    pub gpu_model: String, // Keep short, e.g., max 32 chars
    pub vram_gb: u8,
    pub performance_score: u32,
    pub is_active: bool,
    pub reputation: u32,
    pub tasks_completed: u64,
}

impl Provider {
    pub const MAX_GPU_MODEL_LENGTH: usize = 32;
    pub const SIZE: usize = 8 // discriminator
        + 32 // provider_pubkey
        + (4 + Self::MAX_GPU_MODEL_LENGTH) // gpu_model string (4 bytes length + 32 bytes chars)
        + 1 // vram_gb
        + 4 // performance_score
        + 1 // is_active
        + 4 // reputation
        + 8; // tasks_completed
}

#[account]
pub struct TaskEscrow {
    pub task_id: [u8; 32],
    pub consumer_pubkey: Pubkey,
    pub assigned_provider: Option<Pubkey>,
    pub model_id: String, // e.g., 32 chars
    pub input_hash: String, // e.g., 64 chars
    pub bounty_amount: u64,
    pub status: TaskStatus,
    pub created_at: i64,
    pub timeout_at: i64,
    pub result_hash: Option<String>, // e.g., 64 chars
}

impl TaskEscrow {
    pub const MAX_MODEL_ID_LENGTH: usize = 32;
    pub const MAX_HASH_LENGTH: usize = 64;

    pub const SIZE: usize = 8 // discriminator
        + 32 // task_id
        + 32 // consumer_pubkey
        + (1 + 32) // assigned_provider Option
        + (4 + Self::MAX_MODEL_ID_LENGTH) // model_id
        + (4 + Self::MAX_HASH_LENGTH) // input_hash
        + 8 // bounty_amount
        + 1 // status enum
        + 8 // created_at
        + 8 // timeout_at
        + (1 + 4 + Self::MAX_HASH_LENGTH); // result_hash Option
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, Debug)]
pub enum TaskStatus {
    Pending,
    Assigned,
    Completed,
    Failed,
    Disputed,
}

#[account]
pub struct NetworkConfig {
    pub admin_pubkey: Pubkey,
    pub base_fee: u64,
    pub fee_recipient: Pubkey,
    pub token_mint: Pubkey,
}

impl NetworkConfig {
    pub const SIZE: usize = 8 // discriminator
        + 32 // admin_pubkey
        + 8 // base_fee
        + 32 // fee_recipient
        + 32; // token_mint
}
