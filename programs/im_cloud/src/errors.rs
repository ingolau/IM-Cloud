use anchor_lang::prelude::*;

#[error_code]
pub enum ImCloudError {
    #[msg("String provided is too long.")]
    StringTooLong,
    #[msg("Bounty amount must be greater than or equal to the base fee.")]
    InsufficientBounty,
    #[msg("Task timeout must be in the future.")]
    InvalidTimeout,
    #[msg("Task is not in a valid state for this operation.")]
    InvalidTaskStatus,
    #[msg("Task timeout has been reached.")]
    TaskTimeout,
    #[msg("Provider is unauthorized or mismatched.")]
    UnauthorizedProvider,
    #[msg("Consumer is unauthorized or mismatched.")]
    UnauthorizedConsumer,
    #[msg("Provider is currently inactive.")]
    ProviderInactive,
    #[msg("Only the assigned provider can submit the result.")]
    NotAssignedProvider,
    #[msg("Task has not timed out yet.")]
    TaskNotTimedOut,
}
