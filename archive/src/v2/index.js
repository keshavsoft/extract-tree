import fs from "node:fs";
import path from "node:path";
import traverseJson from "json-traversal-core";

const DEFAULT_IGNORE = new Set(["node_modules", ".git", ".DS_Store", "Thumbs.db"]);

function walk(dirPath, ignore) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  const node = {};

  for (const entry of entries) {
    if (ignore.has(entry.name)) continue;
    const fullPath = path.join(dirPath, entry.name);

    if (entry.isDirectory()) {
      node[entry.name] = walk(fullPath, ignore);
    } else if (entry.isFile()) {
      node[entry.name] = null;
    }
  }

  return node;
}

/**
 * Recursively converts a directory into pure tree.json (folders = objects, files = null).
 */
export function extractTree(rootDir = process.cwd(), options = {}) {
  const resolved = path.resolve(rootDir);
  const ignore = options.ignore ? new Set(options.ignore) : DEFAULT_IGNORE;
  return walk(resolved, ignore);
}

/**
 * Walks an extracted tree.json using json-traversal-core.
 */
export function traverseTree(tree, onVisit) {
  return traverseJson(tree, onVisit);
}

export default extractTree;
