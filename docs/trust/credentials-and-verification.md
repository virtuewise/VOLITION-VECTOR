# Trust, credentials and verification

## Distinct claims

1. Account ownership and authentication.
2. Identity verification.
3. Organization verification.
4. Professional qualification issued by an authoritative body.
5. Demonstrated capability supported by portfolio or work evidence.
6. Platform transaction and collaboration history.

Never collapse these into one generic verified badge.

## Credential lifecycle

Maintain issuer identity, credential subject, evidence/provenance, schema, issuance date, expiry, status/revocation, verification method and audit history. Verify issuer authority and accreditation where a regulated claim is made. Clearly label platform-issued badges as platform recognition, not professional licensure.

## Standards to evaluate

W3C Verifiable Credentials, Open Badges and European Digital Credentials for Learning. A format alone does not prove that an issuer is authoritative.

## Provider-neutral adapter boundary

The first implementation increment defines a provider-neutral TypeScript port in `@volition/contracts`:

- Requests carry an opaque private evidence reference, an expected issuer identifier and the internal subject account. The reference is not a URL, signed URL, bearer token or evidence payload.
- The request validator rejects URI schemes, absolute paths, path traversal, control characters, oversized references, unknown fields and malformed account UUIDs before an adapter is called.
- An adapter returns separate proof, subject-binding, revocation and validity observations. It does not return a generic `verified: true` flag.
- Adapter output is accepted as `unknown` and must pass strict runtime validation before domain use. Unknown, malformed, extended, accessor-backed or non-canonical results are rejected.
- `indeterminate`, `unknown`, expired, revoked and mismatched observations remain distinct; callers must never coerce them into success.
- Issuer accreditation/authority is a separate server-side policy decision. An adapter's self-reported issuer identifier is not proof that the issuer is authorized to make a regulated claim.
- The application must compare the returned issuer with the expected issuer and bind the credential subject to the authenticated account using a reviewed identity-linking policy.

This is an interface and result-shape contract only. No provider, credential format, issuer, accreditation registry, storage adapter, cryptographic verifier, network fetch, API route, worker, database table, migration or public badge is implemented or selected. The NestJS CredentialsModule remains intentionally unregistered until the provider, data handling, reviewer authority and legal/jurisdiction decisions are approved.

Before registering a production adapter, require a server-controlled adapter allowlist; authenticated private-object retrieval; SSRF protections (never fetch a user-supplied issuer URL); strict payload and response-size limits; timeouts; key rotation; revocation freshness and outage semantics; audit attribution; retention/deletion policy; and format-specific interoperability/security tests. A cryptographically valid proof does not establish issuer accreditation, professional licensure, legal sufficiency or permission to publish a trust claim.
