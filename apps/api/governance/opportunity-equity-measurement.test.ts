import { describe, expect, it } from "vitest";
import { createOpportunityEquityReport } from "./opportunity-equity-measurement.js";

function validInput(): Record<string, unknown> {
  return {
    schemaVersion: "1.0.0",
    periodStart: "2026-11-01T00:00:00.000Z",
    periodEnd: "2026-12-01T00:00:00.000Z",
    cells: [
      {
        countryCode: "ZW",
        opportunityType: "employment",
        eligibleParticipants: 100,
        exposedParticipants: 80,
        appliedParticipants: 40,
        qualifiedResponseParticipants: 20,
      },
    ],
  };
}

describe("createOpportunityEquityReport", () => {
  it("calculates fixed-grain funnel rates from distinct aggregate counts", () => {
    const report = createOpportunityEquityReport(validInput());

    expect(report).toMatchObject({
      schemaVersion: "1.0.0",
      grouping: "country-and-opportunity-type",
      minimumCohortSize: 20,
      sourcePolicy: "pre-aggregated-distinct-participant-counts-only",
      protectedTraitPolicy: "no-protected-traits-or-proxies",
      reportedCellCount: 1,
      suppressedCellCount: 0,
      cells: [
        {
          countryCode: "ZW",
          opportunityType: "employment",
          status: "reported",
          eligibleParticipants: 100,
          exposedParticipants: 80,
          appliedParticipants: 40,
          qualifiedResponseParticipants: 20,
          exposureRate: 0.8,
          applicationRate: 0.5,
          qualifiedResponseRate: 0.5,
        },
      ],
    });
  });

  it("suppresses the entire cell when the eligible cohort is below the minimum", () => {
    const input = validInput();
    input["cells"] = [
      {
        countryCode: "ZW",
        opportunityType: "employment",
        eligibleParticipants: 19,
        exposedParticipants: 10,
        appliedParticipants: 0,
        qualifiedResponseParticipants: 0,
      },
    ];

    const report = createOpportunityEquityReport(input);

    expect(report.suppressedCellCount).toBe(1);
    expect(report.reportedCellCount).toBe(0);
    expect(report.cells).toEqual([
      {
        countryCode: "ZW",
        opportunityType: "employment",
        status: "suppressed",
      },
    ]);
    expect(JSON.stringify(report.cells[0])).not.toContain("19");
  });

  it("suppresses a cell when any non-zero funnel count is below the minimum", () => {
    const input = validInput();
    input["cells"] = [
      {
        countryCode: "ZA",
        opportunityType: "project",
        eligibleParticipants: 100,
        exposedParticipants: 80,
        appliedParticipants: 19,
        qualifiedResponseParticipants: 1,
      },
    ];

    const report = createOpportunityEquityReport(input);

    expect(report.cells).toEqual([
      {
        countryCode: "ZA",
        opportunityType: "project",
        status: "suppressed",
      },
    ]);
  });

  it("reports zero outcomes for a sufficiently large cohort without dividing by zero", () => {
    const input = validInput();
    input["cells"] = [
      {
        countryCode: "GB",
        opportunityType: "volunteering",
        eligibleParticipants: 25,
        exposedParticipants: 0,
        appliedParticipants: 0,
        qualifiedResponseParticipants: 0,
      },
    ];

    const report = createOpportunityEquityReport(input);

    expect(report.cells).toEqual([
      {
        countryCode: "GB",
        opportunityType: "volunteering",
        status: "reported",
        eligibleParticipants: 25,
        exposedParticipants: 0,
        appliedParticipants: 0,
        qualifiedResponseParticipants: 0,
        exposureRate: 0,
        applicationRate: null,
        qualifiedResponseRate: null,
      },
    ]);
  });

  it("sorts cells deterministically and does not publish totals", () => {
    const input = validInput();
    input["cells"] = [
      {
        countryCode: "ZW",
        opportunityType: "project",
        eligibleParticipants: 40,
        exposedParticipants: 20,
        appliedParticipants: 20,
        qualifiedResponseParticipants: 20,
      },
      {
        countryCode: "DE",
        opportunityType: "employment",
        eligibleParticipants: 40,
        exposedParticipants: 20,
        appliedParticipants: 20,
        qualifiedResponseParticipants: 20,
      },
    ];

    const report = createOpportunityEquityReport(input);

    expect(report.cells.map((cell) => cell.countryCode)).toEqual(["DE", "ZW"]);
    expect(report).not.toHaveProperty("totalParticipants");
    expect(report).not.toHaveProperty("overallExposureRate");
  });

  it("rejects account, reviewer, profile and protected-trait metadata", () => {
    const input = {
      ...validInput(),
      reviewerAccountId: "account-123",
    };

    expect(() => createOpportunityEquityReport(input)).toThrow(
      /unsupported field/i,
    );

    const cellInput = validInput();
    const cells = cellInput["cells"] as Record<string, unknown>[];
    cells[0]!["ageBand"] = "18-24";

    expect(() => createOpportunityEquityReport(cellInput)).toThrow(
      /unsupported field/i,
    );
  });

  it("rejects duplicate country and opportunity-type cells", () => {
    const input = validInput();
    const firstCell = (input["cells"] as Record<string, unknown>[])[0]!;

    expect(() =>
      createOpportunityEquityReport({
        ...input,
        cells: [firstCell, { ...firstCell }],
      }),
    ).toThrow(/cells must be unique/i);
  });

  it("rejects invalid counts and non-monotonic funnel stages", () => {
    const input = validInput();
    input["cells"] = [
      {
        countryCode: "ZW",
        opportunityType: "employment",
        eligibleParticipants: 20,
        exposedParticipants: 21,
        appliedParticipants: 1,
        qualifiedResponseParticipants: 0,
      },
    ];

    expect(() => createOpportunityEquityReport(input)).toThrow(
      /must follow the eligible, exposed, applied and qualified-response funnel/i,
    );

    const fractional = validInput();
    const cells = fractional["cells"] as Record<string, unknown>[];
    cells[0]!["eligibleParticipants"] = 20.5;

    expect(() => createOpportunityEquityReport(fractional)).toThrow(
      /non-negative safe integer/i,
    );
  });

  it("validates country codes, opportunity types and the reporting period", () => {
    const badCountry = validInput();
    const countryCells = badCountry["cells"] as Record<string, unknown>[];
    countryCells[0]!["countryCode"] = "zw";

    expect(() => createOpportunityEquityReport(badCountry)).toThrow(
      /uppercase two-letter/i,
    );

    const badType = validInput();
    const typeCells = badType["cells"] as Record<string, unknown>[];
    typeCells[0]!["opportunityType"] = "private";

    expect(() => createOpportunityEquityReport(badType)).toThrow(
      /opportunity type is unsupported/i,
    );

    expect(() =>
      createOpportunityEquityReport({
        ...validInput(),
        periodStart: "2026-12-01T00:00:00.000Z",
      }),
    ).toThrow(/earlier than period end/i);
  });

  it("rejects unsupported schema versions and oversized reports", () => {
    expect(() =>
      createOpportunityEquityReport({
        ...validInput(),
        schemaVersion: "2.0.0",
      }),
    ).toThrow(/unsupported opportunity equity schema version/i);

    const oversized = validInput();
    oversized["cells"] = Array.from({ length: 5_001 }, () => ({
      countryCode: "ZW",
      opportunityType: "employment",
      eligibleParticipants: 20,
      exposedParticipants: 20,
      appliedParticipants: 20,
      qualifiedResponseParticipants: 20,
    }));

    expect(() => createOpportunityEquityReport(oversized)).toThrow(
      /exceeds 5000 cells/i,
    );
  });

  it("accepts an empty offline report without manufacturing a denominator", () => {
    const input = validInput();
    input["cells"] = [];

    expect(createOpportunityEquityReport(input)).toMatchObject({
      reportedCellCount: 0,
      suppressedCellCount: 0,
      cells: [],
    });
  });
});
