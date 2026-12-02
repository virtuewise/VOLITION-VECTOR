# ADR 0030: Fixed-grain opportunity equity measurement

- Status: Proposed
- Date: 2026-11-29
- Decision owners: Opportunity Equity, Governance, Privacy and Product

## Context

The Opportunity Equity capability calls for monitoring qualified opportunity exposure, response and conversion, time-to-first-opportunity, accessibility barriers and geographic coverage. The product policy also prohibits undisclosed ranking dominance and unlawful inference of protected traits.

The current repository does not contain a production exposure-event pipeline or an approved analytics store. A metric helper must not imply that these data sources exist or that the resulting measures establish equitable outcomes.

## Decision

Add an offline, pure measurement contract that accepts only pre-aggregated distinct-participant counts. It reports a fixed grouping of country-level ISO 3166-1 alpha-2 code and opportunity type.

The funnel is defined for one consistent reporting cohort and period:

1. Eligible participants.
2. Exposed participants.
3. Participants who applied.
4. Participants who received a qualified response.

Each downstream count must be no greater than the preceding count. The helper validates this invariant rather than trying to repair inconsistent input.

The report calculates exposure rate, application rate and qualified-response rate. A rate with a zero denominator is null, not zero.

## Disclosure-reduction rule

The minimum cohort size is fixed at 20 in this first contract. The entire cell is suppressed when:

- The eligible cohort contains fewer than 20 distinct participants; or
- Any non-zero funnel count is below 20.

A suppressed cell contains only its country and opportunity-type labels plus a suppressed status. It contains no counts, rates or suppression reason. A zero downstream count can be reported only when the eligible cohort meets the minimum.

The report intentionally emits no grand totals, marginal totals, arbitrary dimensions or caller-selected grouping. Cells are sorted deterministically and duplicate country/type pairs are rejected.

## Data and privacy boundaries

- Input is limited to aggregate distinct-participant counts; account IDs, tenant IDs, reviewer identities, profile attributes, free text, age, gender, ethnicity, disability, religion, protected traits and arbitrary metadata are rejected.
- Report and cell inputs must be plain own-data records; accessors, symbols, hidden fields, extended prototypes, sparse arrays and decorated arrays are rejected before field values are read.
- This is a JSON-like input contract, not a Proxy sandbox. Callers should pass objects produced by a trusted JSON parser: reflective operations on a Proxy can execute traps, and JavaScript provides no standard side-effect-free Proxy detector.
- Geography is country-level only. The helper checks the two-letter uppercase format; the caller must use a maintained ISO 3166-1 alpha-2 registry and must not infer geography from sensitive or proxy attributes.
- Opportunity type is an explicit allowlist.
- The helper does not collect events, access a database, persist a report, expose an API endpoint or make eligibility, ranking, suitability or access decisions.
- The source system must establish lawful purpose, cohort definitions, deduplication, period boundaries, data quality, access control, retention and auditability before producing these aggregates.

Small-cell suppression is a disclosure-reduction control, not differential privacy or a guarantee of anonymity. Repeated releases, overlapping periods, external auxiliary information and differencing can still reveal information. No report may be published or made available to tenants or the public solely because it passes this helper. Release frequency, access controls, complementary suppression, privacy review and, where appropriate, a formal privacy budget require separate governance.

## Interpretation

These rates are descriptive funnel measures, not proof of fairness, equal opportunity or causation. They must be accompanied by cohort definitions, coverage limitations and data-quality review. They must not be used to infer protected traits, rank people, deny opportunities or make consequential automated decisions.

## Consequences and deferred work

This PR supplies a strict input validator, deterministic report builder and synthetic unit tests only. It adds no event schema, migration, production data source, analytics endpoint, scheduled job, dashboard, differential-privacy mechanism or retention workflow.

A production integration requires a separate reviewed design covering event provenance, consent and lawful basis, tenant boundaries, access policy, anti-differencing controls, audit events, retention, privacy review and representative user research.
