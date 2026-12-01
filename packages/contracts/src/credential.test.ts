import { describe, expect, it } from "vitest";
import {
  validateCredentialVerificationResult,
  type CredentialVerificationResult,
} from "./credential.js";

const validResult = {
  adapterId: "w3c-vc",
  credentialId: "credential-123",
  issuerId: "did:web:issuer.example",
  proofStatus: "valid",
  subjectBindingStatus: "matched",
  revocationStatus: "not-revoked",
  validityStatus: "current",
  checkedAt: "2026-12-01T08:30:00.000Z",
} satisfies CredentialVerificationResult;

describe("validateCredentialVerificationResult", () => {
  it("accepts a complete normalized adapter observation", () => {
    expect(validateCredentialVerificationResult(validResult)).toEqual(
      validResult,
    );
  });

  it("accepts an absent upstream credential identifier", () => {
    expect(
      validateCredentialVerificationResult({
        ...validResult,
        credentialId: null,
      }),
    ).toEqual({ ...validResult, credentialId: null });
  });

  it("preserves indeterminate signals instead of upgrading them", () => {
    const result = validateCredentialVerificationResult({
      ...validResult,
      proofStatus: "indeterminate",
      subjectBindingStatus: "unknown",
      revocationStatus: "unknown",
      validityStatus: "unknown",
    });

    expect(result).not.toBeNull();
    expect(result?.proofStatus).toBe("indeterminate");
    expect(result?.subjectBindingStatus).toBe("unknown");
    expect(result?.revocationStatus).toBe("unknown");
    expect(result?.validityStatus).toBe("unknown");
  });

  it.each([null, undefined, true, 1, "credential", [], new Date()])(
    "rejects non-record input: %s",
    (input) => {
      expect(validateCredentialVerificationResult(input)).toBeNull();
    },
  );

  it("rejects missing and unknown fields", () => {
    const missingIssuer: Record<string, unknown> = { ...validResult };
    delete missingIssuer.issuerId;
    expect(validateCredentialVerificationResult(missingIssuer)).toBeNull();
    expect(
      validateCredentialVerificationResult({
        ...validResult,
        issuerDisplayName: "Trusted issuer",
      }),
    ).toBeNull();
  });

  it("rejects custom prototypes", () => {
    const custom = Object.assign(
      Object.create({ inherited: true }) as object,
      validResult,
    );
    expect(validateCredentialVerificationResult(custom)).toBeNull();
  });

  it("rejects accessor-backed fields without invoking the getter", () => {
    let getterCalled = false;
    const accessorResult = { ...validResult };
    Object.defineProperty(accessorResult, "issuerId", {
      enumerable: true,
      get() {
        getterCalled = true;
        return validResult.issuerId;
      },
    });

    expect(validateCredentialVerificationResult(accessorResult)).toBeNull();
    expect(getterCalled).toBe(false);
  });

  it("rejects symbol and non-enumerable properties", () => {
    const withSymbol = { ...validResult, [Symbol("metadata")]: "private" };
    const withHidden = { ...validResult };
    Object.defineProperty(withHidden, "hidden", { value: "metadata" });

    expect(validateCredentialVerificationResult(withSymbol)).toBeNull();
    expect(validateCredentialVerificationResult(withHidden)).toBeNull();
  });

  it("accepts a null-prototype data record", () => {
    const nullPrototype = Object.assign(
      Object.create(null) as Record<string, unknown>,
      validResult,
    );
    expect(validateCredentialVerificationResult(nullPrototype)).toEqual(
      validResult,
    );
  });

  it("rejects unsupported adapter identifiers and non-string coercible values", () => {
    expect(
      validateCredentialVerificationResult({
        ...validResult,
        adapterId: "W3C VC",
      }),
    ).toBeNull();
    expect(
      validateCredentialVerificationResult({
        ...validResult,
        adapterId: { toString: () => "w3c-vc" },
      }),
    ).toBeNull();
  });

  it("rejects blank, oversized and control-character identifiers", () => {
    expect(
      validateCredentialVerificationResult({
        ...validResult,
        issuerId: " ",
      }),
    ).toBeNull();
    expect(
      validateCredentialVerificationResult({
        ...validResult,
        issuerId: "issuer\nforged",
      }),
    ).toBeNull();
    expect(
      validateCredentialVerificationResult({
        ...validResult,
        credentialId: "x".repeat(513),
      }),
    ).toBeNull();
  });

  it("rejects unknown status values", () => {
    expect(
      validateCredentialVerificationResult({
        ...validResult,
        proofStatus: "verified",
      }),
    ).toBeNull();
    expect(
      validateCredentialVerificationResult({
        ...validResult,
        revocationStatus: "clear",
      }),
    ).toBeNull();
  });

  it.each([
    "2026-02-30T08:30:00.000Z",
    "2026-12-01T08:30:00Z",
    "2026-12-01T09:30:00.000+01:00",
    "not-a-date",
  ])("rejects non-canonical or impossible UTC timestamps: %s", (checkedAt) => {
    expect(
      validateCredentialVerificationResult({ ...validResult, checkedAt }),
    ).toBeNull();
  });
});
