export type JournalSide = "debit" | "credit";

export interface JournalLineDraft {
  readonly accountCode: string;
  readonly side: JournalSide;
  /**
   * Integer minor units (for example, cents); floating-point amounts are
   * rejected.
   */
  readonly amountMinor: number;
}

export interface JournalEntryDraft {
  readonly idempotencyKey: string;
  readonly referenceType: string;
  readonly referenceId: string;
  /**
   * Three-letter uppercase currency-code format; ISO 4217 membership is
   * external.
   */
  readonly currency: string;
  readonly lines: readonly JournalLineDraft[];
}

export type JournalEntryValidationCode =
  | "invalid_entry"
  | "unsupported_field"
  | "invalid_idempotency_key"
  | "invalid_reference"
  | "invalid_currency"
  | "invalid_lines"
  | "invalid_account"
  | "invalid_side"
  | "invalid_amount"
  | "unbalanced_entry";

export class JournalEntryValidationError extends Error {
  constructor(readonly code: JournalEntryValidationCode) {
    super("Journal entry is invalid.");
    this.name = "JournalEntryValidationError";
  }
}

type UnknownRecord = Record<string, unknown>;

const MAX_JOURNAL_LINES = 1_000;
const ENTRY_KEYS = [
  "idempotencyKey",
  "referenceType",
  "referenceId",
  "currency",
  "lines",
] as const;
const LINE_KEYS = ["accountCode", "side", "amountMinor"] as const;
const REFERENCE_TYPE_PATTERN = /^[a-z][a-z0-9_]{1,79}$/;
const ACCOUNT_CODE_PATTERN = /^[a-z][a-z0-9_]{1,79}$/;

/**
 * Require a plain data object. Journal drafts are untrusted boundary input,
 * not class instances or objects with custom prototypes.
 */
function asRecord(
  value: unknown,
  code: JournalEntryValidationCode,
): UnknownRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new JournalEntryValidationError(code);
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new JournalEntryValidationError(code);
  }

  return value as UnknownRecord;
}

function assertOnlyKeys(
  value: UnknownRecord,
  allowed: readonly string[],
): void {
  const allowedKeys = new Set(allowed);

  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string" || !allowedKeys.has(key)) {
      throw new JournalEntryValidationError("unsupported_field");
    }

    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (
      descriptor === undefined ||
      !descriptor.enumerable ||
      !("value" in descriptor)
    ) {
      throw new JournalEntryValidationError("unsupported_field");
    }
  }
}

/**
 * Copy a dense, undecorated array using own data descriptors. This prevents
 * indexed getters, holes, symbols and caller-defined array properties from
 * being evaluated or silently accepted during journal-line iteration.
 *
 * As with the object validator, this is intended for ordinary data produced
 * by a trusted parser; JavaScript has no side-effect-free general Proxy test.
 */
function asDenseDataArray(value: unknown): unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) {
    throw new JournalEntryValidationError("invalid_lines");
  }

  const keys = Reflect.ownKeys(value);
  const lengthDescriptor = Object.getOwnPropertyDescriptor(value, "length");
  if (
    lengthDescriptor === undefined ||
    !("value" in lengthDescriptor) ||
    !Number.isSafeInteger(lengthDescriptor.value) ||
    lengthDescriptor.value < 2 ||
    lengthDescriptor.value > MAX_JOURNAL_LINES ||
    keys.length !== lengthDescriptor.value + 1
  ) {
    throw new JournalEntryValidationError("invalid_lines");
  }

  const length = lengthDescriptor.value as number;
  const copied: unknown[] = [];
  for (let index = 0; index < length; index += 1) {
    const key = String(index);
    if (!keys.includes(key)) {
      throw new JournalEntryValidationError("invalid_lines");
    }

    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (
      descriptor === undefined ||
      !descriptor.enumerable ||
      !("value" in descriptor)
    ) {
      throw new JournalEntryValidationError("invalid_lines");
    }
    copied.push(descriptor.value);
  }

  return copied;
}

/**
 * Validates the provider-neutral accounting invariant before persistence.
 *
 * The validator accepts unknown input and rejects unknown fields so that
 * caller-supplied tenant, account, reviewer or personal metadata cannot be
 * silently carried alongside the journal draft.
 *
 * This is a pure input contract, not a ledger, persistence adapter, payment
 * processor, chart-of-accounts check or authorization boundary. Callers must
 * still authorize the actor and atomically persist the entry, lines and
 * idempotency key in PostgreSQL.
 */
export function assertBalancedJournalEntry(
  input: unknown,
): asserts input is JournalEntryDraft {
  const entry = asRecord(input, "invalid_entry");
  assertOnlyKeys(entry, ENTRY_KEYS);

  const idempotencyKey = entry["idempotencyKey"];
  if (
    typeof idempotencyKey !== "string" ||
    idempotencyKey.trim().length < 1 ||
    idempotencyKey.length > 200
  ) {
    throw new JournalEntryValidationError("invalid_idempotency_key");
  }

  const referenceType = entry["referenceType"];
  const referenceId = entry["referenceId"];
  if (
    typeof referenceType !== "string" ||
    !REFERENCE_TYPE_PATTERN.test(referenceType) ||
    typeof referenceId !== "string" ||
    referenceId.trim().length < 1 ||
    referenceId.length > 200
  ) {
    throw new JournalEntryValidationError("invalid_reference");
  }

  const currency = entry["currency"];
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
    throw new JournalEntryValidationError("invalid_currency");
  }

  const lineValues = asDenseDataArray(entry["lines"]);

  let debits = 0n;
  let credits = 0n;

  for (const lineValue of lineValues) {
    const line = asRecord(lineValue, "invalid_lines");
    assertOnlyKeys(line, LINE_KEYS);

    const accountCode = line["accountCode"];
    if (
      typeof accountCode !== "string" ||
      !ACCOUNT_CODE_PATTERN.test(accountCode)
    ) {
      throw new JournalEntryValidationError("invalid_account");
    }

    const side = line["side"];
    if (side !== "debit" && side !== "credit") {
      throw new JournalEntryValidationError("invalid_side");
    }

    const amountMinor = line["amountMinor"];
    if (
      typeof amountMinor !== "number" ||
      !Number.isSafeInteger(amountMinor) ||
      amountMinor <= 0
    ) {
      throw new JournalEntryValidationError("invalid_amount");
    }

    if (side === "debit") {
      debits += BigInt(amountMinor);
    } else {
      credits += BigInt(amountMinor);
    }
  }

  if (debits === 0n || credits === 0n || debits !== credits) {
    throw new JournalEntryValidationError("unbalanced_entry");
  }
}
