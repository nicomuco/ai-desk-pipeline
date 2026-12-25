import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { CoupangAffiliateAdapter } from "../cli/adapters/affiliate/coupang.ts";
import { checkSingleUrl, runLinksCommand } from "../cli/commands/links.ts";
import { loadLinks, saveLinks } from "../cli/lib/store.ts";

function withTempWorkspace(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-desk-links-cmd-"));
  saveLinks({ links: [] }, dir);
  return fn(dir).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}

test("checkSingleUrl handles 200, HEAD 405 -> GET fallback, 302 redirect, and 404", async () => {
  const server = http.createServer((req, res) => {
    if (req.url === "/ok") {
      res.writeHead(200);
      res.end("ok");
      return;
    }
    if (req.url === "/no-head") {
      if (req.method === "HEAD") {
        res.writeHead(405);
        res.end();
        return;
      }
      res.writeHead(200);
      res.end("get-ok");
      return;
    }
    if (req.url === "/redir") {
      res.writeHead(302, { Location: "/ok" });
      res.end();
      return;
    }
    res.writeHead(404);
    res.end("not found");
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}`;

  try {
    const okRes = await checkSingleUrl(`${base}/ok`, 3000);
    assert.equal(okRes.ok, true);
    assert.equal(okRes.status, 200);

    const fallbackRes = await checkSingleUrl(`${base}/no-head`, 3000);
    assert.equal(fallbackRes.ok, true);
    assert.equal(fallbackRes.status, 200);

    const redirRes = await checkSingleUrl(`${base}/redir`, 3000);
    assert.equal(redirRes.ok, true);
    assert.equal(redirRes.status, 200);
    assert.equal(redirRes.redirectedTo, `${base}/ok`);

    const notFoundRes = await checkSingleUrl(`${base}/missing`, 3000);
    assert.equal(notFoundRes.ok, false);
    assert.equal(notFoundRes.status, 404);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});

test("runLinksCommand add persists link, rejects duplicate id, and list exits 0", async () => {
  await withTempWorkspace(async (dir) => {
    const addCode = await runLinksCommand(
      [
        "add",
        "--id",
        "notion-test",
        "--name",
        "Notion Test",
        "--category",
        "saas",
        "--official-url",
        "https://www.notion.com/",
      ],
      dir
    );
    assert.equal(addCode, 0);

    const loaded = loadLinks(dir);
    assert.equal(loaded.links.length, 1);
    assert.equal(loaded.links[0].status, "pending_affiliate");
    assert.equal(loaded.links[0].disclosure_type, "saas");

    const dupCode = await runLinksCommand(
      [
        "add",
        "--id",
        "notion-test",
        "--name",
        "Dup",
        "--category",
        "saas",
        "--official-url",
        "https://www.notion.com/",
      ],
      dir
    );
    assert.equal(dupCode, 1);

    const invalidUrlCode = await runLinksCommand(
      [
        "add",
        "--id",
        "bad-url",
        "--name",
        "Bad",
        "--category",
        "saas",
        "--official-url",
        "not-a-url",
      ],
      dir
    );
    assert.equal(invalidUrlCode, 1);

    const listCode = await runLinksCommand(["list"], dir);
    assert.equal(listCode, 0);
  });
});

test("CoupangAffiliateAdapter throws final approval notice", async () => {
  const adapter = new CoupangAffiliateAdapter();
  await assert.rejects(() => adapter.searchProducts("키보드"), /15만 원/);
});
