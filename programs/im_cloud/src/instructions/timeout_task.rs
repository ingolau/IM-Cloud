use anchor_lang::prelude::*;
use crate::{state::*, errors::ImCloudError};

#[derive(Accounts)]
pub struct TimeoutTask<'info> {
    #[account(mut)]
    pub task_account: Account<'info, TaskEscrow>,

    #[account(mut)]
    pub consumer: Signer<'info>,
}

pub fn timeout_task_handler(ctx: Context<TimeoutTask>) -> Result<()> {
    let current_time = Clock::get()?.unix_timestamp;

    timeout_task_logic(
        &mut ctx.accounts.task_account,
        ctx.accounts.consumer.key(),
        current_time,
    )
}

pub fn timeout_task_logic(
    task: &mut TaskEscrow,
    consumer_pubkey: Pubkey,
    current_time: i64,
) -> Result<()> {
    require!(task.consumer_pubkey == consumer_pubkey, ImCloudError::UnauthorizedConsumer);
    require!(
        task.status == TaskStatus::Pending || task.status == TaskStatus::Assigned,
        ImCloudError::InvalidTaskStatus
    );
    require!(current_time >= task.timeout_at, ImCloudError::TaskNotTimedOut);

    task.status = TaskStatus::Failed;

    Ok(())
}
