use anchor_lang::prelude::*;
use crate::{state::*, errors::ImCloudError};
use anchor_spl::token::{Token, TokenAccount, Transfer, transfer, CloseAccount, close_account};

#[derive(Accounts)]
pub struct SubmitResult<'info> {
    #[account(
        mut,
        seeds = [b"task", task_account.task_id.as_ref()],
        bump
    )]
    pub task_account: Account<'info, TaskEscrow>,

    #[account(
        mut,
        seeds = [b"network_config"],
        bump
    )]
    pub network_config: Account<'info, NetworkConfig>,

    #[account(mut)]
    pub provider_account: Account<'info, Provider>,

    #[account(mut)]
    pub provider: Signer<'info>,

    #[account(
        mut,
        seeds = [b"escrow_token_account", task_account.task_id.as_ref()],
        bump
    )]
    pub escrow_token_account: Account<'info, TokenAccount>,

    #[account(
        mut,
        constraint = provider_token_account.owner == provider.key()
    )]
    pub provider_token_account: Account<'info, TokenAccount>,

    #[account(
        mut,
        constraint = fee_recipient_token_account.owner == network_config.fee_recipient
    )]
    pub fee_recipient_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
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
    )?;

    // Calculate payouts
    let bounty_amount = ctx.accounts.task_account.bounty_amount;
    let fee_amount = bounty_amount.checked_mul(5).unwrap().checked_div(100).unwrap(); // 5% fee
    let provider_amount = bounty_amount.checked_sub(fee_amount).unwrap();

    let task_id = ctx.accounts.task_account.task_id;
    let bump = ctx.bumps.task_account;
    let task_id_ref = task_id.as_ref();
    let seeds = &[
        b"task",
        task_id_ref,
        &[bump]
    ];
    let signer = &[&seeds[..]];

    // Transfer fee to platform
    if fee_amount > 0 {
        let cpi_accounts_fee = Transfer {
            from: ctx.accounts.escrow_token_account.to_account_info(),
            to: ctx.accounts.fee_recipient_token_account.to_account_info(),
            authority: ctx.accounts.task_account.to_account_info(),
        };
        let cpi_program_fee = ctx.accounts.token_program.to_account_info();
        let cpi_ctx_fee = CpiContext::new_with_signer(cpi_program_fee, cpi_accounts_fee, signer);
        transfer(cpi_ctx_fee, fee_amount)?;
    }

    // Transfer payout to provider
    if provider_amount > 0 {
        let cpi_accounts_provider = Transfer {
            from: ctx.accounts.escrow_token_account.to_account_info(),
            to: ctx.accounts.provider_token_account.to_account_info(),
            authority: ctx.accounts.task_account.to_account_info(),
        };
        let cpi_program_provider = ctx.accounts.token_program.to_account_info();
        let cpi_ctx_provider = CpiContext::new_with_signer(cpi_program_provider, cpi_accounts_provider, signer);
        transfer(cpi_ctx_provider, provider_amount)?;
    }

    // Close escrow token account to give rent back to provider (or whoever is assigned to receive it)
    let cpi_accounts_close = CloseAccount {
        account: ctx.accounts.escrow_token_account.to_account_info(),
        destination: ctx.accounts.provider.to_account_info(),
        authority: ctx.accounts.task_account.to_account_info(),
    };
    let cpi_program_close = ctx.accounts.token_program.to_account_info();
    let cpi_ctx_close = CpiContext::new_with_signer(cpi_program_close, cpi_accounts_close, signer);
    close_account(cpi_ctx_close)?;

    Ok(())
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
