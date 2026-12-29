#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import {
  extractTree,
  extractStoryTree,
  extractLiveStoryTree,
  extractImports,
  extractImportGraph,
  getHelpText
} from "../src/index.js";

const require = createRequire(import.meta.url);
const pkg = require("../package.json");

const HELP_ALIASES = new Set(["help", "h", "-h", "-help", "--help"]);
const args = process.argv.slice(2);

if (args.some((arg) => HELP_ALIASES.has(arg.toLowerCase()))) {
  console.log(getHelpText());
  process.exit(0);
}

if (args.includes("--version") || args.includes("-v")) {
  console.log(pkg.version);
  process.exit(0);
}

const isStory = args.includes("--story");
const isLiveStory = args.includes("--live-story");
const isImports = args.includes("--imports");
const isGraph = args.includes("--graph");
const noMap = args.includes("--no-map");

const outIdx = args.indexOf("--out");
const outFile = outIdx !== -1 ? args[outIdx + 1] : null;
const entryIdx = args.indexOf("--entry");
const entryFile = entryIdx !== -1 ? args[entryIdx + 1] : "app.js";

const valueIndices = new Set();
if (outIdx !== -1) valueIndices.add(outIdx + 1);
if (entryIdx !== -1) valueIndices.add(entryIdx + 1);

const targetArg = args.find((arg, i) => !arg.startsWith("-") && !valueIndices.has(i));
const targetDir = path.resolve(targetArg ?? process.cwd());

if (!fs.existsSync(targetDir)) {
  console.error(`Error: Directory not found: ${targetDir}`);
  console.error(`Run "extract-tree --help" for usage.`);
  process.exit(1);
}

let result;
let label = "tree.json";

if (isGraph) {
  result = extractImportGraph(targetDir, entryFile);
  label = "import-graph.json";
} else if (isLiveStory) {
  result = extractLiveStoryTree(targetDir, { entry: entryFile });
  label = "live-story.json";
} else if (isImports) {
  result = extractImports(targetDir, entryFile);
  label = "imports.json";
} else if (isStory) {
  result = extractStoryTree(targetDir);
  label = "tree-story.json";
} else {
  result = extractTree(targetDir, { map: !noMap });
}

const json = JSON.stringify(result, null, 2);

if (outFile) {
  fs.writeFileSync(path.resolve(outFile), `${json}\n`, "utf8");
  console.log(`Wrote ${label} -> ${path.resolve(outFile)}`);
} else {
  console.log(json);
}
