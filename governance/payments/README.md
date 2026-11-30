# Payments governance

Use licensed payment providers and hosted/tokenized payment collection. Define safeguarding/custody boundaries, KYC/AML allocation, PCI DSS scope, refunds, disputes, reconciliation, tax and jurisdiction coverage with specialist advice.

## Journal validation boundary

`@volition/payments-sdk` exposes a pure `assertBalancedJournalEntry(input: unknown)` guard for provider-neutral journal drafts. It is an input contract only; it does not post money or grant permission to post.

The guard:

- accepts only plain data objects with the exact journal-header and line fields; unknown fields (including caller-supplied tenant/account metadata) are rejected;
- validates idempotency keys and reference identifiers against the immutable-journal migration's length limits;
- validates reference types and account codes against the lowercase identifier formats enforced by that migration;
- accepts one uppercase three-letter currency-code format per entry. Format validation is not ISO 4217 registry validation; a caller must use a maintained currency registry before accepting real transactions;
- accepts 2–1000 lines, requires positive safe-integer minor-unit amounts, and checks debit/credit totals with integer arithmetic.

The 1000-line cap is an SDK boundary limit. The PostgreSQL migration remains authoritative for tenant isolation, append-only enforcement, uniqueness and deferred balanced-entry constraints.

## Production gates remain separate

Before any posting path is enabled, implement and test all of the following independently:

- server-side actor authentication and deny-by-default authorization for journal creation, reversal and refund operations;
- account/organization membership validation and tenant-scoped transactions under the non-owner runtime role and forced RLS;
- atomic persistence of the journal header, lines, idempotency key and required audit/outbox records;
- a reviewed chart of accounts, posting rules, currency registry, FX treatment and settlement/reconciliation model;
- provider adapter selection and sandbox verification for each launch jurisdiction;
- refund, dispute, failure, retry and duplicate-webhook handling;
- backup/restore and operational runbooks, plus legal, safeguarding, KYC/AML and PCI scope review.

The provider-neutral validator does not implement a provider adapter, persistence, idempotency storage, authorization, a chart of accounts, FX, refunds or reconciliation. Financial posting and reversal authority remains an explicit human governance decision tracked in [issue #39](https://github.com/virtuewise/VOLITION-VECTOR/issues/39). No provider is configured and no live payment flow is enabled by this increment.
