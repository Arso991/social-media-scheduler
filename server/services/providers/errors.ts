// The network refused the account's token (expired, revoked): the scheduler
// marks the account "disconnected" so the user knows to reconnect it.
export class ProviderAuthError extends Error {}

// A network can hang: no call waits longer than this, so a stuck request
// never holds up the scheduler (which publishes one post after another)
export const PROVIDER_TIMEOUT_MS = 15_000;
// Moving an image (download, then upload) can take longer
export const UPLOAD_TIMEOUT_MS = 60_000;
