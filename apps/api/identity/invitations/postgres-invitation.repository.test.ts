import type {
  TenantConnection,
  TenantConnectionPool,
} from "@volition/database";
import { describe, expect, it } from "vitest";
import {
  InvitationAuthorizationError,
  InvitationRevocationAuthorizationError,
} from "@volition/database";
import { PostgresInvitationRepositoryAdapter } from "./postgres-invitation.repository.js";

const organizationId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const actorAccountId = "11111111-1111-4111-8111-111111111111";
const tokenHash = new Uint8Array(32).fill(9);

function createPool(responses: readonly unknown[][]) {
  let index = 0;
  const query = async () => ({ rows: responses[index++] ?? [] });
  const release = () => undefined;
  const connection: TenantConnection = { query, release };
  const pool: TenantConnectionPool = {
    connect: async () => connection,
  };
  return pool;
}

describe("PostgresInvitationRepositoryAdapter", () => {
  it("allows an active owner to invite a non-owner role", async () => {
    const pool = createPool([
      [],
      [],
      [],
      [{ role: "owner", status: "active" }],
      [{ active_owner_count: 1 }],
      [],
      [],
      [
        {
          id: "invitation-1",
          expires_at: new Date("2026-11-13T00:00:00Z"),
        },
      ],
      [
        {
          id: "audit-event-1",
          organization_id: organizationId,
          actor_account_id: actorAccountId,
          event_name: "organization.invitation.created",
          resource_type: "organization_invitation",
          resource_id: "invitation-1",
          request_id: null,
          metadata: { role: "admin" },
          occurred_at: new Date("2026-12-02T08:00:00.000Z"),
        },
      ],
      [],
    ]);
    const repository = new PostgresInvitationRepositoryAdapter(pool);

    await expect(
      repository.createPendingInvitation({
        organizationId,
        invitedEmail: "person@example.test",
        role: "admin",
        tokenHash,
        invitedByAccountId: actorAccountId,
        expiresAt: new Date("2026-11-13T00:00:00Z"),
      }),
    ).resolves.toMatchObject({ id: "invitation-1" });
  });

  it("allows an active owner to revoke a pending invitation after delivery failure", async () => {
    const pool = createPool([
      [],
      [],
      [],
      [{ role: "owner", status: "active" }],
      [{ id: "invitation-1" }],
      [
        {
          id: "audit-event-1",
          organization_id: organizationId,
          actor_account_id: actorAccountId,
          event_name: "organization.invitation.revoked",
          resource_type: "organization_invitation",
          resource_id: "invitation-1",
          request_id: null,
          metadata: { reason: "delivery_failed" },
          occurred_at: new Date("2026-12-02T08:00:00.000Z"),
        },
      ],
      [],
    ]);
    const repository = new PostgresInvitationRepositoryAdapter(pool);

    await expect(
      repository.revokePendingInvitation({
        organizationId,
        actorAccountId,
        invitationId: "invitation-1",
        revokedAt: new Date("2026-11-13T00:00:00Z"),
      }),
    ).resolves.toBeUndefined();
  });

  it("denies an active member from revoking a pending invitation", async () => {
    const pool = createPool([
      [],
      [],
      [],
      [{ role: "member", status: "active" }],
      [],
    ]);
    const repository = new PostgresInvitationRepositoryAdapter(pool);

    await expect(
      repository.revokePendingInvitation({
        organizationId,
        actorAccountId,
        invitationId: "invitation-1",
        revokedAt: new Date("2026-11-13T00:00:00Z"),
      }),
    ).rejects.toBeInstanceOf(InvitationRevocationAuthorizationError);
  });

  it("denies an active member from inviting an administrator", async () => {
    const pool = createPool([
      [],
      [],
      [],
      [{ role: "member", status: "active" }],
      [{ active_owner_count: 1 }],
    ]);
    const repository = new PostgresInvitationRepositoryAdapter(pool);

    await expect(
      repository.createPendingInvitation({
        organizationId,
        invitedEmail: "person@example.test",
        role: "admin",
        tokenHash,
        invitedByAccountId: actorAccountId,
        expiresAt: new Date("2026-11-13T00:00:00Z"),
      }),
    ).rejects.toBeInstanceOf(InvitationAuthorizationError);
  });
});
