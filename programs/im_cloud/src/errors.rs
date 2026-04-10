use anchor_lang::prelude::*;

#[error_code]
pub enum ImCloudError {
    #[msg("String provided is too long.")]
    StringTooLong,
    #[msg("Bounty amount must be greater than or equal to the base fee.")]
    InsufficientBounty,
    #[msg("Task timeout must be in the future.")]
    InvalidTimeout,
}
