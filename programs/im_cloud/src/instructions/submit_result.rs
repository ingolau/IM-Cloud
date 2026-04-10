use anchor_lang::prelude::*;
use crate::{state::*, errors::ImCloudError};

#[derive(Accounts)]
pub struct SubmitResult<'info> {
    #[account(mut)]
    pub task_account: Account<'info, TaskEscrow>,

    #[account(mut)]
    pub provider_account: Account<'info, Provider>,

    #[account(mut)]
    pub provider: Signer<'info>,
}

pub fn submit_result_handler(
    ctx: Context<SubmitResult>,
    result_hash: String,
) -> Result<()> {
    let current_time = Clock::get()?.unix_timestamp;

    submit_result_logic(
        &mut ctx.accounts.task_account,
        &mut ctx.accounts.provider_account,
        ctx.accounts.provider.key(),
        result_hash,
        current_time,
    )
}

pub fn submit_result_logic(
    task: &mut TaskEscrow,
    provider_account: &mut Provider,
    provider_pubkey: Pubkey,
    result_hash: String,
    current_time: i64,
) -> Result<()> {
    require!(task.status == TaskStatus::Assigned, ImCloudError::InvalidTaskStatus);
    require!(task.timeout_at > current_time, ImCloudError::TaskTimeout);
    require!(task.assigned_provider == Some(provider_pubkey), ImCloudError::NotAssignedProvider);
    require!(provider_account.provider_pubkey == provider_pubkey, ImCloudError::UnauthorizedProvider);
    require!(result_hash.len() <= TaskEscrow::MAX_HASH_LENGTH, ImCloudError::StringTooLong);

    task.result_hash = Some(result_hash);
    task.status = TaskStatus::Completed;
    
    // Update provider reputation and tasks completed
    provider_account.tasks_completed = provider_account.tasks_completed.checked_add(1).unwrap_or(provider_account.tasks_completed);
    provider_account.reputation = provider_account.reputation.checked_add(1).unwrap_or(provider_account.reputation);

    Ok(())
}
