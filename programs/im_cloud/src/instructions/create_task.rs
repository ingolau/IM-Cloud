use anchor_lang::prelude::*;
use crate::{state::*, errors::ImCloudError};
use anchor_spl::token::{Token, TokenAccount, Transfer, transfer};

#[derive(Accounts)]
#[instruction(task_id: [u8; 32])]
pub struct CreateTask<'info> {
    #[account(
        init,
        payer = consumer,
        space = TaskEscrow::SIZE,
        seeds = [b"task", task_id.as_ref()],
        bump
    )]
    pub task_account: Account<'info, TaskEscrow>,

    #[account(
        seeds = [b"network_config"],
        bump
    )]
    pub network_config: Account<'info, NetworkConfig>,

    #[account(
        constraint = token_mint.key() == network_config.token_mint
    )]
    pub token_mint: Account<'info, anchor_spl::token::Mint>,

    #[account(mut)]
    pub consumer: Signer<'info>,

    #[account(
        mut,
        constraint = consumer_token_account.owner == consumer.key(),
        constraint = consumer_token_account.mint == token_mint.key()
    )]
    pub consumer_token_account: Account<'info, TokenAccount>,

    #[account(
        init,
        payer = consumer,
        seeds = [b"escrow_token_account", task_id.as_ref()],
        bump,
        token::mint = token_mint,
        token::authority = task_account
    )]
    pub escrow_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

pub fn create_task_handler(
    ctx: Context<CreateTask>,
    task_id: [u8; 32],
    model_id: String,
    input_hash: String,
    bounty_amount: u64,
    timeout_at: i64,
) -> Result<()> {
    let current_time = Clock::get()?.unix_timestamp;
    
    create_task_logic(
        &mut ctx.accounts.task_account,
        ctx.accounts.consumer.key(),
        task_id,
        model_id,
        input_hash,
        bounty_amount,
        ctx.accounts.network_config.base_fee,
        timeout_at,
        current_time,
    )?;

    // Transfer bounty tokens to escrow
    let cpi_accounts = Transfer {
        from: ctx.accounts.consumer_token_account.to_account_info(),
        to: ctx.accounts.escrow_token_account.to_account_info(),
        authority: ctx.accounts.consumer.to_account_info(),
    };
    let cpi_program = ctx.accounts.token_program.to_account_info();
    let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
    transfer(cpi_ctx, bounty_amount)?;

    Ok(())
}

pub fn create_task_logic(
    task: &mut TaskEscrow,
    consumer_pubkey: Pubkey,
    task_id: [u8; 32],
    model_id: String,
    input_hash: String,
    bounty_amount: u64,
    base_fee: u64,
    timeout_at: i64,
    current_time: i64,
) -> Result<()> {
    require!(model_id.len() <= TaskEscrow::MAX_MODEL_ID_LENGTH, ImCloudError::StringTooLong);
    require!(input_hash.len() <= TaskEscrow::MAX_HASH_LENGTH, ImCloudError::StringTooLong);
    require!(bounty_amount >= base_fee, ImCloudError::InsufficientBounty);
    require!(timeout_at > current_time, ImCloudError::InvalidTimeout);

    task.task_id = task_id;
    task.consumer_pubkey = consumer_pubkey;
    task.assigned_provider = None;
    task.model_id = model_id;
    task.input_hash = input_hash;
    task.bounty_amount = bounty_amount;
    task.status = TaskStatus::Pending;
    task.created_at = current_time;
    task.timeout_at = timeout_at;
    task.result_hash = None;

    Ok(())
}
