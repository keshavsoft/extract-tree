import fs from "node:fs";
import path from "node:path";
import traverseJson from "json-traversal-core";
import input from "json-api-builder-input";
import analyzeAst from "ast-knowledge";

const DEFAULT_IGNORE = new Set(["node_modules", ".git", ".DS_Store", "Thumbs.db", "public"]);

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

function invertMappings(mappings = {}) {
  const byFile = Object.create(null);
  for (const [role, fileName] of Object.entries(mappings)) {
    byFile[fileName] = role;
  }
  return byFile;
}

/**
 * Annotates every file key in tree.json with its role from mappings (else null).
 */
export function mapTree(tree, mappings = input?.mappings ?? {}) {
  const byFile = invertMappings(mappings);

  function annotate(node) {
    const out = {};
    for (const [key, value] of Object.entries(node)) {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        out[key] = annotate(value);
      } else {
        out[key] = byFile[key] ?? null;
      }
    }
    return out;
  }

  return annotate(tree);
}

/**
 * Drops all null entries and empty folders from a mapped tree.json in memory.
 */
export function pruneTree(tree) {
  const out = {};
  for (const [key, value] of Object.entries(tree)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const pruned = pruneTree(value);
      if (Object.keys(pruned).length > 0) {
        out[key] = pruned;
      }
    } else if (value !== null && value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Recursively converts a directory into tree.json, mapping known filenames via json-api-builder-input.
 * Ignores node_modules, .git, .DS_Store, Thumbs.db, and public by default.
 */
export function extractTree(rootDir = process.cwd(), options = {}) {
  const resolved = path.resolve(rootDir);
  const ignore = options.ignore ? new Set(options.ignore) : DEFAULT_IGNORE;
  const rawTree = walk(resolved, ignore);
  if (options.map === false) return rawTree;
  return mapTree(rawTree, options.mappings ?? input?.mappings ?? {});
}

/**
 * Returns only files and folders that have a mapped story in json-api-builder-input.
 */
export function extractStoryTree(rootDir = process.cwd(), options = {}) {
  return pruneTree(extractTree(rootDir, { ...options, map: true }));
}

function parseImportDeclarations(sourceText) {
  const body = [];
  const importRegex = /^\s*import\s+([\s\S]*?)\s+from\s+["']([^"']+)["']\s*;?/gm;
  let match;

  while ((match = importRegex.exec(sourceText)) !== null) {
    const clause = match[1].trim();
    const source = match[2];
    const specifiers = [];

    if (clause.startsWith("{") && clause.endsWith("}")) {
      const inner = clause.slice(1, -1);
      for (const part of inner.split(",")) {
        const cleaned = part.trim();
        if (!cleaned) continue;
        const asParts = cleaned.split(/\s+as\s+/);
        const localName = (asParts[1] ?? asParts[0]).trim();
        if (localName) specifiers.push({ local: { name: localName } });
      }
    } else if (clause.startsWith("* as ")) {
      const localName = clause.slice(5).trim();
      if (localName) specifiers.push({ local: { name: localName } });
    } else if (clause) {
      specifiers.push({ local: { name: clause } });
    }

    body.push({
      type: "ImportDeclaration",
      source: { value: source },
      specifiers
    });
  }

  return { type: "Program", sourceType: "module", body };
}

/**
 * Extracts classified imports (npm vs relative) from entry file (default app.js) using ast-knowledge.
 */
export function extractImports(rootDir = process.cwd(), entryFile = "app.js") {
  const resolved = path.resolve(rootDir);
  const fullPath = path.join(resolved, entryFile);
  const sourceText = fs.readFileSync(fullPath, "utf8");
  const ast = parseImportDeclarations(sourceText);
  const knowledge = analyzeAst(ast);

  return {
    entry: entryFile,
    relative: knowledge.imports.classification.relative
  };
}

/**
 * Walks a tree.json using json-traversal-core.
 */
export function traverseTree(tree, onVisit) {
  return traverseJson(tree, onVisit);
}

/**
 * Returns CLI help text describing all v6 commands, flavours, and options.
 */
export function getHelpText() {
  return `extract-tree — Extract folder/file trees, story trees, and imports as JSON

Usage:
  extract-tree [dir] [options]
  extract-tree help | h | -h | -help | --help

Options:
  --story           Extract only mapped story files/folders (tree-story.json)
  --imports         Extract classified imports (npm vs relative) from app.js
  --out <file>      Write output JSON to a file (e.g. --out tree.json)
  h, help, -h,
  -help, --help     Show this help message
  -v, --version     Show the package version

Default ignored:
  node_modules, .git, .DS_Store, Thumbs.db, public

Examples:
  npx extract-tree                                   Print mapped tree.json of current directory
  npx extract-tree ./my-app --out tree.json          Save tree.json to disk
  npx extract-tree ./my-app --story                  Print pruned tree-story.json
  npx extract-tree ./my-app --imports                Print classified imports from app.js
  npx extract-tree ./my-app --imports --out imports.json
                                                     Save imports.json to disk
  npx extract-tree help                              Show this help (also: h, -h, -help, --help)
`;
}

export default extractTree;
