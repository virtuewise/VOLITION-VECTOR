import { Buffer } from "node:buffer";
import { normalizeTenantId } from "./tenant-context.js";
import type { TenantTransactionClient } from "./tenant-transaction.js";

export interface AuditEventInput {
  readonly organizationId: string;
  readonly actorAccountId?: string | null;
  readonly eventName: string;
  readonly resourceType: string;
  readonly resourceId?: string | null;
  readonly requestId?: string | null;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface AuditEventRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly actorAccountId: string | null;
  readonly eventName: string;
  readonly resourceType: string;
  readonly resourceId: string | null;
  readonly requestId: string | null;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly occurredAt: Date;
}

interface AuditEventRow {
  readonly id: string;
  readonly organization_id: string;
  readonly actor_account_id: string | null;
  readonly event_name: string;
  readonly resource_type: string;
  readonly resource_id: string | null;
  readonly request_id: string | null;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly occurred_at: Date;
}

type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { readonly [key: string]: JsonValue };

interface MetadataBudget {
  nodes: number;
  stringCharacters: number;
}

export class AuditEventInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuditEventInputError";
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EVENT_NAME_PATTERN = /^[a-z][a-z0-9_.-]{0,159}$/;
const RESOURCE_TYPE_PATTERN = /^[a-z][a-z0-9_.-]{0,119}$/;
const METADATA_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const SENSITIVE_METADATA_KEY_PATTERN = new RegExp(
  [
    "password",
    "secret",
    "token",
    "authorization",
    "cookie",
    "private.?key",
    "access.?key",
    "refresh.?key",
    "session.?id",
    "signature",
    "api.?key",
    "bearer",
    "raw.?payload",
    "evidence.?bytes",
  ].join("|"),
  "i",
);
const MAX_METADATA_DEPTH = 8;
const MAX_METADATA_NODES = 2_000;
const MAX_METADATA_TEXT_UNITS = 16 * 1_024;
const MAX_METADATA_OBJECT_KEYS = 64;
const MAX_METADATA_ARRAY_ITEMS = 100;
const MAX_METADATA_STRING_LENGTH = 2_048;
const MAX_METADATA_BYTES = 16 * 1_024;

function requiredText(
  value: unknown,
  field: string,
  maximumLength: number,
  pattern?: RegExp,
): string {
  if (typeof value !== "string") {
    throw new AuditEventInputError(field + " must be text.");
  }

  const normalized = value.trim();
  if (
    normalized.length < 1 ||
    normalized.length > maximumLength ||
    (pattern !== undefined && !pattern.test(normalized))
  ) {
    throw new AuditEventInputError(field + " is invalid.");
  }

  return normalized;
}

function optionalText(
  value: string | null | undefined,
  field: string,
  maximumLength: number,
): string | null {
  if (value === undefined || value === null) return null;
  return requiredText(value, field, maximumLength);
}

function normalizeActorAccountId(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const normalized = requiredText(value, "Audit actor account ID", 36);
  if (!UUID_PATTERN.test(normalized)) {
    throw new AuditEventInputError("Audit actor account ID is invalid.");
  }
  return normalized.toLowerCase();
}

