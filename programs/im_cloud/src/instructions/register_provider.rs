use anchor_lang::prelude::*;
use crate::{state::*, errors::ImCloudError};

#[derive(Accounts)]
pub struct RegisterProvider<'info> {
    #[account(
        init,
        payer = provider,
        space = Provider::SIZE,
        seeds = [b"provider", provider.key().as_ref()],
        bump
    )]
    pub provider_account: Account<'info, Provider>,

    #[account(mut)]
    pub provider: Signer<'info>,
    pub system_program: Program<'info, System>,
}

pub fn register_provider_handler(ctx: Context<RegisterProvider>, gpu_model: String, vram_gb: u8, performance_score: u32) -> Result<()> {
    register_provider_logic(&mut ctx.accounts.provider_account, ctx.accounts.provider.key(), gpu_model, vram_gb, performance_score)
}

pub fn register_provider_logic(
    provider_account: &mut Provider,
    provider_pubkey: Pubkey,
    gpu_model: String,
    vram_gb: u8,
    performance_score: u32,
) -> Result<()> {
    require!(gpu_model.len() <= Provider::MAX_GPU_MODEL_LENGTH, ImCloudError::StringTooLong);

    provider_account.provider_pubkey = provider_pubkey;
    provider_account.gpu_model = gpu_model;
    provider_account.vram_gb = vram_gb;
    provider_account.performance_score = performance_score;
    provider_account.is_active = true;
    provider_account.reputation = 0;
    provider_account.tasks_completed = 0;
    
    Ok(())
}
