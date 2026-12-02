# Dependency advisory remediation record

Last reviewed: 2026-12-02

This record captures package-version review and advisory dispositions for the workspace lockfile. It does not state that GitHub Dependabot alerts have been dismissed or that the repository has no other vulnerabilities.

## 2026-12-02 dependency remediation update — supersedes the earlier Expo minimatch exception

The 2026-12-02 audit on PR #89 head 51a37c29aa7f9ad141b0b6c5a5b689f73f796c17 found 9 vulnerabilities on the unchanged main dependency tree: 1 critical, 3 high, 4 moderate and 1 low. The captured pnpm audit output identified cross-spawn 7.0.6, minimatch 11.0.6/11.0.7, ws 7.5.13/8.22.1, glob 14.0.2 and terser 5.51.2. The low finding was GHSA-w73w-hhm4-q25p: node-forge <=1.4.3, reached through the Expo CLI/dev certificate dependency graph; patched in 1.4.4. See [the exact-head security run](https://github.com/virtuewise/VOLITION-VECTOR/actions/runs/46840707852).

PR #71 now proposes the following generated lockfile resolutions:

- cross-spawn 7.1.0; no cross-spawn 7.0.6.
- no package named glob.
- minimatch 11.0.8 for 10.x/11.x consumers, including @expo/fingerprint. A follow-up override now targets the three ESLint plugin `^3.1.2` ranges with minimatch 4.2.5; the registry-enabled lockfile refresh is pending, so the current lockfile still contains 3.1.5 until the workflow commits the regenerated file.
- node-forge 1.4.4 (same major; the Expo CLI/dev certificate path previously resolved 1.4.3).
- terser 5.51.3.
- ws 7.5.14 for 7.x consumers and ws 8.23.0 for 8.x consumers.
- Vitest and @vitest/mocker remain 4.1.12, already outside the reviewed affected ranges.

