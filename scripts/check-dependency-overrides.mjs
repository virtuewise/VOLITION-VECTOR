import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

function unquote(value) {
  return value.replace(/^['"]|['"]$/g, "");
}

function readSectionEntries(lockfile, sectionName) {
  const lines = lockfile.split("\n");
  const sectionIndex = lines.lastIndexOf(sectionName + ":");
  if (sectionIndex === -1) {
    throw new Error(
      "pnpm-lock.yaml is missing the " + sectionName + " section.",
    );
  }

  const entries = [];
  let current = null;

  for (let index = sectionIndex + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.length > 0 && !/^\s/.test(line)) break;

    const entryHeader = /^  (\S.*):$/.exec(line);
    if (entryHeader) {
      if (current) entries.push(current);
      current = { key: unquote(entryHeader[1]), lines: [] };
      continue;
    }

    if (current) current.lines.push(line);
  }

  if (current) entries.push(current);
  return entries;
}

function packageVersions(packages, packageName) {
  return packages
    .filter((entry) => entry.key.startsWith(packageName + "@"))
    .map((entry) => entry.key.slice(packageName.length + 1))
    .sort();
}

function snapshotDependency(entry, packageName) {
  let nestedSection = null;
  for (const line of entry.lines) {
    const sectionHeader = /^    ([A-Za-z][A-Za-z0-9_-]*):$/.exec(line);
    if (sectionHeader) {
      nestedSection = sectionHeader[1];
      continue;
    }

    // pnpm snapshots can record runtime dependencies in either section.
    // Inspect both so optional paths cannot bypass the advisory guard.
    if (
      nestedSection !== "dependencies" &&
      nestedSection !== "optionalDependencies"
    ) {
      continue;
    }
    const dependency = new RegExp(
      "^      " + packageName + ":\\s*([^\\s#]+)\\s*$",
    ).exec(line);
    if (dependency) return dependency[1];
  }
  return null;
}

function assertVersions(packages, packageName, expected) {
  const actual = packageVersions(packages, packageName);
  const sortedExpected = [...expected].sort();
  if (
    actual.length !== sortedExpected.length ||
    actual.some((version, index) => version !== sortedExpected[index])
  ) {
    throw new Error(
      packageName +
        " lockfile versions differ. Expected " +
        sortedExpected.join(", ") +
        "; found " +
        actual.join(", "),
    );
  }
  return actual;
}

export function assertPatchedDependencyResolutions(lockfile) {
  const packages = readSectionEntries(lockfile, "packages");
  const snapshots = readSectionEntries(lockfile, "snapshots");

  const globPackages = packageVersions(packages, "glob");
  if (globPackages.length > 0) {
    throw new Error(
      "The patched dependency tree must not contain glob; found " +
        globPackages.join(", "),
    );
  }

  const crossSpawn = assertVersions(packages, "cross-spawn", ["7.1.1"]);
  const minimatch = assertVersions(packages, "minimatch", ["11.0.22", "4.2.5"]);
  const vite = assertVersions(packages, "vite", ["7.3.8"]);
  const semver = assertVersions(packages, "semver", ["6.3.2", "7.8.6"]);
  const nodeForge = assertVersions(packages, "node-forge", ["1.4.4"]);
  const terser = assertVersions(packages, "terser", ["5.51.3"]);
  const ws = assertVersions(packages, "ws", ["7.5.14", "8.23.0"]);

  const expoFingerprintSnapshots = snapshots.filter((entry) =>
    entry.key.startsWith("@expo/fingerprint@"),
  );
  if (
    expoFingerprintSnapshots.length === 0 ||
    expoFingerprintSnapshots.some(
      (entry) => snapshotDependency(entry, "minimatch") !== "11.0.22",
    )
  ) {
    throw new Error(
      "Every @expo/fingerprint snapshot must resolve minimatch@11.0.22.",
    );
  }

  // These three plugins still declare minimatch ^3.1.2. The 4.2.5
  // override is intentionally cross-major and must stay guarded by exact
  // snapshot checks plus the repository's full lint/test/build gates.
  const legacyEslintSnapshots = snapshots.filter((entry) =>
    [
      "eslint-plugin-import@",
      "eslint-plugin-jsx-a11y@",
      "eslint-plugin-react@",
    ].some((prefix) => entry.key.startsWith(prefix)),
  );
  if (
    legacyEslintSnapshots.length !== 3 ||
    legacyEslintSnapshots.some(
      (entry) => snapshotDependency(entry, "minimatch") !== "4.2.5",
    )
  ) {
    throw new Error(
      "All three ESLint plugin snapshots must resolve minimatch@4.2.5.",
    );
  }

  return {
    crossSpawn,
    vite,
    semver,
    minimatch,
    nodeForge,
    terser,
    ws,
    expoFingerprintSnapshots: expoFingerprintSnapshots.length,
    legacyEslintSnapshots: legacyEslintSnapshots.length,
  };
}

const scriptPath = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  try {
    const lockfile = readFileSync(
      new URL("../pnpm-lock.yaml", import.meta.url),
      "utf8",
    );
    const result = assertPatchedDependencyResolutions(lockfile);
    console.log(
      "Patched dependency guard passed: " +
        "cross-spawn " +
        result.crossSpawn.join(", ") +
        "; vite " +
        result.vite.join(", ") +
        "; semver " +
        result.semver.join(", ") +
        "; minimatch " +
        result.minimatch.join(", ") +
        "; ESLint plugin snapshots " +
        result.legacyEslintSnapshots +
        "; node-forge " +
        result.nodeForge.join(", ") +
        "; terser " +
        result.terser.join(", ") +
        "; ws " +
        result.ws.join(", ") +
        "; Expo fingerprint snapshots " +
        result.expoFingerprintSnapshots,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
