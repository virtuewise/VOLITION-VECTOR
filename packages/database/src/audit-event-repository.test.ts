import { describe, expect, it } from "vitest";
import {
  AuditEventInputError,
  insertAuditEvent,
  type AuditEventRecord,
  type AuditEventInput,
} from "./audit-event-repository.js";
import type {
  TenantQueryResult,
  TenantTransactionClient,
} from "./tenant-transaction.js";

const ORGANIZATION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ACTOR_ACCOUNT_ID = "11111111-1111-4111-8111-111111111111";
const OCCURRED_AT = new Date("2026-12-02T08:00:00.000Z");
const METADATA = {
  source: "identity-api",
  correlation: { traceId: "trace-123" },
  changedFields: ["role"],
} as const;

const returnedRecord: AuditEventRecord = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  organizationId: ORGANIZATION_ID,
  actorAccountId: ACTOR_ACCOUNT_ID,
  eventName: "membership.role.changed",
  resourceType: "organization_membership",
  resourceId: "membership-123",
  requestId: "request-123",
  metadata: METADATA,
  occurredAt: OCCURRED_AT,
};

const validInput: AuditEventInput = {
  organizationId: ORGANIZATION_ID,
  actorAccountId: ACTOR_ACCOUNT_ID,
  eventName: "membership.role.changed",
  resourceType: "organization_membership",
  resourceId: "membership-123",
  requestId: "request-123",
  metadata: METADATA,
};

class FakeClient implements TenantTransactionClient {
  readonly statements: Array<{
    readonly sql: string;
    readonly parameters: readonly unknown[];
  }> = [];

  constructor(
    private readonly rows: readonly unknown[] = [returnedRecordToRow()],
  ) {}

  async query(
    statement: string,
    parameters: readonly unknown[] = [],
  ): Promise<TenantQueryResult> {
    this.statements.push({ sql: statement, parameters });
    return { rows: this.rows };
  }
}

function returnedRecordToRow() {
  return {
    id: returnedRecord.id,
    organization_id: returnedRecord.organizationId,
    actor_account_id: returnedRecord.actorAccountId,
    event_name: returnedRecord.eventName,
    resource_type: returnedRecord.resourceType,
    resource_id: returnedRecord.resourceId,
    request_id: returnedRecord.requestId,
    metadata: returnedRecord.metadata,
    occurred_at: returnedRecord.occurredAt,
  };
}

function withMetadata(metadata: unknown): AuditEventInput {
  return {
    ...validInput,
    metadata: metadata as Readonly<Record<string, unknown>>,
  };
}

