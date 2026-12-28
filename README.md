# extract-tree

[![npm version](https://img.shields.io/npm/v/extract-tree.svg)](https://www.npmjs.com/package/extract-tree)
[![GitHub Pages](https://img.shields.io/badge/docs-GitHub%20Pages-2563eb)](https://keshavsoft.github.io/extract-tree/)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-16a34a)](./package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-slate)](./package.json)

Folder and file scanner that extracts a pure **`tree.json`** representation from disk (folders = objects, files = `null`), with built-in **`json-traversal-core`** traversal in `v2`.

## Links

- **Docs (GitHub Pages):** [https://keshavsoft.github.io/extract-tree/](https://keshavsoft.github.io/extract-tree/) · [Local HTML](./docs/index.html)
- **npm:** [https://www.npmjs.com/package/extract-tree](https://www.npmjs.com/package/extract-tree)
- **GitHub:** [https://github.com/keshavsoft/extract-tree](https://github.com/keshavsoft/extract-tree)
- **Dependency:** [`json-traversal-core`](https://www.npmjs.com/package/json-traversal-core)

## CLI Usage (`npx`)

```bash
npx extract-tree                          # print tree.json of current directory
npx extract-tree ./my-app                 # scan a specific folder
npx extract-tree ./my-app --out tree.json # save tree.json to disk
```

## Programmatic Usage

```js
import extractTree, { traverseTree } from "extract-tree";

const tree = extractTree(process.cwd());
console.log(tree);

// Walk the extracted tree.json using json-traversal-core
traverseTree(tree, (key, value, path) => {
  console.log(path, value === null ? "file" : "folder");
});
```

## Version Story (`v1` → `v2`)

| Version | Path | What changed |
|---|---|---|
| **v1** | `src/v1/` | Zero-dependency filesystem scanner (`fs.readdirSync`) returning pure `tree.json`. |
| **v2 (latest)** | `src/v2/` | Keeps `extractTree` and adds `traverseTree` powered by `json-traversal-core`. |

## Default Ignored Entries

- `node_modules`
- `.git`
- `.DS_Store`
- `Thumbs.db`

Override with `extractTree(dir, { ignore: ["node_modules", "dist"] })`.

## License

MIT © [KeshavSoft](https://github.com/keshavsoft)
# extract-tree
