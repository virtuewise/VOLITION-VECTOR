export const OPPORTUNITY_EQUITY_SCHEMA_VERSION = "1.0.0" as const;
export const OPPORTUNITY_EQUITY_MINIMUM_COHORT_SIZE = 20 as const;
export const OPPORTUNITY_EQUITY_GROUPING =
  "country-and-opportunity-type" as const;

export type OpportunityEquityOpportunityType =
  "employment" | "project" | "tender" | "partnership" | "volunteering";

export interface OpportunityEquityAggregateCellInput {
  readonly countryCode: string;
  readonly opportunityType: OpportunityEquityOpportunityType;
  readonly eligibleParticipants: number;
  readonly exposedParticipants: number;
  readonly appliedParticipants: number;
  readonly qualifiedResponseParticipants: number;
}

export interface OpportunityEquityAggregateInput {
  readonly schemaVersion: typeof OPPORTUNITY_EQUITY_SCHEMA_VERSION;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly cells: readonly OpportunityEquityAggregateCellInput[];
}

export interface OpportunityEquitySuppressedCell {
  readonly countryCode: string;
  readonly opportunityType: OpportunityEquityOpportunityType;
  readonly status: "suppressed";
}

export interface OpportunityEquityReportedCell {
  readonly countryCode: string;
  readonly opportunityType: OpportunityEquityOpportunityType;
  readonly status: "reported";
  readonly eligibleParticipants: number;
  readonly exposedParticipants: number;
  readonly appliedParticipants: number;
  readonly qualifiedResponseParticipants: number;
  readonly exposureRate: number;
  readonly applicationRate: number | null;
  readonly qualifiedResponseRate: number | null;
}

export interface OpportunityEquityReport {
  readonly schemaVersion: typeof OPPORTUNITY_EQUITY_SCHEMA_VERSION;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly grouping: typeof OPPORTUNITY_EQUITY_GROUPING;
  readonly minimumCohortSize: typeof OPPORTUNITY_EQUITY_MINIMUM_COHORT_SIZE;
  readonly sourcePolicy: "pre-aggregated-distinct-participant-counts-only";
  readonly protectedTraitPolicy: "no-protected-traits-or-proxies";
  readonly reportedCellCount: number;
  readonly suppressedCellCount: number;
  readonly cells: readonly (
    OpportunityEquityReportedCell | OpportunityEquitySuppressedCell
  )[];
}

type UnknownRecord = Record<string, unknown>;

const MAX_CELLS = 5_000;
const REPORT_KEYS = ["schemaVersion", "periodStart", "periodEnd", "cells"] as const;
const CELL_KEYS = [
  "countryCode",
  "opportunityType",
  "eligibleParticipants",
  "exposedParticipants",
  "appliedParticipants",
  "qualifiedResponseParticipants",
] as const;
const OPPORTUNITY_TYPES: readonly OpportunityEquityOpportunityType[] = [
  "employment",
  "project",
  "tender",
  "partnership",
  "volunteering",
];

function asExactPlainRecord(
  value: unknown,
  expectedKeys: readonly string[],
  label: string,
): UnknownRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError(label + " must be an object.");
  }

  try {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError(label + " must be a plain object.");
    }

    const expectedKeySet = new Set<string>(expectedKeys);
    const keys = Reflect.ownKeys(value);
    for (const key of keys) {
      if (typeof key !== "string" || !expectedKeySet.has(key)) {
        const displayKey = typeof key === "string" ? key : "[symbol]";
        throw new TypeError(
          label + " contains unsupported field: " + displayKey,
        );
      }
    }

    if (keys.length !== expectedKeys.length) {
      throw new TypeError(label + " must contain exactly the supported fields.");
    }

    const copy: UnknownRecord = Object.create(null) as UnknownRecord;
    for (const key of expectedKeys) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (
        descriptor === undefined ||
        !descriptor.enumerable ||
        !Object.prototype.hasOwnProperty.call(descriptor, "value")
      ) {
        throw new TypeError(
          label + " fields must be enumerable own data properties.",
        );
      }
      copy[key] = descriptor.value;
    }
    return copy;
  } catch (error) {
    if (error instanceof TypeError) throw error;
    throw new TypeError(label + " could not be inspected safely.");
  }
}

