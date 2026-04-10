use anchor_lang::prelude::*;
use crate::{state::*, errors::ImCloudError};
use anchor_spl::token::{Token, TokenAccount, Transfer, transfer, CloseAccount, close_account};

#[derive(Accounts)]
pub struct TimeoutTask<'info> {
    #[account(
        mut,
        seeds = [b"task", task_account.task_id.as_ref()],
        bump
    )]
    pub task_account: Account<'info, TaskEscrow>,

    #[account(mut)]
    pub consumer: Signer<'info>,

    #[account(
        mut,
        seeds = [b"escrow_token_account", task_account.task_id.as_ref()],
        bump
    )]
    pub escrow_token_account: Account<'info, TokenAccount>,

    #[account(
        mut,
        constraint = consumer_token_account.owner == consumer.key()
    )]
    pub consumer_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn timeout_task_handler(ctx: Context<TimeoutTask>) -> Result<()> {
    let current_time = Clock::get()?.unix_timestamp;

    timeout_task_logic(
        &mut ctx.accounts.task_account,
        ctx.accounts.consumer.key(),
        current_time,
    )?;

    // Refund tokens to consumer
    let bounty_amount = ctx.accounts.task_account.bounty_amount;

    let task_id = ctx.accounts.task_account.task_id;
    let bump = ctx.bumps.task_account;
    let task_id_ref = task_id.as_ref();
    let seeds = &[
        b"task",
        task_id_ref,
        &[bump]
    ];
    let signer = &[&seeds[..]];

    if bounty_amount > 0 {
        let cpi_accounts_refund = Transfer {
            from: ctx.accounts.escrow_token_account.to_account_info(),
            to: ctx.accounts.consumer_token_account.to_account_info(),
            authority: ctx.accounts.task_account.to_account_info(),
        };
        let cpi_program_refund = ctx.accounts.token_program.to_account_info();
        let cpi_ctx_refund = CpiContext::new_with_signer(cpi_program_refund, cpi_accounts_refund, signer);
        transfer(cpi_ctx_refund, bounty_amount)?;
    }

    // Close escrow token account to give rent back to consumer
    let cpi_accounts_close = CloseAccount {
        account: ctx.accounts.escrow_token_account.to_account_info(),
        destination: ctx.accounts.consumer.to_account_info(),
        authority: ctx.accounts.task_account.to_account_info(),
    };
    let cpi_program_close = ctx.accounts.token_program.to_account_info();
    let cpi_ctx_close = CpiContext::new_with_signer(cpi_program_close, cpi_accounts_close, signer);
    close_account(cpi_ctx_close)?;

    Ok(())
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
