import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  LinksFileSchema,
  loadLinks,
  loadYamlValidated,
  saveYamlAtomic,
} from "../cli/lib/store.ts";

function withTempDir(fn: (dir: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-desk-store-"));
  try {
    fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("loadLinks accepts pending_affiliate with empty affiliate_url", () => {
  withTempDir((dir) => {
    fs.mkdirSync(path.join(dir, "data"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "data", "links.yaml"),
      `links:
  - id: notion-plus
    name: Notion
    category: saas
    provider: manual
    status: pending_affiliate
    affiliate_url: ""
    official_url: "https://www.notion.com/"
    disclosure_type: saas
    price_note: "공식 페이지 기준"
    commission_note: ""
    last_checked_at: "2026-12-25"
`,
      "utf8"
    );

    const result = loadLinks(dir);
    assert.equal(result.links.length, 1);
    assert.equal(result.links[0].id, "notion-plus");
  });
});

test("loadLinks rejects active link with empty affiliate_url and names field", () => {
  withTempDir((dir) => {
    const filePath = path.join(dir, "data", "links.yaml");
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(
      filePath,
      `links:
  - id: bad-active
    name: Bad Link
    category: saas
    provider: manual
    status: active
    affiliate_url: ""
    official_url: "https://example.com/"
    disclosure_type: saas
    price_note: ""
    commission_note: ""
    last_checked_at: "2026-12-25"
`,
      "utf8"
    );

    assert.throws(
      () => loadLinks(dir),
      (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        return msg.includes("links.yaml") && msg.includes("affiliate_url");
      }
    );
  });
});

test("loadLinks rejects duplicate link ids", () => {
  withTempDir((dir) => {
    const filePath = path.join(dir, "data", "links.yaml");
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(
      filePath,
      `links:
  - id: dup-id
    name: One
    category: saas
    provider: manual
    status: pending_affiliate
    affiliate_url: ""
    official_url: "https://example.com/1"
    disclosure_type: none
    price_note: ""
    commission_note: ""
    last_checked_at: "2026-12-25"
  - id: dup-id
    name: Two
    category: saas
    provider: manual
    status: pending_affiliate
    affiliate_url: ""
    official_url: "https://example.com/2"
    disclosure_type: none
    price_note: ""
    commission_note: ""
    last_checked_at: "2026-12-25"
`,
      "utf8"
    );

    assert.throws(() => loadLinks(dir), /dup-id/);
  });
});

test("loadYamlValidated throws contextual error on malformed YAML without modifying file", () => {
  withTempDir((dir) => {
    const filePath = path.join(dir, "broken.yaml");
    const broken = "links:\n  - id: [unclosed\n";
    fs.writeFileSync(filePath, broken, "utf8");

    assert.throws(
      () => loadYamlValidated(filePath, LinksFileSchema),
      (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        return msg.includes("broken.yaml");
      }
    );
    assert.equal(fs.readFileSync(filePath, "utf8"), broken);
  });
});

test("saveYamlAtomic writes valid YAML and leaves no temp files", () => {
  withTempDir((dir) => {
    const filePath = path.join(dir, "nested", "links.yaml");
    saveYamlAtomic(filePath, {
      links: [
        {
          id: "atomic-one",
          name: "Atomic",
          category: "saas",
          provider: "manual",
          status: "pending_affiliate",
          affiliate_url: "",
          official_url: "https://example.com/",
          disclosure_type: "none",
          price_note: "",
          commission_note: "",
          last_checked_at: "2026-12-25",
        },
      ],
    });

    const entries = fs.readdirSync(path.join(dir, "nested"));
    assert.deepEqual(entries, ["links.yaml"]);
    const loaded = loadYamlValidated(filePath, LinksFileSchema);
    assert.equal(loaded.links[0].id, "atomic-one");
  });
});