function readCellValues(value: unknown): unknown[] {
  try {
    if (!Array.isArray(value)) {
      throw new TypeError("Opportunity equity cells must be an array.");
    }
    if (Object.getPrototypeOf(value) !== Array.prototype) {
      throw new TypeError("Opportunity equity cells must be a plain array.");
    }

    const lengthDescriptor = Object.getOwnPropertyDescriptor(value, "length");
    const length = lengthDescriptor?.value;
    if (typeof length !== "number" || !Number.isSafeInteger(length)) {
      throw new TypeError("Opportunity equity cells have an invalid length.");
    }
    if (length > MAX_CELLS) {
      throw new RangeError("Opportunity equity report exceeds 5000 cells.");
    }

    const keys = Reflect.ownKeys(value);
    if (keys.length !== length + 1) {
      throw new TypeError(
        "Opportunity equity cells must be dense and have no extra properties.",
      );
    }

    const values: unknown[] = [];
    for (let index = 0; index < length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (
        descriptor === undefined ||
        !descriptor.enumerable ||
        !Object.prototype.hasOwnProperty.call(descriptor, "value")
      ) {
        throw new TypeError(
          "Opportunity equity cells must contain enumerable data elements.",
        );
      }
      values.push(descriptor.value);
    }
    return values;
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) throw error;
    throw new TypeError("Opportunity equity cells could not be inspected safely.");
  }
}

function readTimestamp(value: unknown, label: string): string {
  if (
    typeof value !== "string" ||
    !/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$/.test(
      value,
    )
  ) {
    throw new TypeError(label + " must be a canonical UTC ISO timestamp.");
  }

  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== value) {
    throw new TypeError(label + " must be a valid UTC ISO timestamp.");
  }
  return value;
}

function readCount(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(label + " must be a non-negative safe integer.");
  }
  return value;
}

function readOpportunityType(value: unknown): OpportunityEquityOpportunityType {
  if (
    typeof value !== "string" ||
    !OPPORTUNITY_TYPES.includes(value as OpportunityEquityOpportunityType)
  ) {
    throw new TypeError("Opportunity type is unsupported.");
  }
  return value as OpportunityEquityOpportunityType;
}

function readCountryCode(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Z]{2}$/.test(value)) {
    throw new TypeError(
      "Country code must use uppercase two-letter ISO 3166-1 alpha-2 format.",
    );
  }
  return value;
}

function isSuppressed(cell: OpportunityEquityAggregateCellInput): boolean {
  const counts = [
    cell.eligibleParticipants,
    cell.exposedParticipants,
    cell.appliedParticipants,
    cell.qualifiedResponseParticipants,
  ];

  return (
    cell.eligibleParticipants < OPPORTUNITY_EQUITY_MINIMUM_COHORT_SIZE ||
    counts.some(
      (count) => count > 0 && count < OPPORTUNITY_EQUITY_MINIMUM_COHORT_SIZE,
    )
  );
}

/**
 * Build a fixed-grain, offline opportunity-exposure report from pre-aggregated
 * distinct-participant counts. This function does not collect events, infer
 * protected traits, access storage or expose an HTTP endpoint.
 *
 * Small-cell suppression is a disclosure-reduction control, not differential
 * privacy. Callers must also govern release frequency, access and source data.
 */
