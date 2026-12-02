# ADR 0032: Append-only audit event write boundary

- Status: Proposed for review
- Date: 2026-12-02
- Decision owners: VOLITION VECTOR platform, domain and security engineering

## Context

The identity/tenancy migration already creates audit_events with forced tenant RLS, a row-level UPDATE/DELETE guard and a statement-level TRUNCATE guard. Domain repositories and the transactional outbox can share a caller-owned TenantTransactionClient, but the database package has no common application writer for audit events.

Without a shared writer, each domain may assemble audit SQL and metadata independently. That makes event naming, actor attribution, secret exclusion, metadata size and transaction coupling inconsistent.

## Decision

Add insertAuditEvent to @volition/database as a small append-only write helper.

The helper:

- Accepts the caller's existing TenantTransactionClient; it never opens, commits or rolls back a transaction.
- Requires a valid organization UUID and a bounded lower-case event name and resource type.
- Accepts an optional actor account UUID, resource identifier and request identifier. The actor must be derived from verified identity context by the caller; this helper does not authenticate or authorize the actor.
- Inserts only through a parameterized statement and relies on the existing forced tenant RLS policy to reject a mismatched organization context.
- Uses the database-generated event timestamp.
- Copies metadata into plain JSON data before serialization. It rejects accessors, symbols, hidden fields, non-standard prototypes, sparse/decorated arrays, cycles, non-finite numbers, unsupported values, secret-bearing field names, oversized strings, excessive depth/node/text/field counts and serialized payloads over 16 KiB.
- Returns the inserted row and fails if PostgreSQL returns no row.

The helper does not add a new migration, role grant, HTTP endpoint, read API, worker, export or retention process. The existing migration and runtime role remain the authority for RLS and append-only behavior.

## Transaction and authorization boundary

A domain service must authorize the action before opening its tenant transaction, then use the same transaction client for the domain mutation, audit event and (where applicable) outbox event. PostgreSQL commits or rolls back the complete unit.

The helper does not prove that actorAccountId is a member of organizationId, and it does not decide which roles may perform a domain action. Those checks belong to the domain authorization boundary. The database foreign key only confirms that a non-null actor account exists; tenant RLS scopes the event row by organization.

## Metadata boundary

Metadata is for small structured operational facts, not free text, credentials, access/refresh tokens, session identifiers, signatures, raw provider payloads, evidence bytes or unnecessary personal data. Key-name checks are a defensive guard, not a general secret detector; callers remain responsible for data minimization and classification.

The input contract is JSON-like, not a Proxy sandbox. Callers should pass values produced by a trusted JSON parser. Reflective operations on a Proxy can execute traps, and JavaScript provides no standard side-effect-free Proxy detector.

## Consequences and deferred work

- Existing database RLS and append-only triggers remain unchanged.
- The repository function can be composed with domain writes without managing transaction state itself.
- PostgresMembershipRepository and PostgresInvitationRepository are initial consumers: membership changes, invitation creation, replacement revocation, delivery-failure revocation and invitation acceptance append audit records in the same tenant transaction as their domain mutations. Invitation events record only the role, invitation identifier or a fixed reason code; they do not record the invited email or token hash.
- Delivery-failure revocation now receives the verified actor account ID from the application service, reloads the actor membership under the shared organization mutation lock, and applies the deny-by-default `members:manage` permission before changing the pending invitation. If the actor is no longer authorized, the operation rolls back and the application reports the combined delivery/revocation failure. This does not add a general invitation-management HTTP endpoint.
- The helper does not automatically instrument other domains; each additional caller must explicitly integrate it and test atomic rollback.
- Audit read APIs, actor-membership policy, event taxonomy ownership, retention, export, tamper-evident external anchoring and operational alerting remain separate reviewed work.
- The runtime role's existing INSERT privilege is assumed; no privilege expansion is included.

## Validation

- Unit tests cover parameterization, tenant and actor identifier validation, event naming, optional fields, metadata bounds, secret-bearing keys, accessor/symbol/hidden fields, cycles, sparse/decorated arrays, null-prototype records, empty database responses and the no-transaction-management invariant. Membership and invitation repository tests verify deny-by-default authorization, actor attribution, atomic audit writes, invitation email/token data minimization, and rollback when an audit insert returns no row.
- The existing PostgreSQL RLS integration suite covers tenant-scoped audit insertion/read visibility and rejects cross-tenant access plus UPDATE, DELETE and TRUNCATE. It also checks audit and outbox rollback with a journal transaction.
