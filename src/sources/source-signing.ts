export type SigningKind = "ok" | "info" | "warn" | "idle";

const LABELS: Record<string, string> = {
  signed: "signed",
  token: "bearer token",
  unsigned_pending_approval: "unsigned pending approval",
  unsigned: "unsigned",
};

const KINDS: Record<string, SigningKind> = {
  signed: "ok",
  token: "ok",
  unsigned_pending_approval: "info",
  unsigned: "warn",
};

export function signingLabel(signing?: string): string {
  if (!signing) return "unknown";
  return LABELS[signing] ?? signing;
}

export function signingKind(signing?: string): SigningKind {
  return KINDS[signing ?? ""] ?? "idle";
}
