# extract-tree

Zero-dependency folder and file scanner that extracts a pure **`tree.json`** representation from disk (folders = objects, files = `null`).

## CLI Usage (`npx`)

```bash
npx extract-tree                  # print tree.json of current directory
npx extract-tree ./my-app         # scan a specific folder
npx extract-tree ./my-app --out tree.json
```

## Programmatic Usage

```js
import extractTree from "extract-tree";

const tree = extractTree(process.cwd());
console.log(tree);
```

## Default Ignored Entries

- `node_modules`
- `.git`
- `.DS_Store`
- `Thumbs.db`

Override with `extractTree(dir, { ignore: ["node_modules", "dist"] })`.

## License

MIT © [KeshavSoft](https://github.com/keshavsoft)
# extract-tree
