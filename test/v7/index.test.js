import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  extractTree,
  extractStoryTree,
  extractLiveStoryTree,
  extractImports,
  extractImportGraph
} from "../../src/index.js";

function makeFixture() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "extract-tree-v7-"));
  fs.mkdirSync(path.join(tmp, "http", "api", "v1"), { recursive: true });
  fs.mkdirSync(path.join(tmp, "http", "unused"), { recursive: true });

  fs.writeFileSync(
    path.join(tmp, "app.js"),
    [
      '// import fake from "./fake.js";',
      '/* import otherFake from "./other.js"; */',
      'import { serve } from "@hono/node-server";',
      'import createApp, { helper } from "./http/index.js";',
      'const url = "https://example.com"; // keep strings safe',
      'const lazy = () => import("./http/lazy.js");',
      'serve(createApp());'
    ].join("\n")
  );

  fs.writeFileSync(
    path.join(tmp, "http", "index.js"),
    [
      'import { Hono } from "hono";',
      'import apiRoutes from "./api/routes.js";',
      'export function helper() {}',
      'export default function createApp() {',
      '  const app = new Hono();',
      '  app.route("/api", apiRoutes);',
      '  return app;',
      '}'
    ].join("\n")
  );

  fs.writeFileSync(
    path.join(tmp, "http", "api", "routes.js"),
    [
      'import { Hono } from "hono";',
      'import v1Routes from "./v1/end-points.js";',
      'const app = new Hono();',
      'app.route("/v1", v1Routes);',
      'export default app;'
    ].join("\n")
  );

  fs.writeFileSync(
    path.join(tmp, "http", "api", "v1", "end-points.js"),
    [
      'import { Hono } from "hono";',
      'import { readFile } from "node:fs";',
      'const routes = new Hono();',
      'routes.get("/", (c) => c.text("ok"));',
      'export default routes;'
    ].join("\n")
  );

  fs.writeFileSync(path.join(tmp, "http", "lazy.js"), "export const ok = true;\n");
  fs.writeFileSync(path.join(tmp, "http", "unused", "routes.js"), "export default {};\n");
  return tmp;
}

test("extractImports returns both npm and relative imports and ignores comments", () => {
  const tmp = makeFixture();
  try {
    const result = extractImports(tmp, "app.js");
    assert.equal(result.entry, "app.js");
    assert.deepEqual(
      result.npm.items.map((i) => i.source),
      ["@hono/node-server"]
    );
    assert.deepEqual(
      result.relative.items.map((i) => i.source),
      ["./http/index.js", "./http/lazy.js"]
    );
    assert.deepEqual(result.relative.items[0].locals, ["createApp", "helper"]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("extractImportGraph walks multi-hop imports and builds mounted routeTree", () => {
  const tmp = makeFixture();
  try {
    const graph = extractImportGraph(tmp, "app.js");
    assert.equal(graph.entry, "app.js");
    assert.deepEqual(graph.npm, ["@hono/node-server", "hono", "node:fs"]);
    assert.deepEqual(graph.files, [
      "app.js",
      "http/api/routes.js",
      "http/api/v1/end-points.js",
      "http/index.js",
      "http/lazy.js"
    ]);
    assert.deepEqual(graph.missing, []);
    assert.deepEqual(graph.routeTree, [
      {
        file: "http/index.js",
        routes: [
          {
            path: "/api",
            mount: "/api",
            file: "http/api/routes.js",
            children: [
              {
                path: "/api/v1",
                mount: "/v1",
                file: "http/api/v1/end-points.js"
              }
            ]
          }
        ]
      }
    ]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("extractLiveStoryTree excludes unreferenced files that extractStoryTree includes", () => {
  const tmp = makeFixture();
  try {
    assert.deepEqual(extractTree(tmp, { map: false }).http.unused, { "routes.js": null });
    assert.deepEqual(extractStoryTree(tmp).http.unused, { "routes.js": "routes" });

    const live = extractLiveStoryTree(tmp);
    assert.deepEqual(live, {
      "app.js": "app",
      http: {
        api: {
          "routes.js": "routes",
          v1: {
            "end-points.js": "endpoints"
          }
        }
      }
    });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
