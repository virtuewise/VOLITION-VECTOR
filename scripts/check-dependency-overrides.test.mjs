import { describe, expect, it } from "vitest";
import { assertPatchedDependencyResolutions } from "./check-dependency-overrides.mjs";

const safeLockfile = `lockfileVersion: '9.0'

packages:
  cross-spawn@7.1.1:
    resolution: {}
  semver@6.3.2:
    resolution: {}
  semver@7.8.6:
    resolution: {}
  vite@7.3.8:
    resolution: {}
  minimatch@11.0.27:
    resolution: {}
  minimatch@4.2.5:
    resolution: {}
  node-forge@1.4.4:
    resolution: {}
  terser@5.51.3:
    resolution: {}
  ws@7.5.14:
    resolution: {}
  ws@8.23.0:
    resolution: {}

snapshots:
  '@expo/fingerprint@0.21.10(peer@1.0.0)':
    dependencies:
      minimatch: 11.0.27
  eslint@10.14.0:
    dependencies:
      minimatch: 11.0.27
  eslint-plugin-import@2.32.0:
    dependencies:
      minimatch: 4.2.5
  eslint-plugin-jsx-a11y@6.10.2:
    dependencies:
      minimatch: 4.2.5
  eslint-plugin-react@7.37.5:
    dependencies:
      minimatch: 4.2.5
`;

describe("patched dependency resolution guard", () => {
  it("accepts the exact reviewed patch-level resolutions", () => {
    expect(assertPatchedDependencyResolutions(safeLockfile)).toMatchObject({
      crossSpawn: ["7.1.1"],
      minimatch: ["11.0.27", "4.2.5"],
      nodeForge: ["1.4.4"],
      terser: ["5.51.3"],
      ws: ["7.5.14", "8.23.0"],
      expoFingerprintSnapshots: 1,
      legacyEslintSnapshots: 3,
    });
  });

  it("checks an Expo fingerprint minimatch optional dependency", () => {
    const lockfile = safeLockfile.replace(
      "    dependencies:\n      minimatch: 11.0.27",
      "    optionalDependencies:\n      minimatch: 11.0.27",
    );
    expect(assertPatchedDependencyResolutions(lockfile)).toMatchObject({
      expoFingerprintSnapshots: 1,
      minimatch: ["11.0.27", "4.2.5"],
    });
  });

  it("rejects an Expo fingerprint minimatch 10.x resolution", () => {
    const lockfile = safeLockfile
      .replace("minimatch@11.0.27:", "minimatch@10.2.6:")
      .replace("minimatch: 11.0.27", "minimatch: 10.2.6");
    expect(() => assertPatchedDependencyResolutions(lockfile)).toThrow(
      /minimatch lockfile versions differ/i,
    );
  });

  it("rejects an affected minimatch 11.0.22 resolution", () => {
    const lockfile = safeLockfile.replaceAll("11.0.27", "11.0.22");
    expect(() => assertPatchedDependencyResolutions(lockfile)).toThrow(
      /minimatch lockfile versions differ/i,
    );
  });


  it("rejects minimatch 11.0.24 before the GHSA-p9q2 fix", () => {
    const lockfile = safeLockfile.replaceAll("11.0.27", "11.0.24");
    expect(() => assertPatchedDependencyResolutions(lockfile)).toThrow(
      /minimatch lockfile versions differ/i,
    );
  });

  it("rejects an affected minimatch 3.1.5 resolution", () => {
    const oldMinimatch = safeLockfile.replaceAll("4.2.5", "3.1.5");
    expect(() => assertPatchedDependencyResolutions(oldMinimatch)).toThrow(
      /minimatch lockfile versions differ/i,
    );
  });

  it("rejects an unpatched node-forge resolution", () => {
    const oldNodeForge = safeLockfile.replace(
      "node-forge@1.4.4:",
      "node-forge@1.4.3:",
    );
    expect(() => assertPatchedDependencyResolutions(oldNodeForge)).toThrow(
      /node-forge lockfile versions differ/i,
    );
  });

  it("rejects unpatched terser and ws resolutions", () => {
    const oldTerser = safeLockfile.replaceAll("5.51.3", "5.51.2");
    const oldWs = safeLockfile
      .replace("ws@8.23.0:", "ws@8.22.1:")
      .replace("ws: 8.23.0", "ws: 8.22.1");

    expect(() => assertPatchedDependencyResolutions(oldTerser)).toThrow(
      /terser lockfile versions differ/i,
    );
    expect(() => assertPatchedDependencyResolutions(oldWs)).toThrow(
      /ws lockfile versions differ/i,
    );
  });

  it("rejects an unpatched cross-spawn and reintroduced glob package", () => {
    const oldCrossSpawn = safeLockfile.replaceAll("7.1.1", "7.0.6");
    const withGlob = safeLockfile.replace(
      "  minimatch@11.0.27:",
      "  glob@14.0.2:\n    resolution: {}\n  minimatch@11.0.27:",
    );

    expect(() => assertPatchedDependencyResolutions(oldCrossSpawn)).toThrow(
      /cross-spawn lockfile versions differ/i,
    );
    expect(() => assertPatchedDependencyResolutions(withGlob)).toThrow(
      /must not contain glob/i,
    );
  });

  it("fails closed when the lockfile has no snapshots section", () => {
    expect(() =>
      assertPatchedDependencyResolutions(
        safeLockfile.slice(0, safeLockfile.indexOf("snapshots:")),
      ),
    ).toThrow(/missing the snapshots section/i);
  });
});
