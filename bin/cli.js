#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { extractTree, extractStoryTree } from "../src/index.js";

const args = process.argv.slice(2);
const isStory = args.includes("--story");
const outIdx = args.indexOf("--out");
const outFile = outIdx !== -1 ? args[outIdx + 1] : null;
const targetArg = args.find((arg, i) => !arg.startsWith("-") && (outIdx === -1 || i !== outIdx + 1));
const targetDir = path.resolve(targetArg ?? process.cwd());

const tree = isStory ? extractStoryTree(targetDir) : extractTree(targetDir);
const json = JSON.stringify(tree, null, 2);

if (outFile) {
  fs.writeFileSync(path.resolve(outFile), `${json}\n`, "utf8");
  console.log(`Wrote ${isStory ? "tree-story.json" : "tree.json"} -> ${path.resolve(outFile)}`);
} else {
  console.log(json);
}
