/**
 * Copy the browser tools used by the module into the source tree.
 * @module
 */

import fs from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { PROJECT_ROOT, isMain, reportError } from "./config.js";

/** Folder that receives the vendored files, relative to the project root. */
export const VENDOR_DIRECTORY = path.join("src", "scripts", "chat-media", "tools");

/**
 * Libraries copied verbatim from `node_modules` into the source tree.
 *
 * Every entry publishes a folder under the vendor directory and lists the files
 * copied into it, so the build and the runtime address one stable location per tool.
 */
export const VENDORED_LIBRARIES = Object.freeze([
  {
    package: "mediabunny",
    directory: "mediabunny",
    files: [
      { from: path.join("dist", "bundles", "mediabunny.min.mjs"), to: "mediabunny.min.js" },
      { from: "LICENSE", to: "mediabunny.LICENSE" },
    ],
  },
  {
    package: "@jsquash/webp",
    directory: "jsquash",
    files: [
      { from: path.join("codec", "enc", "webp_enc.js"), to: path.join("codec", "enc", "webp_enc.js") },
      { from: path.join("codec", "enc", "webp_enc.wasm"), to: path.join("codec", "enc", "webp_enc.wasm") },
      { from: "meta.js", to: "meta.js" },
      { from: "LICENSE", to: "jsquash.LICENSE" },
      { from: path.join("codec", "LICENSE.codec.md"), to: "webp.LICENSE" },
    ],
  },
]);

/**
 * Read the version declared in `package.json` for one dependency.
 * @param {string} packageName
 * @param {string} projectRoot
 * @returns {Promise<string>}
 */
async function readDeclaredVersion(packageName, projectRoot) {
  const file = path.join(projectRoot, "package.json");
  const pkg = JSON.parse(await fs.readFile(file, "utf8"));
  const version = pkg.dependencies?.[packageName] ?? pkg.devDependencies?.[packageName];
  if (!version) throw new Error(`Declare ${packageName} in package.json before vendoring it.`);
  return version;
}

/**
 * Read the version installed in `node_modules` for one dependency.
 * @param {string} packageName
 * @param {string} projectRoot
 * @returns {Promise<string>}
 */
async function readInstalledVersion(packageName, projectRoot) {
  const file = path.join(projectRoot, "node_modules", packageName, "package.json");
  try {
    return JSON.parse(await fs.readFile(file, "utf8")).version;
  } catch (error) {
    throw new Error(`Install ${packageName} before vendoring it: ${error.message}`, { cause: error });
  }
}

/**
 * Read a file, returning `null` when it does not exist yet.
 * @param {string} file
 * @returns {Promise<Buffer | null>}
 */
async function readOptional(file) {
  try {
    return await fs.readFile(file);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/**
 * Copy one file into the vendor directory, or only compare it in check mode.
 * @param {{source: string, destination: string, check: boolean, label: string}} options
 * @returns {Promise<boolean>} Whether the published copy changed.
 */
async function vendorFile({ source, destination, check, label }) {
  const expected = await fs.readFile(source);
  const current = await readOptional(destination);
  const changed = !current || !current.equals(expected);
  if (!changed) return false;
  if (check) throw new Error(`The vendored ${label} is stale. Run npm run tools:update.`);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, expected);
  return true;
}

/**
 * Synchronize every vendored library with its installed package.
 * @param {{projectRoot?: string, check?: boolean}} [options]
 * @returns {Promise<{file: string, version: string, bytes: number, changed: boolean}[]>}
 */
export async function syncVendoredLibraries({ projectRoot = PROJECT_ROOT, check = false } = {}) {
  const results = [];
  for (const library of VENDORED_LIBRARIES) {
    const declared = await readDeclaredVersion(library.package, projectRoot);
    const installed = await readInstalledVersion(library.package, projectRoot);
    if (declared !== installed) {
      throw new Error(
        `package.json pins ${library.package}@${declared} but node_modules has ${installed}. Run npm install first.`,
      );
    }

    const packageRoot = path.join(projectRoot, "node_modules", library.package);
    const libraryRoot = path.join(projectRoot, VENDOR_DIRECTORY, library.directory);
    for (const file of library.files) {
      const destination = path.join(libraryRoot, file.to);
      const changed = await vendorFile({
        source: path.join(packageRoot, file.from),
        destination,
        check,
        label: path.join(library.directory, file.to),
      });
      const stats = await fs.stat(destination);
      results.push({ file: path.relative(projectRoot, destination), version: installed, bytes: stats.size, changed });
    }
  }
  return results;
}

/**
 * Run the command with its parsed CLI options.
 */
async function main() {
  const { values } = parseArgs({ options: { check: { type: "boolean", default: false } } });
  const results = await syncVendoredLibraries({ check: values.check });
  for (const result of results) {
    const kilobytes = (result.bytes / 1024).toFixed(1);
    console.log(
      `${values.check ? "verified" : result.changed ? "updated " : "current "} ${result.file} (${result.version}, ${kilobytes} kB)`,
    );
  }
}

if (isMain(import.meta.url)) void main().catch(reportError);
