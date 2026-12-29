# extract-tree

[![npm version](https://img.shields.io/npm/v/extract-tree.svg)](https://www.npmjs.com/package/extract-tree)
[![GitHub Pages](https://img.shields.io/badge/docs-GitHub%20Pages-2563eb)](https://keshavsoft.github.io/extract-tree/)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-16a34a)](./package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-slate)](./package.json)

Folder/file scanner that extracts **`tree.json`**, mapped **story trees**, **recursive import graphs**, and **mounted HTTP route trees** from disk — powered by [`json-traversal-core`](https://www.npmjs.com/package/json-traversal-core), [`json-api-builder-input`](https://www.npmjs.com/package/json-api-builder-input), and [`ast-knowledge`](https://www.npmjs.com/package/ast-knowledge).

## Links

- **Docs (GitHub Pages):** [https://keshavsoft.github.io/extract-tree/](https://keshavsoft.github.io/extract-tree/) · [Local HTML](./docs/index.html)
- **npm:** [https://www.npmjs.com/package/extract-tree](https://www.npmjs.com/package/extract-tree)
- **GitHub:** [https://github.com/keshavsoft/extract-tree](https://github.com/keshavsoft/extract-tree)

## CLI Usage (`npx`)

```bash
npx extract-tree                                   # mapped tree.json of cwd
npx extract-tree ./my-app --no-map                 # pure tree.json (files = null)
npx extract-tree ./my-app --story                  # pruned mapped story tree
npx extract-tree ./my-app --live-story             # story tree reachable from app.js
npx extract-tree ./my-app --imports                # npm + relative imports & routeCalls
npx extract-tree ./my-app --graph                  # recursive import graph + routeTree
npx extract-tree ./my-app --graph --entry http/v3/app.js --out graph.json
```

## Programmatic Usage (`src/v7/` · `1.7.1`)

```js
import extractTree, {
  extractStoryTree,
  extractLiveStoryTree,
  extractImports,
  extractImportGraph,
  traverseTree
} from "extract-tree";

const graph = extractImportGraph("./my-app", "app.js");
console.log(graph.files, graph.npm, graph.routeTree);
```

## Version Story (`v3` → `v7`)

| Version | Path | What changed |
|---|---|---|
| `v1`–`v2` | `archive/src/` | Initial pure `tree.json` scanner + `json-traversal-core` traversal. |
| `v3`–`v5` | `src/v3/`–`v5/` | Added `json-api-builder-input` role mapping, `--story` pruning, and default `public` ignore. |
| `v6` | `src/v6/` | Added single-file `--imports` via `ast-knowledge`. |
| **`v7 (latest)`** | `src/v7/` | Comment-safe import/route parsing, both `npm` and `relative` imports, recursive `--graph` + `routeTree`, `--live-story`, `--entry`, and `--no-map`. |

## License

MIT © [KeshavSoft](https://github.com/keshavsoft)
