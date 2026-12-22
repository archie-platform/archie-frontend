// Maps stable machine-readable error codes from the API to dashboard copy.
// The backend returns these in the RFC 9457 `type` field of problem details.
// Codes not listed here fall through to the server's own `detail` text.
export const codes: Record<string, string> = {
  // Session and authentication
  "https://archie.platform/errors/session-expired": "Your session expired. Sign in again.",
  "https://archie.platform/errors/not-signed-in": "Sign in to continue.",

  // Common resource errors
  "https://archie.platform/errors/not-found": "Not found. It may have been deleted.",
  "https://archie.platform/errors/AlreadyExists": "That name is already taken.",
  "https://archie.platform/errors/conflict": "That change conflicts with the current state. Reload and try again.",

  // Validation
  "https://archie.platform/errors/validation-failed": "Check the highlighted fields and try again.",

  // Rate limiting
  "https://archie.platform/errors/rate-limited": "Too many requests. Wait a moment and try again.",
} as const;
