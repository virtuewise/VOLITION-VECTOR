import { describe, expect, it } from "vitest";
import {
  assertBalancedJournalEntry,
  type JournalEntryDraft,
} from "./journal.js";

const balancedEntry: JournalEntryDraft = {
  idempotencyKey: "provider-event-001",
  referenceType: "payment_capture",
  referenceId: "capture-001",
  currency: "EUR",
  lines: [
    { accountCode: "provider_clearing", side: "debit", amountMinor: 12500 },
    {
      accountCode: "customer_payable",
      side: "credit",
      amountMinor: 12500,
    },
  ],
};

describe("assertBalancedJournalEntry", () => {
  it("accepts balanced integer minor-unit entries", () => {
    expect(() => assertBalancedJournalEntry(balancedEntry)).not.toThrow();
  });

  it("accepts the SQL idempotency-key length boundary", () => {
    expect(() =>
      assertBalancedJournalEntry({
        ...balancedEntry,
        idempotencyKey: "k".repeat(200),
      }),
    ).not.toThrow();
  });

  it("accepts multiple debit and credit lines when totals balance", () => {
    expect(() =>
      assertBalancedJournalEntry({
        ...balancedEntry,
        lines: [
          { accountCode: "cash", side: "debit", amountMinor: 10000 },
          { accountCode: "fee_expense", side: "debit", amountMinor: 2500 },
          {
            accountCode: "customer_payable",
            side: "credit",
            amountMinor: 12500,
          },
        ],
      }),
    ).not.toThrow();
  });

  it("rejects an unbalanced entry", () => {
    expect(() =>
      assertBalancedJournalEntry({
        ...balancedEntry,
        lines: [
          { accountCode: "cash", side: "debit", amountMinor: 12500 },
          {
            accountCode: "customer_payable",
            side: "credit",
            amountMinor: 12499,
          },
        ],
      }),
    ).toThrow(expect.objectContaining({ code: "unbalanced_entry" }));
  });

  it("rejects entries with fewer than two lines", () => {
    expect(() =>
      assertBalancedJournalEntry({
        ...balancedEntry,
        lines: [balancedEntry.lines[0]!],
      }),
    ).toThrow(expect.objectContaining({ code: "invalid_lines" }));
  });

  it("rejects entries with more than 1000 lines before iterating them", () => {
    const lines = Array.from({ length: 1001 }, (_, index) => ({
      accountCode: index % 2 === 0 ? "debit_account" : "credit_account",
      side: index % 2 === 0 ? "debit" : "credit",
      amountMinor: 1,
    }));

    expect(() =>
      assertBalancedJournalEntry({ ...balancedEntry, lines }),
    ).toThrow(expect.objectContaining({ code: "invalid_lines" }));
  });

  it("rejects indexed accessors without invoking their getter", () => {
    let getterCalled = false;
    const lines = [...balancedEntry.lines];
    Object.defineProperty(lines, "0", {
      enumerable: true,
      configurable: true,
      get() {
        getterCalled = true;
        return balancedEntry.lines[0];
      },
    });

    expect(() =>
      assertBalancedJournalEntry({ ...balancedEntry, lines }),
    ).toThrow(expect.objectContaining({ code: "invalid_lines" }));
    expect(getterCalled).toBe(false);
  });

  it("rejects sparse and decorated line arrays", () => {
    const sparse = new Array(2);
    const decorated = [...balancedEntry.lines] as typeof balancedEntry.lines & {
      metadata?: string;
    };
    decorated.metadata = "unexpected";

    expect(() =>
      assertBalancedJournalEntry({ ...balancedEntry, lines: sparse }),
    ).toThrow(expect.objectContaining({ code: "invalid_lines" }));
    expect(() =>
      assertBalancedJournalEntry({ ...balancedEntry, lines: decorated }),
    ).toThrow(expect.objectContaining({ code: "invalid_lines" }));
  });

  it("rejects symbol properties and non-standard array prototypes", () => {
    const withSymbol = [...balancedEntry.lines];
    Object.defineProperty(withSymbol, Symbol("metadata"), { value: "private" });
    const customPrototype = [...balancedEntry.lines];
    Object.setPrototypeOf(customPrototype, { inherited: true });

    expect(() =>
      assertBalancedJournalEntry({ ...balancedEntry, lines: withSymbol }),
    ).toThrow(expect.objectContaining({ code: "invalid_lines" }));
    expect(() =>
      assertBalancedJournalEntry({ ...balancedEntry, lines: customPrototype }),
    ).toThrow(expect.objectContaining({ code: "invalid_lines" }));
  });

  it("rejects fractional, zero, negative and unsafe minor-unit amounts", () => {
    for (const amountMinor of [1.25, 0, -1, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() =>
        assertBalancedJournalEntry({
          ...balancedEntry,
          lines: [
            { accountCode: "cash", side: "debit", amountMinor },
            { accountCode: "payable", side: "credit", amountMinor },
          ],
        }),
      ).toThrow(expect.objectContaining({ code: "invalid_amount" }));
    }
  });

  it("rejects invalid currencies and non-string currency values", () => {
    for (const currency of ["eur", "EU", 123, null]) {
      expect(() =>
        assertBalancedJournalEntry({ ...balancedEntry, currency }),
      ).toThrow(expect.objectContaining({ code: "invalid_currency" }));
    }
  });

  it("rejects account codes outside the database format", () => {
    for (const accountCode of [" ", "A1", "a", "account-code"]) {
      expect(() =>
        assertBalancedJournalEntry({
          ...balancedEntry,
          lines: [
            { accountCode, side: "debit", amountMinor: 10 },
            { accountCode: "payable", side: "credit", amountMinor: 10 },
          ],
        }),
      ).toThrow(expect.objectContaining({ code: "invalid_account" }));
    }
  });

  it("rejects reference types outside the database format", () => {
    for (const referenceType of ["a", "PaymentCapture", "payment-capture"]) {
      expect(() =>
        assertBalancedJournalEntry({ ...balancedEntry, referenceType }),
      ).toThrow(expect.objectContaining({ code: "invalid_reference" }));
    }
  });

  it("rejects overlong idempotency keys and reference identifiers", () => {
    expect(() =>
      assertBalancedJournalEntry({
        ...balancedEntry,
        idempotencyKey: "k".repeat(201),
      }),
    ).toThrow(expect.objectContaining({ code: "invalid_idempotency_key" }));

    expect(() =>
      assertBalancedJournalEntry({
        ...balancedEntry,
        referenceId: "r".repeat(201),
      }),
    ).toThrow(expect.objectContaining({ code: "invalid_reference" }));
  });

  it("rejects non-object entries and non-plain objects", () => {
    for (const input of [null, [], "entry", 1, new Date()]) {
      expect(() => assertBalancedJournalEntry(input)).toThrow(
        expect.objectContaining({ code: "invalid_entry" }),
      );
    }
  });

  it("rejects unrecognized entry metadata instead of carrying it forward", () => {
    expect(() =>
      assertBalancedJournalEntry({
        ...balancedEntry,
        tenantId: "tenant-1",
      }),
    ).toThrow(expect.objectContaining({ code: "unsupported_field" }));
  });

  it("rejects unrecognized line metadata instead of carrying it forward", () => {
    expect(() =>
      assertBalancedJournalEntry({
        ...balancedEntry,
        lines: [
          {
            accountCode: "cash",
            side: "debit",
            amountMinor: 10,
            accountId: "private-account-id",
          },
          { accountCode: "payable", side: "credit", amountMinor: 10 },
        ],
      }),
    ).toThrow(expect.objectContaining({ code: "unsupported_field" }));
  });

  it("rejects accessors and symbol properties", () => {
    const accessorEntry = { ...balancedEntry };
    Object.defineProperty(accessorEntry, "currency", {
      enumerable: true,
      get: () => "EUR",
    });

    const symbolEntry = {
      ...balancedEntry,
      [Symbol("untrusted-metadata")]: "value",
    };

    expect(() => assertBalancedJournalEntry(accessorEntry)).toThrow(
      expect.objectContaining({ code: "unsupported_field" }),
    );
    expect(() => assertBalancedJournalEntry(symbolEntry)).toThrow(
      expect.objectContaining({ code: "unsupported_field" }),
    );
  });

  it("rejects malformed line values and invalid sides", () => {
    expect(() =>
      assertBalancedJournalEntry({
        ...balancedEntry,
        lines: [null, balancedEntry.lines[1]],
      }),
    ).toThrow(expect.objectContaining({ code: "invalid_lines" }));

    expect(() =>
      assertBalancedJournalEntry({
        ...balancedEntry,
        lines: [
          { accountCode: "cash", side: "transfer", amountMinor: 10 },
          { accountCode: "payable", side: "credit", amountMinor: 10 },
        ],
      }),
    ).toThrow(expect.objectContaining({ code: "invalid_side" }));
  });

  it("requires both debit and credit sides", () => {
    expect(() =>
      assertBalancedJournalEntry({
        ...balancedEntry,
        lines: [
          { accountCode: "cash", side: "debit", amountMinor: 100 },
          { accountCode: "fee", side: "debit", amountMinor: 100 },
        ],
      }),
    ).toThrow(expect.objectContaining({ code: "unbalanced_entry" }));
  });
});
