// @vitest-environment node

import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ViteDevServer } from "vite";
import { createServer } from "vite";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import config, { hxUiSources, renderHxUiSources } from "../vite.config";

describe("vite API proxy", () => {
  test("forwards backend routes from development and production preview", () => {
    const devProxy = config.server?.proxy;
    const previewProxy = config.preview?.proxy;

    // /api/v1 也要转发 WebSocket (订阅页的 /router/subscriptions/{id}/ws)
    const api = { target: "http://127.0.0.1:8000", ws: true };
    expect(devProxy?.["/api/v1"]).toEqual(api);
    expect(previewProxy?.["/api/v1"]).toEqual(api);
    expect(devProxy?.["/api/external"]).toBe("http://127.0.0.1:8000");
  });
});

describe("brand pages served by the SPA (dev server)", () => {
  let server: ViteDevServer;
  let baseUrl: string;

  beforeAll(async () => {
    // Boot a real dev server so react-router brand routes fall back to the
    // SPA shell exactly like production nginx does.
    server = await createServer({
      configFile: false,
      logLevel: "silent",
      root: ".",
      server: { port: 0, host: "127.0.0.1" },
    });
    await server.listen();
    const address = server.httpServer?.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  }, 30_000);

  afterAll(async () => {
    await server.close();
  });

  test("serves the SPA shell (no redirect) at every brand URL", async () => {
    const brandPaths = [
      "/",
      "/home",
      "/home/",
      "/home.html",
      "/privacy",
      "/privacy-policy",
      "/privacy.html",
      "/terms",
      "/terms-of-service",
      "/terms.html",
    ];
    for (const path of brandPaths) {
      const response = await fetch(`${baseUrl}${path}`);
      expect(response.status, path).toBe(200);
      expect(await response.text(), path).toContain('<div id="root"></div>');
    }
  });
});

describe("hx-ui-sources plugin", () => {
  const dist = "/x/node_modules/@hx/ui/dist/";
  const bundle = {
    "index.js": {
      type: "chunk",
      modules: {
        [`${dist}components/ui/button.js`]: { renderedLength: 10 },
        [`${dist}data/charts/gantt.js`]: { renderedLength: 0 },
        "/x/src/App.tsx": { renderedLength: 10 },
      },
    },
    "index.css": { type: "asset" },
  };
  const run = (file: string): string | null => {
    let failure: string | null = null;
    const ctx = {
      error: (message: string) => {
        failure = message;
      },
    };
    const hook = hxUiSources(file).generateBundle as (
      this: unknown,
      o: unknown,
      b: unknown,
    ) => void;
    hook.call(ctx, {}, bundle);
    return failure;
  };

  test("rewrites the list to the bundled @hx/ui modules and fails the build", () => {
    const file = join(mkdtempSync(join(tmpdir(), "hxui-")), "sources.css");
    writeFileSync(file, "");
    expect(run(file)).toMatch(/重写/);
    expect(readFileSync(file, "utf8")).toBe(renderHxUiSources(["components/ui/button.js"]));
  });

  test("passes when the list matches the bundle", () => {
    const file = join(mkdtempSync(join(tmpdir(), "hxui-")), "sources.css");
    writeFileSync(file, renderHxUiSources(["components/ui/button.js"]));
    expect(run(file)).toBeNull();
  });

  test("the committed list matches the @source lines index.css pulls in", () => {
    expect(readFileSync("src/index.css", "utf8")).toContain('@import "./hx-ui-sources.css";');
    expect(readFileSync("src/hx-ui-sources.css", "utf8")).toContain(
      '@source "../node_modules/@hx/ui/dist/components/ui/button.js";',
    );
  });
});
