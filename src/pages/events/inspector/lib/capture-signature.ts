/**
 * How a capture was verified when it arrived: by its source's HMAC signature,
 * by the source's bearer token, or on a source approved to take deliveries
 * with no verification.
 */
export interface CaptureSignature {
  label: "Signed" | "Token" | "Unsigned" | "Unverified";
  kind: "ok" | "warn" | "idle";
}

export function captureSignature(capture: {
  verification?: string;
}): CaptureSignature {
  switch (capture.verification) {
    case "signed":
      return { label: "Signed", kind: "ok" };
    case "token":
      return { label: "Token", kind: "ok" };
    case "unsigned":
      return { label: "Unsigned", kind: "warn" };
  }
  return { label: "Unverified", kind: "idle" };
}