describe("insertAuditEvent", () => {
  it("inserts a bounded audit record on the caller's tenant transaction", async () => {
    const client = new FakeClient();

    await expect(insertAuditEvent(client, validInput)).resolves.toEqual(
      returnedRecord,
    );

    expect(client.statements).toHaveLength(1);
    expect(client.statements[0]?.sql).toContain("INSERT INTO audit_events");
    expect(client.statements[0]?.sql).toContain("RETURNING id");
    expect(client.statements[0]?.parameters).toEqual([
      ORGANIZATION_ID,
      ACTOR_ACCOUNT_ID,
      "membership.role.changed",
      "organization_membership",
      "membership-123",
      "request-123",
      JSON.stringify(METADATA),
    ]);
    expect(client.statements[0]?.sql).not.toMatch(
      /\b(BEGIN|COMMIT|ROLLBACK)\b/,
    );
  });

  it("uses database defaults for optional actor, resource, request and metadata", async () => {
    const row = {
      ...returnedRecordToRow(),
      actor_account_id: null,
      resource_id: null,
      request_id: null,
      metadata: {},
    };
    const client = new FakeClient([row]);

    await expect(
      insertAuditEvent(client, {
        organizationId: ORGANIZATION_ID,
        eventName: "system.health.checked",
        resourceType: "health_check",
      }),
    ).resolves.toMatchObject({
      actorAccountId: null,
      resourceId: null,
      requestId: null,
      metadata: {},
    });

    expect(client.statements[0]?.parameters).toEqual([
      ORGANIZATION_ID,
      null,
      "system.health.checked",
      "health_check",
      null,
      null,
      "{}",
    ]);
  });

  it("rejects invalid tenant, actor and event envelope fields before querying", async () => {
    const cases: AuditEventInput[] = [
      { ...validInput, organizationId: "not-a-uuid" },
      { ...validInput, actorAccountId: "not-a-uuid" },
      { ...validInput, eventName: "Membership.Created" },
      { ...validInput, resourceType: " " },
      { ...validInput, resourceId: " " },
      { ...validInput, requestId: "x".repeat(201) },
    ];

    for (const input of cases) {
      const client = new FakeClient();
      await expect(insertAuditEvent(client, input)).rejects.toBeInstanceOf(
        AuditEventInputError,
      );
      expect(client.statements).toHaveLength(0);
    }
  });

  it("rejects secret-bearing metadata fields", async () => {
    const client = new FakeClient();

    await expect(
      insertAuditEvent(
        client,
        withMetadata({
          source: "identity-api",
          accessToken: "must-not-be-recorded",
        }),
      ),
    ).rejects.toThrow(/secret-bearing/i);
    expect(client.statements).toHaveLength(0);
  });

  it("rejects metadata accessors without invoking getters", async () => {
    const metadata: Record<string, unknown> = {};
    let getterCalled = false;
    Object.defineProperty(metadata, "source", {
      enumerable: true,
      get() {
        getterCalled = true;
        return "identity-api";
      },
    });

    const client = new FakeClient();
    await expect(
      insertAuditEvent(client, withMetadata(metadata)),
    ).rejects.toThrow(/data properties/i);
    expect(getterCalled).toBe(false);
    expect(client.statements).toHaveLength(0);
  });

  it("rejects symbol and non-enumerable metadata fields", async () => {
    const withSymbol: Record<string, unknown> = { source: "identity-api" };
    Object.defineProperty(withSymbol, Symbol("metadata"), {
      enumerable: true,
      value: "private",
    });

    const withHiddenField: Record<string, unknown> = {
      source: "identity-api",
    };
    Object.defineProperty(withHiddenField, "hidden", { value: "private" });

    for (const metadata of [withSymbol, withHiddenField]) {
      const client = new FakeClient();
      await expect(
        insertAuditEvent(client, withMetadata(metadata)),
      ).rejects.toBeInstanceOf(AuditEventInputError);
      expect(client.statements).toHaveLength(0);
    }
  });

  it("rejects cycles, sparse arrays, decorated arrays and non-plain objects", async () => {
    const circular: Record<string, unknown> = {};
    circular["self"] = circular;

    const sparse = new Array(1);
    const decorated: unknown[] = ["safe"];
    Object.defineProperty(decorated, "extra", { value: "hidden" });

    class MetadataRecord {
      readonly source = "identity-api";
    }

    const cases = [
      circular,
      { values: sparse },
      { values: decorated },
      new MetadataRecord(),
      new Date("2026-12-02T08:00:00.000Z"),
    ];

    for (const metadata of cases) {
      const client = new FakeClient();
      await expect(
        insertAuditEvent(client, withMetadata(metadata)),
      ).rejects.toBeInstanceOf(AuditEventInputError);
      expect(client.statements).toHaveLength(0);
    }
  });

  it("bounds metadata depth, field count, string length and serialized size", async () => {
    const tooDeep = {
      a: {
        b: {
          c: {
            d: {
              e: {
                f: {
                  g: {
                    h: { i: "too deep" },
                  },
                },
              },
            },
          },
        },
      },
    };
    const tooManyFields = Object.fromEntries(
      Array.from({ length: 65 }, (_, index) => ["field" + index, index]),
    );
    const tooManyNodes = {
      groups: Array.from({ length: 100 }, () =>
        Array.from({ length: 100 }, () => "x"),
      ),
    };
    const tooLarge = Object.fromEntries(
      Array.from({ length: 5 }, (_, index) => [
        "field" + index,
        "é".repeat(1_800),
      ]),
    );
    const tooMuchText = Object.fromEntries(
      Array.from({ length: 10 }, (_, index) => [
        "field" + index,
        "x".repeat(2_048),
      ]),
    );

    const cases = [
      tooDeep,
      tooManyFields,
      tooManyNodes,
      tooLarge,
      tooMuchText,
      { note: "x".repeat(2_049) },
      { count: Number.NaN },
      { value: undefined },
    ];

    for (const metadata of cases) {
      const client = new FakeClient();
      await expect(
        insertAuditEvent(client, withMetadata(metadata)),
      ).rejects.toBeInstanceOf(AuditEventInputError);
      expect(client.statements).toHaveLength(0);
    }
  });

  it("accepts null-prototype metadata records", async () => {
    const metadata = Object.assign(
      Object.create(null) as Record<string, unknown>,
      { source: "identity-api" },
    );
    const client = new FakeClient([
      { ...returnedRecordToRow(), metadata },
    ]);

    await expect(
      insertAuditEvent(client, withMetadata(metadata)),
    ).resolves.toMatchObject({ metadata });
  });

  it("fails when the database returns no inserted row", async () => {
    const client = new FakeClient([]);
    await expect(insertAuditEvent(client, validInput)).rejects.toThrow(
      "did not return the inserted audit event",
    );
  });
});
