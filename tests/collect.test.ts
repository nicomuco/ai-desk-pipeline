import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { runCollectCommand } from "../cli/commands/collect.ts";
import {
  normalizeTitle,
  normalizeUrl,
  parseFeedXml,
  stripAndTruncate,
} from "../cli/lib/rss.ts";
import { loadTopics, saveTopics, saveYamlAtomic } from "../cli/lib/store.ts";

function withTempWorkspace(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-desk-collect-"));
  saveTopics({ topics: [] }, dir);
  saveYamlAtomic(path.join(dir, "data", "sources.yaml"), {
    sources: [
      {
        id: "feed-bad",
        name: "Bad Feed",
        url: "https://bad.example.com/rss.xml",
        category: "ai-tools",
        enabled: true,
      },
      {
        id: "feed-good",
        name: "Good Feed",
        url: "https://good.example.com/atom.xml",
        category: "productivity",
        enabled: true,
      },
    ],
  });
  return fn(dir).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}

test("parseFeedXml parses RSS 2.0 items with CDATA and strips summary HTML", () => {
  const longText = "가".repeat(450);
  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <item>
    <title><![CDATA[AI 노트 업데이트]]></title>
    <link>https://example.com/post-1/</link>
    <description><![CDATA[<p>요약 &amp; <b>강조</b> ${longText}</p>]]></description>
    <pubDate>Thu, 25 Dec 2026 00:00:00 GMT</pubDate>
  </item>
</channel></rss>`;

  const items = parseFeedXml(rss);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "AI 노트 업데이트");
  assert.equal(items[0].url, "https://example.com/post-1/");
  assert.ok(items[0].summary.startsWith("요약 & 강조 "));
  assert.ok(items[0].summary.length <= 400);
});

test("parseFeedXml parses Atom entries with href link attributes", () => {
  const atom = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>Workflow CLI Release</title>
    <link rel="alternate" href="https://example.com/atom-1" />
    <summary type="html">&lt;div&gt;New CLI features.&lt;/div&gt;</summary>
    <updated>2026-12-25T05:00:00Z</updated>
  </entry>
</feed>`;

  const items = parseFeedXml(atom);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "Workflow CLI Release");
  assert.equal(items[0].url, "https://example.com/atom-1");
  assert.equal(items[0].summary, "New CLI features.");
});

test("parseFeedXml rejects HTML error page", () => {
  const html = "<!DOCTYPE html><html><body>500 Error</body></html>";
  assert.throws(() => parseFeedXml(html), /RSS|Atom|피드/);
});

test("normalizeUrl strips utm params and trailing slash", () => {
  assert.equal(
    normalizeUrl("https://Example.com/post/?utm_source=rss&ref=1#frag/"),
    "https://example.com/post?ref=1"
  );
  assert.equal(normalizeUrl("https://example.com/post/"), "https://example.com/post");
  assert.equal(normalizeTitle("  AI   노트!!  "), "ai 노트");
  assert.equal(stripAndTruncate("<p>Hello  <b>World</b></p>", 400), "Hello World");
});

test("runCollectCommand isolates failing feed, deduplicates, honors limit and dry-run", async () => {
  await withTempWorkspace(async (dir) => {
    saveTopics(
      {
        topics: [
          {
            id: "topic-20261225-001",
            status: "queued",
            title: "Existing Item",
            category: "productivity",
            keywords: [],
            summary: "",
            source_urls: ["https://example.com/existing"],
            link_ids: [],
            priority: 1,
            slug: "",
            created_at: "2026-12-25T00:00:00+09:00",
          },
        ],
      },
      dir
    );

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("bad.example.com")) {
        return new Response("<html><body>Error</body></html>", { status: 500 });
      }
      return new Response(
        `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">
          <entry><title>Duplicate URL</title><link href="https://example.com/existing/?utm_source=feed"/><summary>dup</summary></entry>
          <entry><title>New Item A</title><link href="https://example.com/new-a"/><summary>Summary A</summary></entry>
          <entry><title>New Item B</title><link href="https://example.com/new-b"/><summary>Summary B</summary></entry>
        </feed>`,
        { status: 200 }
      );
    };

    const dryCode = await runCollectCommand(["--dry-run", "--limit", "1"], dir, mockFetch);
    assert.equal(dryCode, 0);
    assert.equal(loadTopics(dir).topics.length, 1);

    const code = await runCollectCommand(["--limit", "1"], dir, mockFetch);
    assert.equal(code, 0);
    const topics = loadTopics(dir).topics;
    assert.equal(topics.length, 2);
    assert.equal(topics[1].title, "New Item A");
    assert.equal(topics[1].summary, "Summary A");
    assert.equal(topics[1].category, "productivity");
  });
});
