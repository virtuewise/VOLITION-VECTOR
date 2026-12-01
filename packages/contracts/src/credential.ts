import type { AccountId } from "./identity.js";

export interface CredentialVerificationRequest {
  /** Opaque private evidence locator. This is not a URL or bearer token. */
  readonly credentialReference: string;
  /** Issuer identifier expected by the caller's trusted issuer policy. */
  readonly expectedIssuerId: string;
  /** Internal account that the credential subject must bind to. */
  readonly expectedSubjectAccountId: AccountId;
}

export type CredentialProofStatus = "valid" | "invalid" | "indeterminate";
export type CredentialSubjectBindingStatus =
  | "matched"
  | "mismatched"
  | "unknown";
export type CredentialRevocationStatus =
  | "not-revoked"
  | "revoked"
  | "unknown";
export type CredentialValidityStatus = "current" | "expired" | "unknown";

/**
 * A format-specific adapter observation, not an authorization or trust decision.
 *
 * In particular, proof validity does not establish issuer accreditation,
 * professional licensure, legal sufficiency, or permission to publish a badge.
 */
export interface CredentialVerificationResult {
  readonly adapterId: string;
  readonly credentialId: string | null;
  readonly issuerId: string;
  readonly proofStatus: CredentialProofStatus;
  readonly subjectBindingStatus: CredentialSubjectBindingStatus;
  readonly revocationStatus: CredentialRevocationStatus;
  readonly validityStatus: CredentialValidityStatus;
  readonly checkedAt: string;
}

/**
 * Provider-neutral port. Implementations must be explicitly registered by the
 * application; user input must never select an arbitrary module or network URL.
 *
 * The unknown result forces callers to validate adapter output at runtime.
 */
export interface CredentialIssuerAdapter {
  readonly adapterId: string;
  verify(request: CredentialVerificationRequest): Promise<unknown>;
}

const RESULT_KEYS = [
  "adapterId",
  "credentialId",
  "issuerId",
  "proofStatus",
  "subjectBindingStatus",
  "revocationStatus",
  "validityStatus",
  "checkedAt",
] as const;
const RESULT_KEY_SET = new Set<string>(RESULT_KEYS);

const PROOF_STATUSES: readonly CredentialProofStatus[] = [
  "valid",
  "invalid",
  "indeterminate",
];
const SUBJECT_BINDING_STATUSES: readonly CredentialSubjectBindingStatus[] = [
  "matched",
  "mismatched",
  "unknown",
];
const REVOCATION_STATUSES: readonly CredentialRevocationStatus[] = [
  "not-revoked",
  "revoked",
  "unknown",
];
const VALIDITY_STATUSES: readonly CredentialValidityStatus[] = [
  "current",
  "expired",
  "unknown",
];

function isBoundedIdentifier(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 512 &&
    value.trim() === value &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

function isAdapterId(value: unknown): value is string {
  return (
    typeof value === "string" && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(value)
  );
}

function isCanonicalUtcTimestamp(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
  ) {
    return false;
  }

  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value;
}

function isExactPlainRecord(
  value: unknown,
): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  try {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return false;

    const keys = Reflect.ownKeys(value);
    if (
      keys.length !== RESULT_KEYS.length ||
      keys.some((key) => typeof key !== "string" || !RESULT_KEY_SET.has(key))
    ) {
      return false;
    }

    return keys.every((key) => {
      if (typeof key !== "string") return false;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      return (
        descriptor !== undefined &&
        descriptor.enumerable &&
        Object.prototype.hasOwnProperty.call(descriptor, "value")
      );
    });
  } catch {
    return false;
  }
}

/**
 * Validate an adapter response before it enters application/domain code.
 * Unknown, malformed, accessor-backed and extended objects fail closed.
 */
export function validateCredentialVerificationResult(
  input: unknown,
): CredentialVerificationResult | null {
  if (!isExactPlainRecord(input)) return null;

  const credentialId = input.credentialId;
  if (
    !isAdapterId(input.adapterId) ||
    !isBoundedIdentifier(input.issuerId) ||
    (credentialId !== null && !isBoundedIdentifier(credentialId)) ||
    !PROOF_STATUSES.includes(input.proofStatus as CredentialProofStatus) ||
    !SUBJECT_BINDING_STATUSES.includes(
      input.subjectBindingStatus as CredentialSubjectBindingStatus,
    ) ||
    !REVOCATION_STATUSES.includes(
      input.revocationStatus as CredentialRevocationStatus,
    ) ||
    !VALIDITY_STATUSES.includes(
      input.validityStatus as CredentialValidityStatus,
    ) ||
    !isCanonicalUtcTimestamp(input.checkedAt)
  ) {
    return null;
  }

  return {
    adapterId: input.adapterId,
    credentialId,
    issuerId: input.issuerId,
    proofStatus: input.proofStatus as CredentialProofStatus,
    subjectBindingStatus:
      input.subjectBindingStatus as CredentialSubjectBindingStatus,
    revocationStatus: input.revocationStatus as CredentialRevocationStatus,
    validityStatus: input.validityStatus as CredentialValidityStatus,
    checkedAt: input.checkedAt,
  };
}