The registry-enabled [lockfile refresh run 46842452073](https://github.com/virtuewise/VOLITION-VECTOR/actions/runs/46842452073) succeeded with pinned pnpm 12.18.0 and generated lockfile SHA b5f1dd77682a2e8ed164a6e2393921e583b847b4. Inspection confirms the versions above, node-forge 1.4.4, no glob package and no minimatch 10.2.6 package. The lockfile was not hand-edited.

## Additional minimatch 3.x remediation — 2026-12-02

The latest main-branch Dependabot grouped update [run 46738275231](https://github.com/virtuewise/VOLITION-VECTOR/actions/runs/46738275231) reported `No update possible for glob 14.0.2` and `No update possible for minimatch 3.1.5`. Its updater identified 4.2.5 as the lowest security-fix version for minimatch, but the three parent packages declare a `^3.1.2` range.

The exact parent manifests were inspected:
- `eslint-plugin-import@2.32.0` declares `minimatch: ^3.1.2`.
- `eslint-plugin-jsx-a11y@6.10.2` declares `minimatch: ^3.1.2`.
- `eslint-plugin-react@7.37.5` declares `minimatch: ^3.1.2`.

The upstream `minimatch@4.2.5` package declares Node `>=10` and retains the callable CommonJS matcher and `Minimatch` class, including the `pattern`, `negate` and `match` members used by the reviewed compatibility path. The workspace runs Node 26. This is a deliberate cross-major override outside the three packages' declared semver range; source inspection alone is not acceptance evidence.

PR #71 now adds `minimatch@^3.1.2 -> 4.2.5` to `pnpm-workspace.yaml`. The lockfile refresh is running through [.github/workflows/pnpm-lock-refresh.yml](https://github.com/virtuewise/VOLITION-VECTOR/blob/fix/deps-glob-minimatch-nov-2026/.github/workflows/pnpm-lock-refresh.yml), using pinned pnpm 12.18.0; the lockfile must not be hand-edited. The dependency-resolution guard now requires exactly minimatch 4.2.5 and 11.0.8 and verifies that all three ESLint plugin snapshots resolve 4.2.5.

**Status: remediation proposed; generated lockfile and full compatibility checks pending.** The current generated lockfile SHA b5f1dd77682a2e8ed164a6e2393921e583b847b4 still contains minimatch 3.1.5 until the refresh workflow commits the new graph. No Dependabot alert is claimed resolved. The refreshed exact head must pass frozen install, formatting, lint, strict typecheck, unit tests, build, pnpm audit, dependency review, secret scan and CodeQL before human review.

### Low-severity node-forge finding

The low finding was [GHSA-w73w-hhm4-q25p](https://github.com/advisories/GHSA-w73w-hhm4-q25p), affecting node-forge versions through 1.4.3 and fixed in 1.4.4. The lockfile path is in the Expo CLI/dev certificate tooling graph (the current snapshot includes selfsigned and node-forge). PR #71 adds an unscoped node-forge 1.4.4 override, which stays within the node-forge 1.x API line. The generated PR #71 lockfile now contains only node-forge 1.4.4; exact-head security scanning must still confirm the audit result. The security workflow now emits the full pnpm audit JSON so low-severity findings are visible rather than only summarized.

### Expo minimatch compatibility review

The prior 10.2.6 exception is removed. The upstream Expo fingerprint source imports the named Minimatch class and MinimatchOptions type and uses the public pattern, negate and match members. The upstream minimatch 11.0.8 source retains the named class and these members:

- [Expo fingerprint path matcher](https://github.com/expo/expo/blob/main/packages/@expo/fingerprint/src/utils/Path.ts)
- [Expo fingerprint options](https://github.com/expo/expo/blob/main/packages/@expo/fingerprint/src/Options.ts)
- [minimatch 11.0.8 class implementation](https://github.com/isaacs/minimatch/blob/v11.0.8/src/index.ts)

PR #71 now explicitly overrides the @expo/fingerprint minimatch dependency to 11.0.8. This is a cross-major override beyond the package's declared 10.x range; the source API review is not a substitute for the repository's full mobile tests and build. The new dependency-resolution guard verifies the patched cross-spawn, minimatch, node-forge, terser and ws resolutions and rejects reintroduced glob.

The previous pnpm audit ignore for GHSA-g3hv-75wg-m249 and the dependency-review allowlist have both been removed. The security workflow now fails on all moderate-or-higher advisories and runs the new dependency-resolution guard. Exact-head quality/security checks after the generated lockfile commit still require a human-authored synchronization commit because the automation-authored lockfile commit produced action_required runs without jobs. No advisory or Dependabot alert is claimed resolved until fresh exact-head checks pass and an authorized administrator rechecks live Dependabot alerts.

## Newly published cross-spawn advisory — 2026-12-01

- **GHSA-ghv9-86vm-4v8m / CVE-2026-137199 (Critical, CVSS 9.2):** the
  GitHub-reviewed advisory published on 2026-12-01 identifies
  `cross-spawn` versions `>=7.0.0 <7.1.0` and versions before `6.0.7`
  as affected. The fixed versions are `7.1.0` and `6.0.7`, respectively.
- The previous PR #71 lockfile resolved `cross-spawn@7.0.6` through ESLint
  and Expo/React Native toolchain paths. The fresh 2026-12-01 pnpm audit
  therefore found a critical dependency path; it also found the existing
  main-branch `glob@14.0.2` path. PR #71's generated lockfile already
  removes the `glob` package, but its `cross-spawn` path required
  remediation.
- PR #71 adds the compatibility-scoped pnpm override
  `cross-spawn@^7.0.0 -> 7.1.0`. The registry-enabled
  [lockfile-refresh run 46611187946](https://github.com/virtuewise/VOLITION-VECTOR/actions/runs/46611187946)
  completed successfully with pinned `pnpm@12.18.0` and generated commit
  `41ebd405dafb6c37464c1223572009d03e8727b2`. Inspection of that generated
  lockfile confirms `cross-spawn@7.1.0`, no `cross-spawn@7.0.6`, and no
  package named `glob`; the Expo minimatch 10.2.6 exception remains
  unchanged. The lockfile was not hand-edited.
- **Status at this record update: package-tree remediation verified; full CI
  pending.** The PR checks created by the automation-authored lockfile commit
  returned `action_required` without jobs and could not be retried through
  the connected integration. A subsequent human-authored documentation
  update is triggering fresh pull-request workflows. Do not mark the advisory
  mitigated until frozen install, formatting, lint, typecheck, tests, build
  and security workflows pass on the exact updated PR head, and live
  Dependabot state is rechecked by an authorized administrator.
- Upstream evidence: [GitHub Advisory GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m),
  [cross-spawn 7.1.0 release](https://github.com/moxystudio/node-cross-spawn/releases/tag/v7.1.0).
  The patch release is compatible with the 7.x dependency ranges currently
  present in the workspace lockfile; any additional 6.x path must be
  inspected separately.

## Advisory status correction — 2026-11-19

The previous section below records the 18 November audit failure, but its
classification as an active high-severity finding is superseded by the
publisher's subsequent withdrawal.

- The [GitHub Advisory Database record](https://github.com/advisories/GHSA-fc5q-39xc-vjpf)
  now labels GHSA-fc5q-39xc-vjpf / CVE-2026-112366 **Withdrawn** and states
  that it was withdrawn on 2026-11-18. The page retains the original affected
  version range as historical metadata; it no longer presents the advisory as
  active.
- The upstream [picomatch PR #235](https://github.com/micromatch/picomatch/pull/235)
  was closed without merge on 2026-10-21. The maintainer's comment says not to
  use the disputed glob pattern and not to let untrusted users define regular
  expressions. A later contributor reported submitting a further dispute to
  the CVE Numbering Authorities on 2026-11-17; the GitHub advisory page now
  records withdrawal the following day.
- This is an **advisory withdrawal**, not a patched picomatch release. The
  lockfile still contains the same picomatch package versions; no version
  upgrade, vendor patch, override, or audit suppression is claimed.
- The pre-withdrawal failed runs remain historical evidence only. Fresh
  pinned pnpm 12.18.0 validation completed after the withdrawal:
  - PR #71 head `1c25865670ddfbc7fba0933890278a25f04ad1bd`: Quality gates
    [run 44485371439](https://github.com/virtuewise/VOLITION-VECTOR/actions/runs/44485371439)
    and Security scanning
    [run 44485371414](https://github.com/virtuewise/VOLITION-VECTOR/actions/runs/44485371414)
    both pass.
  - PR #77 head `9f13ac0b96560f133263d7469a8e10f47fdc2959`: Quality gates
    [run 44265783576](https://github.com/virtuewise/VOLITION-VECTOR/actions/runs/44265783576)
    and Security scanning
    [run 44265783628](https://github.com/virtuewise/VOLITION-VECTOR/actions/runs/44265783628)
    both pass.
- The withdrawn GHSA no longer blocks those audit gates. This does not
  establish that all repository advisories or live Dependabot alerts are
  resolved; the documented moderate Expo minimatch path remains a separate
  human-review item.

## Historical generated dependency tree (superseded by the 2026-12-02 lockfile)

The registry-enabled lockfile refresh completed with pinned
`pnpm@12.18.0` in [run 44056394907](https://github.com/virtuewise/VOLITION-VECTOR/actions/runs/44056394907).
That run regenerated the lockfile after the Expo SDK alignment and removal of
the unused glob override, then committed
`ed6aba1202e172911ff9dd252e4122ee28f71282`. It resolves:

- `vitest@4.1.12` and `@vitest/mocker@4.1.12`.
- `minimatch@11.0.8` for consumers on the 11.x API/range.
- `minimatch@10.2.6` for the Expo fingerprint package's declared 10.x
  compatibility range in the historical pre-2026-12-02 lockfile only.
- `@nestjs/cli@12.0.13` and `@nestjs/schematics@12.0.13`.
- `@typescript-eslint/parser@8.72.2` and
  `@typescript-eslint/typescript-estree@8.72.2`; the Next ESLint
  configuration also retains `typescript-estree@8.72.1`, which resolves
  minimatch 11.0.8 through the workspace override.
- `@eslint/config-array@0.23.5` resolves minimatch 11.0.8 despite declaring
  `^10.2.4`; this is an intentional major override described below.
- `@expo/fingerprint@0.21.10` no longer depends on glob. The historical
  lockfile retained `minimatch@10.2.6`; the 2026-12-02 PR #71 lockfile
  overrides that path to `minimatch@11.0.8`.
- The generated lockfile contains no package named `glob` at any version.
  It retains `fast-glob@3.3.1` and `is-glob@4.0.3`; these are distinct
  packages and are not the `glob` package covered by GHSA-3g3m or GHSA-5j98.
- `minimatch@3.1.5` remains in the historical pre-follow-up lockfile for
  three ESLint plugin paths. The 2026-12-02 PR #71 follow-up adds the
  `^3.1.2 -> 4.2.5` override; the generated lockfile and compatibility
  checks are still pending.
- `picomatch@2.3.2` and `picomatch@4.0.7` remain in the lockfile. The
  advisory was subsequently withdrawn; this is not a package patch or a
  claim that the resolved versions changed.

The Expo SDK 58.0.24 patch updated the SDK 58 package set, including
`@expo/fingerprint@0.21.10`. Its changelog records that this fingerprint
release drops the glob dependency and updates minimatch to `^10.2.6`.
The SDK 58 bundled native module manifest specifies React Native 0.88.1 and
Expo Router ~58.0.31. The mobile app now uses those compatible versions.

Before this update, the security workflow's recursive and production-only
`pnpm why` report showed the older `@expo/fingerprint@0.21.9` glob 13
path under `expo@58.0.23` and
`@volition/mobile@0.1.0 (dependencies)`. That glob path has been removed
from the regenerated lockfile. The historical lockfile showed `@expo/fingerprint@0.21.10` depending on
minimatch 10.2.6. The 2026-12-02 generated PR #71 lockfile resolves that
path to minimatch 11.0.8.

Expo's maintainer states that this fingerprint code is build-time tooling,
not shipped in production app bundles, and not a vulnerability in Expo apps.
The upstream issue reporter also recorded an iOS export inspection with no
glob, minimatch, `@expo/config-plugins` or `@expo/config` sources in the
production bundle. This repository has not independently produced and
inspected its own production iOS bundle. Do not claim the package-manager
dependency path is absent or that the remaining advisory is resolved.

## Compatibility review

- The root uses Node 26 and TypeScript 6.0.2. `@typescript-eslint/parser`
  8.72.2 supports TypeScript below 6.1 and its `typescript-estree` package
  uses minimatch `^11.0.1`.
- Nest CLI and schematics 12.0.13 are compatible with the workspace's Node 26
  and TypeScript 6.0.2; the CLI declares minimatch 11.0.5, which the 11.0.8
  override satisfies.
- `@eslint/config-array@0.23.5` still declares minimatch `^10.2.4`.
  The workspace override intentionally supplies 11.0.8. Upstream ESLint
  compatibility investigation reports that this consumer uses
  `new Minimatch(...)` and `.match(...)`, which remain in 11.x, and reports
  equivalent lint results with 10.2.6 and 11.0.3. This remains a major
  override outside the declared semver range; full lint, typecheck, tests
  and build gates are required evidence, not a substitute for an upstream
  range update.
- Expo SDK 58.0.25 uses `@expo/fingerprint@0.21.10`. The upstream fingerprint
  source reviewed here imports the named Minimatch class/type and uses the
  public pattern, negate and match members retained in minimatch 11.0.8.
  PR #71 applies a scoped 11.0.8 override; the actual mobile tests and build
  must pass before this cross-major override is accepted.

## Current advisory dispositions

### Vitest and @vitest/mocker

- **GHSA-82fw-gwwq-j7x9:** the original redirect-mock path traversal advisory
  lists 4.1.11 as patched; 4.1.12 is outside its affected range.
- **GHSA-xp26-3454-mjgp:** the Windows backslash traversal bypass affects
  `@vitest/mocker` 4.1.11 and lists 4.1.12 as patched.
- **GHSA-qxg6-89mg-rqv8:** the manual-mock code-injection advisory affects
  versions before 4.1.12 and lists 4.1.12 as patched.
- **GHSA-p458-7748-mcp3:** the `server.fs.deny` issue affects Vitest 5
  prereleases before 5.0.5, `@vitest/browser`/`@vitest/ui` 5 prereleases
  before 5.0.5, and vite-plus before 1.3.0. The advisory explicitly says
  Vitest 4 and earlier are unaffected; the workspace resolves Vitest 4.1.12.

### glob

- **GHSA-3g3m-2fjr-6pw4 (Moderate):** affected versions include glob 9.0.0
  through 14.0.1; 14.0.2 and later are patched. The prior Expo SDK 58
  fingerprint glob 13 path has been removed by the SDK 58.0.24 package
  updates. The regenerated lockfile contains no glob 9.x or later package,
  and this advisory is no longer in the pnpm audit ignore list. Live
  Dependabot alert status remains unverified.
- **GHSA-5j98-mcp5-4vw2:** the command-injection advisory affects glob 10.2.0
  through 10.4.5 and 11.0.0 through 11.0.3. The regenerated lockfile has no
  glob package in either affected range.

### minimatch

- **GHSA-23c5-xmqv-rm74 (High):** minimatch 10.x before 10.2.3 is affected;
  10.2.3 is patched. The retained Expo version 10.2.6 is outside the affected
  range. 11.0.8 is also outside the affected range.
- **GHSA-7r86-cg39-jmmj (High):** minimatch 10.x before 10.2.3 is affected;
  10.2.3 is patched. The retained Expo version 10.2.6 is outside the affected
  range.
- **GHSA-3ppc-4f35-3m26 (High):** minimatch 10.x before 10.2.1 is affected;
  10.2.1 is patched. The retained Expo version 10.2.6 is outside the affected
  range.
- **GHSA-g3hv-75wg-m249 (Moderate):** the prior lockfile's minimatch 10.2.6
  path was the reason for the temporary audit exception. PR #71 now resolves
  the Expo fingerprint path to minimatch 11.0.8, which is outside the affected
  range. The pnpm audit ignore and dependency-review allowlist have been
  removed. Disposition: **package-tree remediation proposed; exact-head
  security validation pending**.
- **GHSA-cf2h-pxjq-68xw:** the affected 11.x range ends at 11.0.6; 11.0.7 is
  patched. The 11.0.8 resolution is outside the affected range.
- **GHSA-c859-jr93-m5j4:** the affected 11.x range ends at 11.0.7; 11.0.8 is
  listed as patched.
- **GHSA-hqmv-qgp3-jx75:** the current official advisory page (published
  2026-11-11) lists affected versions `>=11.0.3, <=11.0.7` and patched
  version 11.0.8. The 11.0.8 resolution is outside that affected range. The
  advisory description's final impact paragraph still says no patched
  version is available, contradicting its own range and patched-version
  fields. Disposition: package-version exposure is **mitigated by 11.0.8**;
  retain the stale prose discrepancy as an upstream documentation issue.
  Do not infer that a live Dependabot alert has been dismissed.

### picomatch — withdrawn advisory (2026-11-18)

- **GHSA-fc5q-39xc-vjpf / CVE-2026-112366:** the GitHub Advisory Database
  now labels this record **Withdrawn** and records 2026-11-18 as the
  withdrawal date. The former affected-version metadata is historical and
  must not be presented as a currently active advisory.
- The lockfile still resolves `picomatch@2.3.2` and `picomatch@4.0.7`.
  Neither package version was upgraded or patched by this disposition.
- The historical production-only `pnpm why picomatch` report found both
  versions under the mobile workspace dependency graph through Expo/Metro
  paths. That graph evidence does not establish that picomatch code is
  included in a generated application bundle or invoked with
  attacker-controlled patterns.
- No bundle export/inspection is claimed. Do not describe the package path
  as patched, absent, or independently proven harmless.
- Disposition: **withdrawn advisory; no active high-severity finding remains
  for this GHSA**. Issue #78 was closed as not planned because the publisher
  withdrew the advisory. Reopen assessment only if a new active advisory or
  distinct vulnerability is published. Do not add an audit ignore or vendor
  an unmerged patch for this withdrawn record.

## Audit and dependency-review allowlists

No pnpm audit ignore or dependency-review GHSA allowlist is configured in the
current PR #71 branch. The former GHSA-g3hv-75wg-m249 exception was removed
when the Expo fingerprint minimatch path was overridden to 11.0.8. The exact
generated lockfile and security workflow must pass before the remediation is
accepted. Live Dependabot alerts remain unverified.

## Lockfile regeneration and required checks

The lockfile must be generated by
`.github/workflows/pnpm-lock-refresh.yml` on a registry-enabled GitHub-hosted
runner with pinned `pnpm@12.18.0`, using
`pnpm install --lockfile-only --ignore-scripts`. It must not be hand-edited.

The refreshed head must pass frozen installation, formatting, lint, strict
typecheck, tests, build, dependency review with no GHSA allowlist, pnpm audit with no ignored advisory, secret scanning, CodeQL and PostgreSQL tenant integration where applicable. The withdrawn picomatch advisory does not block the current audit. No pnpm audit ignore or dependency-review GHSA allowlist is configured. The
Expo fingerprint path is overridden to minimatch 11.0.8; the three ESLint
plugin paths are being moved from 3.1.5 to 4.2.5. Both resolutions require
fresh exact-head audit and full compatibility validation. Live Dependabot
alerts remain unverified.

## Alert visibility limitation

The connected GitHub integration does not expose the repository's
Dependabot-alert or dependency-graph/SBOM endpoints. This record documents
the package tree and public advisory dispositions only. A repository
administrator must recheck live Dependabot alerts after lockfile refresh and
after merge. No alert is marked dismissed or resolved by this document.

## Upstream references

- https://github.com/isaacs/minimatch/security/advisories/GHSA-23c5-xmqv-rm74
- https://github.com/isaacs/minimatch/security/advisories/GHSA-7r86-cg39-jmmj
- https://github.com/isaacs/minimatch/security/advisories/GHSA-3ppc-4f35-3m26
- https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249
- https://github.com/isaacs/node-glob/security/advisories/GHSA-3g3m-2fjr-6pw4
- https://github.com/micromatch/picomatch/security/advisories/GHSA-fc5q-39xc-vjpf
- https://github.com/expo/expo/issues/52735
- https://github.com/expo/expo/tree/sdk-58/packages/%40expo/fingerprint
- https://github.com/eslint/eslint/issues/21463
- https://github.com/typescript-eslint/typescript-eslint/issues/13125
