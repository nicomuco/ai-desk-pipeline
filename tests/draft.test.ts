import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { runDraftCommand } from "../cli/commands/draft.ts";
import {
  createSafeSlug,
  parseMarkdownDoc,
  serializeMarkdownDoc,
} from "../cli/lib/markdown.ts";
import { loadTopics, saveLinks, saveTopics, saveYamlAtomic } from "../cli/lib/store.ts";

function withTempWorkspace(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-desk-draft-"));
  saveYamlAtomic(path.join(dir, "config", "site.yaml"), {
    siteTitle: "테스트 사이트",
    siteDescription: "설명",
    siteUrl: "https://example.github.io",
    base: "/test",
    author: "편집팀",
    locale: "ko-KR",
    disclosureTexts: {
      general: "제휴 고지",
      coupang: "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.",
    },
    forbiddenPhrases: ["직접 써보니", "100% 보장"],
    categories: [{ id: "ai-tools", label: "AI 툴", description: "" }],
  });
  saveLinks(
    {
      links: [
        {
          id: "notion-plus",
          name: "Notion",
          category: "saas",
          provider: "manual",
          status: "pending_affiliate",
          affiliate_url: "",
          official_url: "https://www.notion.com/",
          disclosure_type: "saas",
          price_note: "무료 플랜 있음",
          commission_note: "",
          last_checked_at: "2026-12-25",
        },
      ],
    },
    dir
  );
  saveTopics(
    {
      topics: [
        {
          id: "topic-1",
          status: "queued",
          title: "AI 노트 툴 비교!!!",
          category: "ai-tools",
          keywords: ["AI 노트", "Notion"],
          summary: "공식 기능과 요금제 기준 비교",
          source_urls: ["https://www.notion.com/product/ai"],
          link_ids: ["notion-plus"],
          priority: 1,
          slug: "",
          created_at: "2026-12-25T15:00:00+09:00",
        },
      ],
    },
    dir
  );
  return fn(dir).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}

test("createSafeSlug handles Korean-only titles and deduplicates collisions", () => {
  assert.equal(createSafeSlug("AI 노트 비교!!!", "topic-1"), "ai");
  assert.equal(createSafeSlug("한글 제목만 있음!!!", "topic-2"), "topic-2");
  assert.equal(
    createSafeSlug("Notion AI Guide", "topic-3", new Set(["notion-ai-guide", "notion-ai-guide-2"])),
    "notion-ai-guide-3"
  );
});

test("parseMarkdownDoc parses CRLF frontmatter identically to LF", () => {
  const crlf = "---\r\ntitle: \"테스트\"\r\nslug: \"test-slug\"\r\n---\r\n\r\n본문 내용\r\n";
  const parsed = parseMarkdownDoc(crlf);
  assert.equal(parsed.data.title, "테스트");
  assert.equal(parsed.data.slug, "test-slug");
  assert.ok(parsed.content.includes("본문 내용"));

  const serialized = serializeMarkdownDoc(parsed.data, parsed.content);
  const reparsed = parseMarkdownDoc(serialized);
  assert.equal(reparsed.data.slug, "test-slug");
});

test("runDraftCommand hybrid creates prompt bundle and draft skeleton and updates topic status", async () => {
  await withTempWorkspace(async (dir) => {
    const code = await runDraftCommand(["--topic", "topic-1"], dir);
    assert.equal(code, 0);

    const promptPath = path.join(dir, "content", "prompts", "topic-1.md");
    assert.ok(fs.existsSync(promptPath));
    const promptText = fs.readFileSync(promptPath, "utf8");
    assert.ok(promptText.includes("AI 노트 툴 비교!!!"));
    assert.ok(promptText.includes("공식 기능과 요금제 기준 비교"));
    assert.ok(promptText.includes("notion-plus"));
    assert.ok(promptText.includes("직접 써보니"));

    const updated = loadTopics(dir).topics[0];
    assert.equal(updated.status, "drafted");
    assert.ok(updated.slug.length > 0);

    const draftPath = path.join(dir, "content", "drafts", `${updated.slug}.md`);
    assert.ok(fs.existsSync(draftPath));
    const draftText = fs.readFileSync(draftPath, "utf8");
    assert.ok(draftText.includes("## 핵심 요약"));
    assert.ok(draftText.includes("## 비교표"));
    assert.ok(draftText.includes("## 장단점 및 추천 대상"));
    assert.ok(draftText.includes("## 출처 및 확인일"));
  });
});

test("runDraftCommand gemini returns code 1 when GEMINI_API_KEY is unset and leaves topic queued", async () => {
  await withTempWorkspace(async (dir) => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const code = await runDraftCommand(["--topic", "topic-1", "--provider", "gemini"], dir);
      assert.equal(code, 1);
      assert.equal(loadTopics(dir).topics[0].status, "queued");
    } finally {
      if (prevKey !== undefined) {
        process.env.GEMINI_API_KEY = prevKey;
      }
    }
  });
});

test("runDraftCommand refuses approved/published topic and prevents slug collision with existing posts", async () => {
  await withTempWorkspace(async (dir) => {
    const topicsFile = loadTopics(dir);
    topicsFile.topics[0].status = "published";
    topicsFile.topics[0].slug = "existing-slug";
    saveTopics(topicsFile, dir);

    const codePublished = await runDraftCommand(["--topic", "topic-1"], dir);
    assert.equal(codePublished, 1);
    assert.equal(loadTopics(dir).topics[0].status, "published");

    // Another queued topic specifying the same slug as an existing post frontmatter must deduplicate
    const postsDir = path.join(dir, "src", "content", "posts");
    fs.mkdirSync(postsDir, { recursive: true });
    fs.writeFileSync(
      path.join(postsDir, "different-file.md"),
      `---\ntitle: "Existing"\nslug: "taken-slug"\n---\n`,
      "utf8"
    );
    const t2 = loadTopics(dir);
    t2.topics.push({
      id: "topic-2",
      status: "queued",
      title: "Second Topic",
      category: "ai-tools",
      keywords: [],
      summary: "",
      source_urls: [],
      link_ids: [],
      priority: 1,
      slug: "taken-slug",
      created_at: "2026-12-25T15:00:00+09:00",
    });
    saveTopics(t2, dir);

    const codeDup = await runDraftCommand(["--topic", "topic-2"], dir);
    assert.equal(codeDup, 0);
    const updated = loadTopics(dir).topics.find((t) => t.id === "topic-2")!;
    assert.notEqual(updated.slug, "taken-slug");
  });
});
