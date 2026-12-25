import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runWeeklyCommand } from "../cli/commands/weekly.ts";
import { saveLinks, saveSocialPosted, saveTopics } from "../cli/lib/store.ts";

function withTempWeeklyWorkspace(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-desk-weekly-"));
  fs.mkdirSync(path.join(dir, "data"), { recursive: true });
  fs.mkdirSync(path.join(dir, "dist-social"), { recursive: true });
  fs.mkdirSync(path.join(dir, "content", "drafts"), { recursive: true });

  saveLinks({ links: [] }, dir);
  saveSocialPosted({ telegram: [] }, dir);
  saveTopics(
    {
      topics: [
        {
          id: "topic-1",
          status: "queued",
          title: "Topic One",
          category: "workflow",
          keywords: ["a"],
          summary: "s1",
          source_urls: ["https://example.com/1"],
          link_ids: [],
          priority: 2,
          slug: "",
          created_at: "2026-12-26T00:00:00+09:00",
        },
      ],
    },
    dir
  );

  return fn(dir).finally(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

test("weekly dry-run collects when queued topics are insufficient and does not mutate drafts", async () => {
  await withTempWeeklyWorkspace(async (dir) => {
    const collectCalls: string[][] = [];
    const draftCalls: string[][] = [];
    const code = await runWeeklyCommand(["--count", "3", "--dry-run"], {
      root: dir,
      collectFn: async (args) => {
        collectCalls.push(args);
        return 0;
      },
      draftFn: async (args) => {
        draftCalls.push(args);
        return 0;
      },
    });
    assert.equal(code, 0);
    assert.deepEqual(collectCalls, [["--limit", "3", "--dry-run"]]);
    assert.deepEqual(draftCalls, []);
  });
});

test("weekly skips collect when queued topics suffice and drafts up to count by priority", async () => {
  await withTempWeeklyWorkspace(async (dir) => {
    saveTopics(
      {
        topics: [
          {
            id: "topic-low",
            status: "queued",
            title: "Low",
            category: "workflow",
            keywords: [],
            summary: "",
            source_urls: [],
            link_ids: [],
            priority: 3,
            slug: "",
            created_at: "2026-12-26T00:00:00+09:00",
          },
          {
            id: "topic-high-1",
            status: "queued",
            title: "High 1",
            category: "desk-gear",
            keywords: [],
            summary: "",
            source_urls: [],
            link_ids: [],
            priority: 1,
            slug: "",
            created_at: "2026-12-26T00:01:00+09:00",
          },
          {
            id: "topic-high-2",
            status: "queued",
            title: "High 2",
            category: "workflow",
            keywords: [],
            summary: "",
            source_urls: [],
            link_ids: [],
            priority: 1,
            slug: "",
            created_at: "2026-12-26T00:02:00+09:00",
          },
          {
            id: "topic-mid",
            status: "queued",
            title: "Mid",
            category: "ai-tools",
            keywords: [],
            summary: "",
            source_urls: [],
            link_ids: [],
            priority: 2,
            slug: "",
            created_at: "2026-12-26T00:03:00+09:00",
          },
        ],
      },
      dir
    );

    const collectCalls: string[][] = [];
    const draftCalls: string[][] = [];
    const code = await runWeeklyCommand(["--count", "3"], {
      root: dir,
      collectFn: async (args) => {
        collectCalls.push(args);
        return 0;
      },
      draftFn: async (args) => {
        draftCalls.push(args);
        return 0;
      },
    });
    assert.equal(code, 0);
    assert.equal(collectCalls.length, 0);
    assert.deepEqual(draftCalls, [
      ["--topic", "topic-high-1", "--provider", "hybrid"],
      ["--topic", "topic-high-2", "--provider", "hybrid"],
      ["--topic", "topic-mid", "--provider", "hybrid"],
    ]);
  });
});

test("weekly rejects unsupported provider", async () => {
  await withTempWeeklyWorkspace(async (dir) => {
    assert.equal(await runWeeklyCommand(["--provider", "openai"], { root: dir }), 1);
  });
});
