import fs from "node:fs";
import path from "node:path";
import traverseJson from "json-traversal-core";
import input from "json-api-builder-input";
import analyzeAst from "ast-knowledge";

const DEFAULT_IGNORE = new Set(["node_modules", ".git", ".DS_Store", "Thumbs.db", "public"]);
const RESOLVE_EXTENSIONS = [".js", ".mjs", ".cjs"];
const INDEX_FILES = ["index.js", "index.mjs", "index.cjs"];
const ROUTE_METHODS = ["route", "get", "post", "put", "delete", "patch", "use"];

function toPosix(relPath) {
  return relPath.split(path.sep).join("/");
}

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

function stripComments(sourceText) {
  const pattern = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g;
  return sourceText.replace(pattern, (match, stringLiteral) => {
    if (stringLiteral) return stringLiteral;
    return match.replace(/[^\r\n]/g, " ");
  });
}

function parseImportClause(clause) {
  const locals = [];
  const cleaned = clause.trim();
  if (!cleaned) return locals;

  const braceStart = cleaned.indexOf("{");
  const braceEnd = cleaned.indexOf("}");
  if (braceStart !== -1 && braceEnd > braceStart) {
    const before = cleaned.slice(0, braceStart).trim().replace(/,$/, "").trim();
    const inner = cleaned.slice(braceStart + 1, braceEnd);
    if (before) locals.push(...parseImportClause(before));

    for (const part of inner.split(",")) {
      const token = part.trim();
      if (!token) continue;
      const asParts = token.split(/\s+as\s+/);
      const localName = (asParts[1] ?? asParts[0]).trim();
      if (localName) locals.push(localName);
    }

    const after = cleaned.slice(braceEnd + 1).trim().replace(/^,/, "").trim();
    if (after) locals.push(...parseImportClause(after));
    return locals;
  }

  for (const part of cleaned.split(",")) {
    const token = part.trim();
    if (!token) continue;
    if (token.startsWith("*")) {
      const asMatch = token.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
      if (asMatch) locals.push(asMatch[1]);
    } else {
      locals.push(token);
    }
  }

  return locals;
}

function addImportNode(body, seenKeys, source, locals) {
  const key = `${source}::${locals.join(",")}`;
  if (seenKeys.has(key)) return;
  seenKeys.add(key);

  body.push({
    type: "ImportDeclaration",
    source: { value: source },
    specifiers: locals.map((name) => ({ local: { name } }))
  });
}

function parseSourceAst(sourceText) {
  const code = stripComments(sourceText);
  const body = [];
  const seenImports = new Set();

  // Static imports: import foo, { a as b } from "mod" / import * as ns from "mod"
  const staticImportRe = /(?:^|[\r\n;])\s*import\s+([\s\S]*?)\s+from\s+["']([^"']+)["']/g;
  let match;
  while ((match = staticImportRe.exec(code)) !== null) {
    addImportNode(body, seenImports, match[2], parseImportClause(match[1]));
  }

  // Side-effect imports: import "./setup.js"
  const sideEffectImportRe = /(?:^|[\r\n;])\s*import\s+["']([^"']+)["']/g;
  while ((match = sideEffectImportRe.exec(code)) !== null) {
    addImportNode(body, seenImports, match[1], []);
  }

  // Re-exports: export { a, b as c } from "./mod.js" / export * as ns from "./mod.js"
  const reExportRe = /(?:^|[\r\n;])\s*export\s+(\{[\s\S]*?\}|\*(?:\s+as\s+[A-Za-z_$][\w$]*)?)\s+from\s+["']([^"']+)["']/g;
  while ((match = reExportRe.exec(code)) !== null) {
    addImportNode(body, seenImports, match[2], parseImportClause(match[1]));
  }

  // Dynamic imports: import("./mod.js")
  const dynamicImportRe = /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g;
  while ((match = dynamicImportRe.exec(code)) !== null) {
    addImportNode(body, seenImports, match[1], []);
  }

  // Route calls matching ast-knowledge's extractRouteCalls shape: app.route("/api", apiRoutes)
  const routeMounts = [];
  const methodGroup = ROUTE_METHODS.join("|");
  const routeCallRe = new RegExp(
    `\\b([A-Za-z_$][\\w$]*)\\.(${methodGroup})\\s*\\(\\s*["']([^"']+)["'](?:\\s*,\\s*([^\\r\\n)]+))?`,
    "g"
  );
  while ((match = routeCallRe.exec(code)) !== null) {
    const objectName = match[1];
    const method = match[2];
    const routePath = match[3];
    const secondArg = (match[4] ?? "").trim();
    const targetIdentMatch = secondArg.match(/^([A-Za-z_$][\w$]*)/);

    body.push({
      type: "ExpressionStatement",
      expression: {
        type: "CallExpression",
        callee: {
          type: "MemberExpression",
          object: { name: objectName },
          property: { name: method }
        },
        arguments: [{ value: routePath }]
      }
    });

    routeMounts.push({
      object: objectName,
      method,
      path: routePath,
      target: targetIdentMatch ? targetIdentMatch[1] : null
    });
  }

  return {
    ast: { type: "Program", sourceType: "module", body },
    routeMounts
  };
}

