# ADR 0031: Provider-neutral credential issuer verification port

- Status: Proposed
- Date: 2026-12-01

## Context

The 90-day delivery plan includes credential issuer integrations. The Trust model distinguishes account ownership, identity verification, organization verification, professional qualifications, demonstrated capability and platform history. The existing evidence-intake boundary stores only a private opaque locator and does not issue credentials, verify issuers or authorize trust decisions.

Issuer/provider selection, credential-format support, accreditation policy, jurisdictional applicability, subject-linking, storage access, revocation freshness and reviewer authority have not been approved. A format or cryptographic proof alone does not establish that an issuer is authoritative or that a professional claim is legally sufficient.

## Decision

Define a provider-neutral adapter port and normalized result contract in `@volition/contracts`.

- The request contains only an opaque private evidence reference, expected issuer identifier and expected internal subject account. A runtime validator accepts only an exact plain-data record, rejects URI schemes, bearer tokens, absolute paths and dot-segment traversal in the evidence locator, bounds the locator to 2048 characters, validates the account UUID and copies data descriptors without invoking getters.
- The adapter returns independent proof, subject-binding, revocation and validity observations, plus adapter/issuer/credential identifiers and a canonical UTC check timestamp.
- The adapter result crosses the boundary as `unknown`; strict runtime validation rejects unknown fields, custom prototypes, accessors, symbols, invalid status values, malformed identifiers and non-canonical timestamps.
- No single `verified` boolean is exposed. `indeterminate` and `unknown` remain explicit states.
- Issuer accreditation/authority is a separate trusted server-side policy decision. Adapter output cannot self-authorize an issuer.
- The application must compare the observed issuer to the expected issuer and bind the credential subject to the authenticated account through a separately reviewed identity-linking policy.
- Provider adapters must be explicitly registered in application code. User input must not select arbitrary adapters or cause arbitrary network requests.

## Security and privacy boundaries

- Never place credential bytes, full claims, private evidence URLs, signed URLs, access tokens, provider secrets or unnecessary personal data in the normalized result.
- Treat evidence references as opaque server-side locators, not fetchable URLs.
- Production adapters require authenticated object retrieval, SSRF protections, strict size/time limits, key rotation, revocation freshness/outage semantics, audit attribution, retention/deletion policy and format-specific interoperability/security tests.
- A valid proof is not proof of accreditation, professional licensure, legal sufficiency or permission to display a public trust badge.
- No consequential eligibility, ranking or access decision may be based on this contract alone.

## Consequences and deferred work

This increment defines an interface and strict result validator only. It does not select or implement W3C Verifiable Credentials, Open Badges, European Digital Credentials or any other format/provider. It does not add an issuer registry, accreditation workflow, storage adapter, cryptographic verifier, network integration, API route, worker, database table, migration, audit write, review queue, appeal path or public badge. The NestJS `CredentialsModule` remains empty until the required product, legal, privacy and security decisions are recorded.

The proposed contract is not production verification and must not be represented to users as a completed credential integration.
