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
    require!(gpu_model.len() <= Provider::MAX_GPU_MODEL_LENGTH, ImCloudError::StringTooLong);

    let provider_account = &mut ctx.accounts.provider_account;
    provider_account.provider_pubkey = ctx.accounts.provider.key();
    provider_account.gpu_model = gpu_model;
    provider_account.vram_gb = vram_gb;
    provider_account.performance_score = performance_score;
    provider_account.is_active = true;
    provider_account.reputation = 0;
    provider_account.tasks_completed = 0;
    
    Ok(())
}
