#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { extractTree, extractStoryTree, extractImports, getHelpText } from "../src/index.js";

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
const isImports = args.includes("--imports");
const outIdx = args.indexOf("--out");
const outFile = outIdx !== -1 ? args[outIdx + 1] : null;
const targetArg = args.find((arg, i) => !arg.startsWith("-") && (outIdx === -1 || i !== outIdx + 1));
const targetDir = path.resolve(targetArg ?? process.cwd());

if (!fs.existsSync(targetDir)) {
  console.error(`Error: Directory not found: ${targetDir}`);
  console.error(`Run "extract-tree --help" for usage.`);
  process.exit(1);
}

const tree = isImports
  ? extractImports(targetDir)
  : isStory
    ? extractStoryTree(targetDir)
    : extractTree(targetDir);
const json = JSON.stringify(tree, null, 2);

if (outFile) {
  const label = isImports ? "imports.json" : isStory ? "tree-story.json" : "tree.json";
  fs.writeFileSync(path.resolve(outFile), `${json}\n`, "utf8");
  console.log(`Wrote ${label} -> ${path.resolve(outFile)}`);
} else {
  console.log(json);
}
