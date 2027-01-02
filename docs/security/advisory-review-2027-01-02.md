# Dependency advisory review — 2027-01-02

## Fresh exact-head audit finding

The Security scanning workflow on PR #71 head
`dd0ba3db72493f0692f678f96b5e936cd2d373b0` completed on 2027-01-01
with the dependency-review and resolved-tree audit jobs failing. The
quality workflow also failed before source validation because its audit
step returned nine high-severity findings. The registry-generated lockfile
therefore was not yet an adequate remediation of the full current tree.

The audit logs identify vulnerable WebSocket package resolutions reached
through Expo, React Native and Metro:

| Package resolution | Affected range | Patched release | New workspace override |
| --- | --- | --- | --- |
| ws 7.5.14 | >=7.0.0 <7.5.16 | 7.5.16 | 7.5.16 |
| ws 8.23.0 | >=8.0.0 <8.23.4 | 8.23.4 | 8.23.4 |

Relevant GitHub-reviewed advisories:

- [GHSA-w7p6-25gg-jppr / CVE-2026-162252](https://github.com/advisories/GHSA-w7p6-25gg-jppr):
  high-severity denial of service through an uncaught TypeError while
  parsing WebSocket frames. The 8.x fix is 8.23.2 and the 7.x backport is
  7.5.15.
- [GHSA-8862-65x6-997w / CVE-2026-162250](https://github.com/advisories/GHSA-8862-65x6-997w):
  high-severity denial of service when decompression continues after a
  payload limit is exceeded. Fixed in 8.23.4 and 7.5.16.
- [GHSA-25qv-j4h4-x525 / CVE-2026-162251](https://github.com/advisories/GHSA-25qv-j4h4-x525):
  high-severity event-loop denial of service when parsing WebSocket frames.
  Fixed in 8.23.4 and 7.5.16.

The repository lockfile refresh must use the pinned pnpm 12.18.0 workflow.
No lockfile was edited manually. The workspace manifest now selects patched
versions within the respective major lines. The dependency-resolution guard
now requires exactly ws 7.5.16 and 8.23.4 so a later lockfile regression
cannot silently restore the vulnerable versions.

## Validation state

The changes above update dependency constraints and the guard only. The
registry-enabled lockfile refresh, frozen-lockfile installation, full
dependency audit, formatting, lint, strict typecheck, tests, builds,
security scan and PostgreSQL tenant integration must all be re-run against
the final exact PR head.

Do not claim these advisories resolved until the generated lockfile is
inspected and the fresh exact-head audit passes. The previous PR #71
security and quality checks failed due to the nine ws advisories; earlier
successful runs predate this audit and are superseded.

The separate minimatch 4.2.5 cross-major override remains subject to human
compatibility/security review. Live Dependabot and CodeQL alert inventories
remain unverified. No alert dismissal, production-readiness or compliance
claim is made.


## Registry-generated lockfile — 2027-01-02

The pinned pnpm 12.18.0 lockfile refresh workflow completed successfully
on 2027-01-02 (workflow run
[53273394846](https://github.com/virtuewise/VOLITION-VECTOR/actions/runs/53273394846)).
It generated commit
[`3e06af50323eae4b541196b9a9a849c5f76c80dc`](https://github.com/virtuewise/VOLITION-VECTOR/commit/3e06af50323eae4b541196b9a9a849c5f76c80dc)
and lockfile blob `6f7f3f4f18b56388f8d3cfb357a15ef344bd725f`.

Inspection of the generated lockfile package and snapshot sections confirms
that the previous `ws@7.5.14` and `ws@8.23.0` resolutions are replaced by
`ws@7.5.16` and `ws@8.23.4`, respectively. The generated lockfile was not
hand-edited. The exact dependency-resolution guard was updated to require
those two package versions.

The lockfile refresh commit was created by the workflow's
`GITHUB_TOKEN`, so it did not itself start the normal pull-request checks.
A human-authored documentation synchronization commit is required to
trigger fresh exact-head quality, security and PostgreSQL workflows. Those
runs must use the final synchronized head and confirm the audit now passes;
no advisory or Dependabot alert is claimed resolved until then.
