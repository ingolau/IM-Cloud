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
    initialize_network_logic(&mut ctx.accounts.config, ctx.accounts.admin.key(), base_fee, fee_recipient)
}

pub fn initialize_network_logic(
    config: &mut NetworkConfig,
    admin_pubkey: Pubkey,
    base_fee: u64,
    fee_recipient: Pubkey,
) -> Result<()> {
    config.admin_pubkey = admin_pubkey;
    config.base_fee = base_fee;
    config.fee_recipient = fee_recipient;
    Ok(())
}