function cloneJsonValue(
  value: unknown,
  depth: number,
  ancestors: WeakSet<object>,
  budget: MetadataBudget,
): JsonValue {
  budget.nodes += 1;
  if (budget.nodes > MAX_METADATA_NODES) {
    throw new AuditEventInputError("Audit metadata exceeds the maximum node count.");
  }
  if (depth > MAX_METADATA_DEPTH) {
    throw new AuditEventInputError("Audit metadata exceeds the maximum depth.");
  }

  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "string") {
    budget.stringCharacters += value.length;
    if (budget.stringCharacters > MAX_METADATA_TEXT_UNITS) {
      throw new AuditEventInputError("Audit metadata exceeds the maximum text size.");
    }
    if (value.length > MAX_METADATA_STRING_LENGTH) {
      throw new AuditEventInputError(
        "Audit metadata contains an oversized string.",
      );
    }
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new AuditEventInputError(
        "Audit metadata numbers must be finite.",
      );
    }
    return value;
  }

  if (typeof value !== "object") {
    throw new AuditEventInputError(
      "Audit metadata must contain JSON-compatible values only.",
    );
  }

  if (ancestors.has(value)) {
    throw new AuditEventInputError("Audit metadata must not contain cycles.");
  }
  ancestors.add(value);

  try {
    if (Array.isArray(value)) {
      if (Object.getPrototypeOf(value) !== Array.prototype) {
        throw new AuditEventInputError(
          "Audit metadata arrays must use the standard array prototype.",
        );
      }

      const lengthDescriptor = Object.getOwnPropertyDescriptor(value, "length");
      const length = lengthDescriptor?.value;
      if (
        typeof length !== "number" ||
        !Number.isSafeInteger(length) ||
        length > MAX_METADATA_ARRAY_ITEMS
      ) {
        throw new AuditEventInputError(
          "Audit metadata array length is invalid.",
        );
      }

      const keys = Reflect.ownKeys(value);
      if (keys.length !== length + 1) {
        throw new AuditEventInputError(
          "Audit metadata arrays must be dense and have no extra properties.",
        );
      }

      const copy: JsonValue[] = [];
      for (let index = 0; index < length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(
          value,
          String(index),
        );
        if (
          descriptor === undefined ||
          !descriptor.enumerable ||
          !Object.prototype.hasOwnProperty.call(descriptor, "value")
        ) {
          throw new AuditEventInputError(
            "Audit metadata arrays must contain own data elements.",
          );
        }
        copy.push(
          cloneJsonValue(descriptor.value, depth + 1, ancestors, budget),
        );
      }
      return copy;
    }

    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new AuditEventInputError(
        "Audit metadata objects must be plain records.",
      );
    }

    const keys = Reflect.ownKeys(value);
    if (keys.length > MAX_METADATA_OBJECT_KEYS) {
      throw new AuditEventInputError(
        "Audit metadata object contains too many fields.",
      );
    }

    const copy: Record<string, JsonValue> = Object.create(
      null,
    ) as Record<string, JsonValue>;
    for (const key of keys) {
      if (typeof key !== "string" || !METADATA_KEY_PATTERN.test(key)) {
        throw new AuditEventInputError(
          "Audit metadata contains an unsupported field name.",
        );
      }
      budget.stringCharacters += key.length;
      if (budget.stringCharacters > MAX_METADATA_TEXT_UNITS) {
        throw new AuditEventInputError("Audit metadata exceeds the maximum text size.");
      }
      if (SENSITIVE_METADATA_KEY_PATTERN.test(key)) {
        throw new AuditEventInputError(
          "Audit metadata must not contain secret-bearing fields.",
        );
      }

      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (
        descriptor === undefined ||
        !descriptor.enumerable ||
        !Object.prototype.hasOwnProperty.call(descriptor, "value")
      ) {
        throw new AuditEventInputError(
          "Audit metadata fields must be enumerable own data properties.",
        );
      }
      copy[key] = cloneJsonValue(
        descriptor.value,
        depth + 1,
        ancestors,
        budget,
      );
    }
    return copy;
  } finally {
    ancestors.delete(value);
  }
}

function serializeMetadata(
  metadata: Readonly<Record<string, unknown>> | undefined,
): string {
  const value = metadata === undefined ? Object.create(null) : metadata;

  try {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new AuditEventInputError("Audit metadata must be a JSON object.");
    }

    const copy = cloneJsonValue(value, 0, new WeakSet<object>(), {
      nodes: 0,
      stringCharacters: 0,
    });
    if (copy === null || typeof copy !== "object" || Array.isArray(copy)) {
      throw new AuditEventInputError("Audit metadata must be a JSON object.");
    }

    const serialized = JSON.stringify(copy);
    if (
      typeof serialized !== "string" ||
      Buffer.byteLength(serialized, "utf8") > MAX_METADATA_BYTES
    ) {
      throw new AuditEventInputError(
        "Audit metadata exceeds the maximum serialized size.",
      );
    }
    return serialized;
  } catch (error) {
    if (error instanceof AuditEventInputError) throw error;
    throw new AuditEventInputError(
      "Audit metadata could not be inspected safely.",
    );
  }
}

/**
 * Insert an append-only audit record using the caller's existing tenant
 * transaction. The caller must authorize the action before opening that
 * transaction and must derive actorAccountId from verified identity context.
 *
 * This helper never opens, commits or rolls back a transaction. The database
 * enforces tenant RLS and append-only triggers independently of this code.
 */
export async function insertAuditEvent(
  client: TenantTransactionClient,
  input: AuditEventInput,
): Promise<AuditEventRecord> {
  const organizationId = normalizeTenantId(input.organizationId);
  const actorAccountId = normalizeActorAccountId(input.actorAccountId);
  const eventName = requiredText(
    input.eventName,
    "Audit event name",
    160,
    EVENT_NAME_PATTERN,
  );
  const resourceType = requiredText(
    input.resourceType,
    "Audit resource type",
    120,
    RESOURCE_TYPE_PATTERN,
  );
  const resourceId = optionalText(input.resourceId, "Audit resource ID", 200);
  const requestId = optionalText(input.requestId, "Audit request ID", 200);
  const metadata = serializeMetadata(input.metadata);

  const result = await client.query(
    "INSERT INTO audit_events (" +
      "organization_id, actor_account_id, event_name, resource_type, " +
      "resource_id, request_id, metadata" +
      ") VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb) " +
      "RETURNING id, organization_id, actor_account_id, event_name, " +
      "resource_type, resource_id, request_id, metadata, occurred_at",
    [
      organizationId,
      actorAccountId,
      eventName,
      resourceType,
      resourceId,
      requestId,
      metadata,
    ],
  );

  const row = result.rows[0] as AuditEventRow | undefined;
  if (!row) {
    throw new Error("The database did not return the inserted audit event.");
  }

  return {
    id: row.id,
    organizationId: row.organization_id,
    actorAccountId: row.actor_account_id,
    eventName: row.event_name,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    requestId: row.request_id,
    metadata: row.metadata,
    occurredAt: row.occurred_at,
  };
}
