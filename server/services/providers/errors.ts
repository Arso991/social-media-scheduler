// The network refused the account's token (expired, revoked): the scheduler
// marks the account "disconnected" so the user knows to reconnect it.
export class ProviderAuthError extends Error {}
