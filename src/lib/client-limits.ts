/**
 * Fixed client-side limits. These are not server-configurable: the backend
 * exposes no operator-tunable settings for them. They are documented here as
 * the single source of truth for what the dashboard enforces.
 */

/**
 * Bounds a standard API request so a daemon that accepts the connection but
 * never answers cannot leave the UI in a loading state with no way back.
 * The retry affordances rely on fetch settling, so bound it.
 */
export const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Bounds long-running operations (package installation, extension updates,
 * MCP server configuration) that legitimately take longer than a standard
 * request. Two minutes matches the chat stream timeout below.
 */
export const LONG_OPERATION_TIMEOUT_MS = 120_000;

/**
 * A chat turn that never settles must not hold the composer closed forever.
 * Two minutes is long enough for a model to finish a reasonable reply.
 */
export const STREAM_TIMEOUT_MS = 120_000;
