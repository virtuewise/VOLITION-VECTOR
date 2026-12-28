# Security scanning and dependency governance

## Automated gates

- The quality workflow installs from the committed pnpm lockfile with frozen-lockfile semantics and runs the package audit, formatting, lint, typecheck, tests and builds.
- Repository inspection and the failed advanced-workflow upload establish that GitHub CodeQL default setup is enabled. Retain that repository-managed setup as the active CodeQL configuration; do not add a competing advanced workflow unless the repository owner intentionally changes the mode in security settings.
- Dependabot is configured for pnpm dependencies and GitHub Actions updates.

## CodeQL setup ownership

GitHub rejected the proposed advanced-workflow SARIF upload because CodeQL default setup is enabled. GitHub does not accept advanced-workflow analyses while default setup is enabled. The competing .github/workflows/codeql.yml proposal was therefore removed rather than changing repository security settings.

The repository owner should verify in Security settings that default setup remains enabled, the expected languages and query suite are selected, and alerts are visible to the security team. The connector used for this implementation could not retrieve code-scanning alert records, so visibility and current findings remain unverified here.

If the owner later elects to manage CodeQL through version-controlled advanced configuration, first disable default setup through the repository's authorized settings process, then add and validate the advanced workflow in a separate change. Do not switch modes implicitly in a code PR.

## Required review procedure

1. Review live Dependabot alerts and the dependency graph; issue-search results are not a substitute for the alerts API.
2. Remediate using supported patched releases and regenerate pnpm-lock.yaml with the pinned pnpm version in a registry-enabled environment.
3. Require frozen-lockfile installation, audit, formatting, lint, typecheck, tests, builds and the repository's active security workflows on the exact PR head.
4. Review each code-scanning alert for reachability, impact and fix availability. Document any accepted risk with owner, rationale and revisit date.
5. Do not treat an empty or unavailable alerts response as evidence that there are no vulnerabilities.

## Scope and limitations

CodeQL static analysis does not replace dependency vulnerability monitoring, secret scanning, container/IaC scanning, penetration testing, threat modeling or human review. It does not establish compliance or production readiness. Security findings and alert availability depend on repository settings and GitHub feature entitlement; verify those in the repository UI.

## Current minimatch compatibility review

The current dependency-remediation branch (PR #71) resolves minimatch to 11.0.27 for the Expo fingerprint path and 4.2.5 for three ESLint plugin paths. Both are deliberate cross-major overrides beyond the relevant consumers' declared ranges. The compatibility rationale and generated lockfile evidence are recorded in `docs/security/dependency-advisories.md`. Frozen installation, formatting, lint, strict typecheck, unit tests, build, dependency audit, dependency review, secret-history scan, PostgreSQL tenant integration, lockfile refresh and runner-policy workflows passed on PR head `120d2f0638a1fba4ac4bc5c870456435ab6fe148`. The minimatch 4.2.5 override still requires explicit human maintainer/security review; automated checks do not replace that decision.

The dependency-resolution guard in `scripts/check-dependency-overrides.mjs` verifies exact package versions and the Expo/ESLint snapshot paths. It inspects both `dependencies` and `optionalDependencies` sections because pnpm snapshots may record either kind of edge. The global pnpm audit ignore for GHSA-g3hv-75wg-m249 and the dependency-review allowlist have been removed from the proposed remediation.

Disposition: package-tree remediation is proposed in PR #71. Exact-head GitHub Actions pass on the current PR head, but live Dependabot alert status remains unverified. The cross-major overrides require human maintainer/security review; no formal risk acceptance or production-bundle exclusion is claimed.
