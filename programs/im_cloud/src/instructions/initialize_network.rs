use anchor_lang::prelude::*;
use crate::state::*;

#[derive(Accounts)]
pub struct InitializeNetwork<'info> {
    #[account(
        init,
        payer = admin,
        space = NetworkConfig::SIZE,
        seeds = [b"network_config"],
        bump
    )]
    pub config: Account<'info, NetworkConfig>,

    #[account(mut)]
    pub admin: Signer<'info>,
    pub system_program: Program<'info, System>,
}

pub fn initialize_network_handler(ctx: Context<InitializeNetwork>, base_fee: u64, fee_recipient: Pubkey) -> Result<()> {
    let config = &mut ctx.accounts.config;
    config.admin_pubkey = ctx.accounts.admin.key();
    config.base_fee = base_fee;
    config.fee_recipient = fee_recipient;
    Ok(())
}
