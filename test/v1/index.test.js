import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import extractTree from "../../archive/src/v1/index.js";

test("extracts folders as objects and files as null, ignoring node_modules and .git", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "extract-tree-"));
  try {
    fs.mkdirSync(path.join(tmp, "api", "v1"), { recursive: true });
    fs.mkdirSync(path.join(tmp, "node_modules", "pkg"), { recursive: true });
    fs.mkdirSync(path.join(tmp, ".git"), { recursive: true });
    fs.writeFileSync(path.join(tmp, "app.js"), "");
    fs.writeFileSync(path.join(tmp, "api", "v1", "routes.js"), "");
    fs.writeFileSync(path.join(tmp, "node_modules", "pkg", "index.js"), "");

    const tree = extractTree(tmp);
    assert.deepEqual(tree, {
      api: { v1: { "routes.js": null } },
      "app.js": null
    });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