export function createOpportunityEquityReport(
  input: unknown,
): OpportunityEquityReport {
  const report = asExactPlainRecord(input, REPORT_KEYS, "Opportunity equity input");

  if (report["schemaVersion"] !== OPPORTUNITY_EQUITY_SCHEMA_VERSION) {
    throw new TypeError("Unsupported opportunity equity schema version.");
  }

  const periodStart = readTimestamp(report["periodStart"], "Period start");
  const periodEnd = readTimestamp(report["periodEnd"], "Period end");
  if (Date.parse(periodStart) >= Date.parse(periodEnd)) {
    throw new RangeError("Period start must be earlier than period end.");
  }

  const cellValues = readCellValues(report["cells"]);
  const cellKeys = new Set<string>();
  const normalizedCells = cellValues.map((cellValue, index) => {
    const cell = asExactPlainRecord(
      cellValue,
      CELL_KEYS,
      "Opportunity equity cell " + index,
    );

    const countryCode = readCountryCode(cell["countryCode"]);
    const opportunityType = readOpportunityType(cell["opportunityType"]);
    const key = countryCode + ":" + opportunityType;
    if (cellKeys.has(key)) {
      throw new TypeError(
        "Opportunity equity country and type cells must be unique.",
      );
    }
    cellKeys.add(key);

    const normalized: OpportunityEquityAggregateCellInput = {
      countryCode,
      opportunityType,
      eligibleParticipants: readCount(
        cell["eligibleParticipants"],
        "Eligible participants",
      ),
      exposedParticipants: readCount(
        cell["exposedParticipants"],
        "Exposed participants",
      ),
      appliedParticipants: readCount(
        cell["appliedParticipants"],
        "Applied participants",
      ),
      qualifiedResponseParticipants: readCount(
        cell["qualifiedResponseParticipants"],
        "Qualified-response participants",
      ),
    };

    if (
      normalized.exposedParticipants > normalized.eligibleParticipants ||
      normalized.appliedParticipants > normalized.exposedParticipants ||
      normalized.qualifiedResponseParticipants > normalized.appliedParticipants
    ) {
      throw new RangeError(
        "Participant counts must follow the eligible, exposed, applied and qualified-response funnel.",
      );
    }

    return normalized;
  });

  normalizedCells.sort((left, right) => {
    const leftKey = left.countryCode + ":" + left.opportunityType;
    const rightKey = right.countryCode + ":" + right.opportunityType;
    return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
  });

  let reportedCellCount = 0;
  let suppressedCellCount = 0;
  const cells = normalizedCells.map((cell) => {
    if (isSuppressed(cell)) {
      suppressedCellCount += 1;
      return {
        countryCode: cell.countryCode,
        opportunityType: cell.opportunityType,
        status: "suppressed" as const,
      };
    }

    reportedCellCount += 1;
    return {
      countryCode: cell.countryCode,
      opportunityType: cell.opportunityType,
      status: "reported" as const,
      eligibleParticipants: cell.eligibleParticipants,
      exposedParticipants: cell.exposedParticipants,
      appliedParticipants: cell.appliedParticipants,
      qualifiedResponseParticipants: cell.qualifiedResponseParticipants,
      exposureRate: cell.exposedParticipants / cell.eligibleParticipants,
      applicationRate:
        cell.exposedParticipants === 0
          ? null
          : cell.appliedParticipants / cell.exposedParticipants,
      qualifiedResponseRate:
        cell.appliedParticipants === 0
          ? null
          : cell.qualifiedResponseParticipants / cell.appliedParticipants,
    };
  });

  return {
    schemaVersion: OPPORTUNITY_EQUITY_SCHEMA_VERSION,
    periodStart,
    periodEnd,
    grouping: OPPORTUNITY_EQUITY_GROUPING,
    minimumCohortSize: OPPORTUNITY_EQUITY_MINIMUM_COHORT_SIZE,
    sourcePolicy: "pre-aggregated-distinct-participant-counts-only",
    protectedTraitPolicy: "no-protected-traits-or-proxies",
    reportedCellCount,
    suppressedCellCount,
    cells,
  };
}
