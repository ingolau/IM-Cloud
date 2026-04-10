use anchor_lang::prelude::*;
use crate::{state::*, errors::ImCloudError};

#[derive(Accounts)]
pub struct AssignTask<'info> {
    #[account(mut)]
    pub task_account: Account<'info, TaskEscrow>,

    #[account(mut)]
    pub provider_account: Account<'info, Provider>,

    #[account(mut)]
    pub provider: Signer<'info>,
}

pub fn assign_task_handler(ctx: Context<AssignTask>) -> Result<()> {
    let current_time = Clock::get()?.unix_timestamp;
    
    // We do constraint checks in logic too for unit testing
    assign_task_logic(
        &mut ctx.accounts.task_account,
        &ctx.accounts.provider_account,
        ctx.accounts.provider.key(),
        current_time,
    )
}

pub fn assign_task_logic(
    task: &mut TaskEscrow,
    provider_account: &Provider,
    provider_pubkey: Pubkey,
    current_time: i64,
) -> Result<()> {
    require!(task.status == TaskStatus::Pending, ImCloudError::InvalidTaskStatus);
    require!(task.timeout_at > current_time, ImCloudError::TaskTimeout);
    require!(provider_account.provider_pubkey == provider_pubkey, ImCloudError::UnauthorizedProvider);
    require!(provider_account.is_active, ImCloudError::ProviderInactive);

    task.assigned_provider = Some(provider_pubkey);
    task.status = TaskStatus::Assigned;
    Ok(())
}
