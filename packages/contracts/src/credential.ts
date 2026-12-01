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

const REQUEST_KEYS = [
  "credentialReference",
  "expectedIssuerId",
  "expectedSubjectAccountId",
] as const;
const REQUEST_KEY_SET = new Set<string>(REQUEST_KEYS);
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function isBoundedString(
  value: unknown,
  maximumLength: number,
): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= maximumLength &&
    value.trim() === value &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

function isBoundedIdentifier(value: unknown): value is string {
  return isBoundedString(value, 512);
}

function isOpaqueEvidenceReference(value: unknown): value is string {
  return (
    isBoundedString(value, 2048) &&
    !/^[a-z][a-z0-9+.-]*:/i.test(value) &&
    !/^[\\/]/.test(value) &&
    !value.includes("\\") &&
    !value.includes("?") &&
    !value.includes("#") &&
    !/^bearer\s/i.test(value) &&
    !value.split("/").some((segment) => segment === "." || segment === "..")
  );
}

function normalizeAccountId(value: unknown): AccountId | null {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) return null;
  return value.toLowerCase() as AccountId;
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

function copyExactPlainRecord(
  value: unknown,
  expectedKeys: readonly string[],
  expectedKeySet: ReadonlySet<string>,
): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  try {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return null;

    const keys = Reflect.ownKeys(value);
    if (
      keys.length !== expectedKeys.length ||
      keys.some((key) => typeof key !== "string" || !expectedKeySet.has(key))
    ) {
      return null;
    }

    const copy: Record<string, unknown> = Object.create(null) as Record<
      string,
      unknown
    >;
    for (const key of keys) {
      if (typeof key !== "string") return null;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (
        descriptor === undefined ||
        !descriptor.enumerable ||
        !Object.prototype.hasOwnProperty.call(descriptor, "value")
      ) {
        return null;
      }
      copy[key] = descriptor.value;
    }
    return copy;
  } catch {
    return null;
  }
}

/**
 * Validate an adapter request before any private-object access occurs.
 * Evidence references are opaque storage keys, never URLs, URI schemes,
 * bearer tokens or path-traversal expressions. Account IDs are canonicalized.
 */
export function validateCredentialVerificationRequest(
  input: unknown,
): CredentialVerificationRequest | null {
  const request = copyExactPlainRecord(input, REQUEST_KEYS, REQUEST_KEY_SET);
  if (request === null) return null;

  const credentialReference = request.credentialReference;
  const expectedIssuerId = request.expectedIssuerId;
  const expectedSubjectAccountId = normalizeAccountId(
    request.expectedSubjectAccountId,
  );

  if (
    !isOpaqueEvidenceReference(credentialReference) ||
    !isBoundedIdentifier(expectedIssuerId) ||
    expectedSubjectAccountId === null
  ) {
    return null;
  }

  return {
    credentialReference,
    expectedIssuerId,
    expectedSubjectAccountId,
  };
}

/**
 * Validate an adapter response before it enters application/domain code.
 * Unknown, malformed, accessor-backed and extended objects fail closed.
 * Values are copied from own data descriptors; source getters are not invoked.
 */
export function validateCredentialVerificationResult(
  input: unknown,
): CredentialVerificationResult | null {
  const result = copyExactPlainRecord(input, RESULT_KEYS, RESULT_KEY_SET);
  if (result === null) return null;

  const credentialId = result.credentialId;
  if (
    !isAdapterId(result.adapterId) ||
    !isBoundedIdentifier(result.issuerId) ||
    (credentialId !== null && !isBoundedIdentifier(credentialId)) ||
    !PROOF_STATUSES.includes(result.proofStatus as CredentialProofStatus) ||
    !SUBJECT_BINDING_STATUSES.includes(
      result.subjectBindingStatus as CredentialSubjectBindingStatus,
    ) ||
    !REVOCATION_STATUSES.includes(
      result.revocationStatus as CredentialRevocationStatus,
    ) ||
    !VALIDITY_STATUSES.includes(
      result.validityStatus as CredentialValidityStatus,
    ) ||
    !isCanonicalUtcTimestamp(result.checkedAt)
  ) {
    return null;
  }

  return {
    adapterId: result.adapterId,
    credentialId,
    issuerId: result.issuerId,
    proofStatus: result.proofStatus as CredentialProofStatus,
    subjectBindingStatus:
      result.subjectBindingStatus as CredentialSubjectBindingStatus,
    revocationStatus: result.revocationStatus as CredentialRevocationStatus,
    validityStatus: result.validityStatus as CredentialValidityStatus,
    checkedAt: result.checkedAt,
  };
}