function isFile(filePath) {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function resolveRelativeImport(fromAbsPath, specifier) {
  const base = path.resolve(path.dirname(fromAbsPath), specifier);
  if (isFile(base)) return base;

  for (const ext of RESOLVE_EXTENSIONS) {
    const candidate = `${base}${ext}`;
    if (isFile(candidate)) return candidate;
  }

  for (const indexFile of INDEX_FILES) {
    const candidate = path.join(base, indexFile);
    if (isFile(candidate)) return candidate;
  }

  return null;
}

function buildTreeFromPaths(relPaths) {
  const tree = {};
  for (const relPath of relPaths) {
    const parts = toPosix(relPath).split("/").filter(Boolean);
    let cursor = tree;
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      if (i === parts.length - 1) {
        cursor[part] = null;
      } else {
        if (!cursor[part] || typeof cursor[part] !== "object") {
          cursor[part] = {};
        }
        cursor = cursor[part];
      }
    }
  }
  return tree;
}

function joinRoutePath(prefix, segment) {
  const cleanPrefix = prefix === "/" ? "" : prefix.replace(/\/+$/, "");
  const cleanSeg = segment === "/" ? "" : segment.startsWith("/") ? segment : `/${segment}`;
  return `${cleanPrefix}${cleanSeg}` || "/";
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

/**
 * Extracts classified imports (both npm and relative) and route calls from an entry file using ast-knowledge.
 */
export function extractImports(rootDir = process.cwd(), entryFile = "app.js") {
  const resolved = path.resolve(rootDir);
  const fullPath = path.resolve(resolved, entryFile);
  const sourceText = fs.readFileSync(fullPath, "utf8");
  const { ast } = parseSourceAst(sourceText);
  const knowledge = analyzeAst(ast);

  return {
    entry: toPosix(path.relative(resolved, fullPath)),
    npm: knowledge.imports.classification.npm,
    relative: knowledge.imports.classification.relative,
    routeCalls: knowledge.routeCalls
  };
}

function buildRouteTree(entryRel, fileInfo, basePath = "/", activeStack = new Set()) {
  const info = fileInfo.get(entryRel);
  if (!info || activeStack.has(entryRel)) return [];

  const nextStack = new Set(activeStack);
  nextStack.add(entryRel);
  const nodes = [];

  for (const mount of info.routeMounts) {
    if (mount.method !== "route") continue;
    const fullPath = joinRoutePath(basePath, mount.path);
    const targetFile = mount.target ? info.localToFile.get(mount.target) ?? null : null;
    const node = {
      path: fullPath,
      mount: mount.path,
      file: targetFile
    };

    if (targetFile && fileInfo.has(targetFile)) {
      const children = buildRouteTree(targetFile, fileInfo, fullPath, nextStack);
      if (children.length > 0) node.children = children;
    }

    nodes.push(node);
  }

  return nodes;
}

/**
 * Recursively follows relative imports from entryFile (default app.js) and builds the live dependency
 * and mounted HTTP route graph using ast-knowledge.
 */
export function extractImportGraph(rootDir = process.cwd(), entryFile = "app.js") {
  const resolved = path.resolve(rootDir);
  const entryAbs = path.resolve(resolved, entryFile);
  const entryRel = toPosix(path.relative(resolved, entryAbs));

  const visited = new Set();
  const queue = [entryAbs];
  const npmSet = new Set();
  const edges = [];
  const missing = [];
  const fileInfo = new Map();

  while (queue.length > 0) {
    const currentAbs = queue.shift();
    const currentRel = toPosix(path.relative(resolved, currentAbs));
    if (visited.has(currentRel)) continue;
    visited.add(currentRel);

    const sourceText = fs.readFileSync(currentAbs, "utf8");
    const { ast, routeMounts } = parseSourceAst(sourceText);
    const knowledge = analyzeAst(ast);

    for (const item of knowledge.imports.classification.npm.items) {
      if (item.source) npmSet.add(item.source);
    }

    const localToFile = new Map();

    for (const item of knowledge.imports.classification.relative.items) {
      const targetAbs = resolveRelativeImport(currentAbs, item.source);
      if (!targetAbs) {
        missing.push({ from: currentRel, specifier: item.source });
        continue;
      }

      const targetRel = toPosix(path.relative(resolved, targetAbs));
      edges.push({
        from: currentRel,
        to: targetRel,
        specifier: item.source,
        locals: item.locals
      });

      for (const local of item.locals) {
        localToFile.set(local, targetRel);
      }

      if (!visited.has(targetRel)) {
        queue.push(targetAbs);
      }
    }

    fileInfo.set(currentRel, {
      routeCalls: knowledge.routeCalls,
      routeMounts,
      localToFile
    });
  }

  // Build mounted route tree starting from entry and any directly imported module that mounts routes.
  let routeTree = buildRouteTree(entryRel, fileInfo);
  if (routeTree.length === 0) {
    const roots = [];
    for (const edge of edges) {
      if (edge.from !== entryRel) continue;
      const subRoutes = buildRouteTree(edge.to, fileInfo);
      if (subRoutes.length > 0) {
        roots.push({ file: edge.to, routes: subRoutes });
      }
    }
    routeTree = roots;
  }

  const files = [...visited].sort((a, b) => a.localeCompare(b));
  const npm = [...npmSet].sort((a, b) => a.localeCompare(b));

  return {
    entry: entryRel,
    npm,
    files,
    edges,
    missing,
    routeTree
  };
}

/**
 * Returns only mapped story files/folders that are reachable from entryFile (default app.js).
 */
export function extractLiveStoryTree(rootDir = process.cwd(), options = {}) {
  const entryFile = options.entry ?? "app.js";
  const graph = extractImportGraph(rootDir, entryFile);
  const liveTree = buildTreeFromPaths(graph.files);
  return pruneTree(mapTree(liveTree, options.mappings ?? input?.mappings ?? {}));
}

/**
 * Walks a tree.json using json-traversal-core.
 */
export function traverseTree(tree, onVisit) {
  return traverseJson(tree, onVisit);
}

/**
 * Returns CLI help text describing all v7 commands, flavours, and options.
 */
export function getHelpText() {
  return `extract-tree — Extract folder/file trees, story trees, import graphs, and route trees as JSON

Usage:
  extract-tree [dir] [options]
  extract-tree help | h | -h | -help | --help

Options:
  --story           Extract only mapped story files/folders (tree-story.json)
  --live-story      Extract only mapped story files reachable from entry (live-story.json)
  --imports         Extract classified imports (npm and relative) from entry file
  --graph           Recursively follow relative imports and mounted routes (import-graph.json)
  --entry <file>    Entry file for --imports, --graph, or --live-story (default: app.js)
  --no-map          Keep files as null instead of mapping roles via json-api-builder-input
  --out <file>      Write output JSON to a file (e.g. --out tree.json)
  h, help, -h,
  -help, --help     Show this help message
  -v, --version     Show the package version

Default ignored:
  node_modules, .git, .DS_Store, Thumbs.db, public

Examples:
  npx extract-tree                                   Print mapped tree.json of current directory
  npx extract-tree ./my-app --no-map                 Print pure tree.json (files = null)
  npx extract-tree ./my-app --story                  Print pruned tree-story.json
  npx extract-tree ./my-app --live-story             Print mapped story tree reachable from app.js
  npx extract-tree ./my-app --imports                Print npm + relative imports from app.js
  npx extract-tree ./my-app --graph                  Print recursive import graph + routeTree
  npx extract-tree ./my-app --graph --entry src/server.js --out graph.json
  npx extract-tree help                              Show this help (also: h, -h, -help, --help)
`;
}

export default extractTree;
