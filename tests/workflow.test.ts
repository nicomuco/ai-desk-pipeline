import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { runApproveCommand } from "../cli/commands/approve.ts";
import { runShareCommand } from "../cli/commands/share.ts";
import { checkAll, checkMarkdownFile } from "../cli/lib/checker.ts";
import { loadLinks, loadSiteConfig, loadTopics, saveLinks, saveTopics, saveYamlAtomic } from "../cli/lib/store.ts";
import type { LinkItem } from "../cli/lib/types.ts";

function buildValidPost(overrides: {
  slug?: string;
  bodyExtra?: string;
  links?: string[];
  disclosureMode?: string;
  status?: string;
  crlf?: boolean;
} = {}): string {
  const nl = overrides.crlf ? "\r\n" : "\n";
  const links = overrides.links ?? ["notion-plus"];
  const lines = [
    "---",
    'title: "AI 노트 툴 비교"',
    'description: "공식 문서 기준 AI 노트 툴 비교 정리"',
    `slug: "${overrides.slug ?? "sample-post"}"`,
    'pubDate: "2026-12-25"',
    'updatedDate: "2026-12-25"',
    'category: "ai-tools"',
    "tags:",
    '  - "AI 노트"',
    "sources:",
    '  - "https://www.notion.com/product/ai"',
    "links:",
    ...links.map((id) => `  - "${id}"`),
    `status: "${overrides.status ?? "draft"}"`,
    ...(overrides.disclosureMode ? [`disclosure_mode: "${overrides.disclosureMode}"`] : []),
    "---",
    "",
    "## 핵심 요약",
    "- 공식 문서 기준으로 비교합니다.",
    "",
    "## 비교표",
    "| 툴 | 특징 |",
    "| --- | --- |",
    "| {{link:notion-plus}} | 문서 및 AI 요약 |",
    "",
    "## 장단점 및 추천 대상",
    "- 팀 협업과 문서 정리에 유리합니다.",
    ...(overrides.bodyExtra ? [overrides.bodyExtra] : []),
    "",
    "## 출처 및 확인일",
    "- https://www.notion.com/product/ai (2026-12-25)",
    "",
  ];
  return lines.join(nl);
}

function withTempWorkspace(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-desk-workflow-"));
  saveYamlAtomic(path.join(dir, "config", "site.yaml"), {
    siteTitle: "AI 데스크랩",
    siteDescription: "설명",
    siteUrl: "https://example.github.io",
    base: "/ai-desk-pipeline",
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
        {
          id: "paused-tool",
          name: "Paused",
          category: "saas",
          provider: "manual",
          status: "paused",
          affiliate_url: "",
          official_url: "https://example.com/",
          disclosure_type: "none",
          price_note: "",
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
          status: "drafted",
          title: "AI 노트 툴 비교",
          category: "ai-tools",
          keywords: ["AI 노트"],
          summary: "",
          source_urls: ["https://www.notion.com/product/ai"],
          link_ids: ["notion-plus"],
          priority: 1,
          slug: "sample-post",
          created_at: "2026-12-25T15:00:00+09:00",
        },
      ],
    },
    dir
  );
  return fn(dir).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}

test("checkMarkdownFile passes valid CRLF post and catches all rule violations", async () => {
  await withTempWorkspace(async (dir) => {
    const site = loadSiteConfig(dir);
    const linkMap = new Map<string, LinkItem>(loadLinks(dir).links.map((l) => [l.id, l]));

    const validIssues = checkMarkdownFile("sample-post.md", buildValidPost({ crlf: true }), {
      site,
      linkMap,
      target: "drafts",
    });
    assert.deepEqual(validIssues, []);

    const badTokenIssues = checkMarkdownFile(
      "bad.md",
      buildValidPost({
        bodyExtra: "직접 써보니 좋고 [노션]({{link:notion-plus}}) {{link:missing-id}} {{link:paused-tool}}",
      }),
      { site, linkMap, target: "drafts" }
    );
    const rules = badTokenIssues.map((i) => i.rule);
    assert.ok(rules.includes("forbidden-phrase"));
    assert.ok(rules.includes("wrapped-link-token"));
    assert.ok(rules.includes("unknown-link"));
    assert.ok(rules.includes("paused-link"));

    const missingSectionIssues = checkMarkdownFile(
      "no-table.md",
      `---
title: "제목"
description: "설명"
slug: "no-table"
pubDate: "2026-12-25"
updatedDate: "2026-12-25"
category: "ai-tools"
tags: ["AI"]
sources: ["https://example.com"]
links: []
status: "draft"
---

## 핵심 요약
내용만 있음
`,
      { site, linkMap, target: "drafts" }
    );
    assert.ok(missingSectionIssues.some((i) => i.rule === "missing-section"));

    // Active link with empty affiliate_url caught even if passed directly in map
    const badMap = new Map(linkMap);
    badMap.set("broken-active", {
      id: "broken-active",
      name: "Broken",
      category: "saas",
      provider: "manual",
      status: "active",
      affiliate_url: "",
      official_url: "https://example.com/",
      disclosure_type: "saas",
      price_note: "",
      commission_note: "",
      last_checked_at: "2026-12-25",
    });
    const brokenActiveIssues = checkMarkdownFile(
      "broken-active.md",
      buildValidPost({ links: ["notion-plus", "broken-active"] }),
      { site, linkMap: badMap, target: "posts" }
    );
    assert.ok(brokenActiveIssues.some((i) => i.rule === "invalid-active-link"));

    // Duplicate slug detection across files
    fs.mkdirSync(path.join(dir, "content", "drafts"), { recursive: true });
    fs.mkdirSync(path.join(dir, "src", "content", "posts"), { recursive: true });
    fs.writeFileSync(path.join(dir, "content", "drafts", "a.md"), buildValidPost({ slug: "dup-slug" }), "utf8");
    fs.writeFileSync(
      path.join(dir, "src", "content", "posts", "b.md"),
      buildValidPost({ slug: "dup-slug", status: "published" }),
      "utf8"
    );
    const dupIssues = checkAll({ target: "all", root: dir });
    assert.ok(dupIssues.some((i) => i.rule === "duplicate-slug"));
  });
});

test("approve rejects invalid draft, approves valid draft, and share toggles ad labels via SoT", async () => {
  await withTempWorkspace(async (dir) => {
    const draftsDir = path.join(dir, "content", "drafts");
    fs.mkdirSync(draftsDir, { recursive: true });

    // Invalid draft stays in drafts
    fs.writeFileSync(
      path.join(draftsDir, "sample-post.md"),
      buildValidPost({ bodyExtra: "직접 써보니 대박" }),
      "utf8"
    );
    assert.equal(await runApproveCommand(["--slug", "sample-post"], dir), 1);
    assert.ok(fs.existsSync(path.join(draftsDir, "sample-post.md")));

    // Valid draft moves to posts & creates summary without #광고 (pending_affiliate)
    fs.writeFileSync(
      path.join(draftsDir, "sample-post.md"),
      buildValidPost().replace(
        "- 공식 문서 기준으로 비교합니다.",
        "- {{link:notion-plus}} 및 {{link:notion-plus|노션 AI}}를 비교합니다."
      ),
      "utf8"
    );
    assert.equal(await runApproveCommand(["--slug", "sample-post"], dir), 0);
    assert.equal(fs.existsSync(path.join(draftsDir, "sample-post.md")), false);
    assert.ok(fs.existsSync(path.join(dir, "src", "content", "posts", "sample-post.md")));
    assert.equal(loadTopics(dir).topics[0].status, "approved");

    const socialPath = path.join(dir, "dist-social", "sample-post.md");
    assert.ok(fs.existsSync(socialPath));
    const pendingSocial = fs.readFileSync(socialPath, "utf8");
    assert.equal(pendingSocial.includes("#광고"), false);
    assert.equal(pendingSocial.includes("제휴 링크 포함"), false);

    // Flip notion-plus to active and run share --all -> #광고 automatically added!
    const linksFile = loadLinks(dir);
    linksFile.links[0].status = "active";
    linksFile.links[0].affiliate_url = "https://partner.example.com/notion";
    saveLinks(linksFile, dir);

    assert.equal(await runShareCommand(["--all"], dir), 0);
    const activeSocial = fs.readFileSync(socialPath, "utf8");
    assert.ok(activeSocial.includes("#광고"));
    assert.ok(activeSocial.includes("제휴 링크 포함"));
    assert.equal(activeSocial.includes("{{link:"), false);
    assert.ok(activeSocial.includes("Notion"));
    assert.ok(activeSocial.includes("## 스레드 · 인스타 캡션용"));
    assert.ok(activeSocial.includes("## 네이버 블로그 · 카페 · 브런치 요약용"));
    assert.equal(activeSocial.includes("**"), false);

    const indexPath = path.join(dir, "dist-social", "INDEX.md");
    assert.ok(fs.existsSync(indexPath));
    const indexMd = fs.readFileSync(indexPath, "utf8");
    assert.ok(indexMd.includes("sample-post.md"));
    assert.ok(indexMd.includes("SaaS 제휴"));
  });
});

test("checkMarkdownFile catches forbidden description, invalid date/category, malformed link token, and bad YAML", async () => {
  await withTempWorkspace(async (dir) => {
    const site = loadSiteConfig(dir);
    const linkMap = new Map<string, LinkItem>(loadLinks(dir).links.map((l) => [l.id, l]));

    const badMeta = `---
title: "제목"
description: "직접 써보니 최고"
slug: "bad-meta"
pubDate: "2026-99-99"
updatedDate: "2026-12-25"
category: "unknown-cat"
tags: [123]
sources: ["not-a-url"]
links: ["notion-plus"]
status: "draft"
---

## 핵심 요약
- {{link:Bad_ID}} 테스트

## 비교표
| a | b |
| --- | --- |
| 1 | 2 |

## 장단점 및 추천 대상
- 좋음

## 출처 및 확인일
- https://example.com
`;
    const issues = checkMarkdownFile("bad-meta.md", badMeta, { site, linkMap, target: "drafts" });
    const rules = new Set(issues.map((i) => i.rule));
    assert.ok(rules.has("forbidden-phrase"));
    assert.ok(rules.has("invalid-date"));
    assert.ok(rules.has("invalid-category"));
    assert.ok(rules.has("invalid-frontmatter"));
    assert.ok(rules.has("malformed-link-token"));

    // Broken YAML frontmatter reported as CheckIssue instead of throwing
    fs.mkdirSync(path.join(dir, "content", "drafts"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "content", "drafts", "broken-yaml.md"),
      "---\ntitle: [unclosed\n---\n\nbody\n",
      "utf8"
    );
    const yamlIssues = checkAll({ target: "drafts", root: dir });
    assert.ok(yamlIssues.some((i) => i.rule === "invalid-frontmatter"));
  });
});

test("approve blocks slug collision with existing post and filename/slug mismatch", async () => {
  await withTempWorkspace(async (dir) => {
    const draftsDir = path.join(dir, "content", "drafts");
    const postsDir = path.join(dir, "src", "content", "posts");
    fs.mkdirSync(draftsDir, { recursive: true });
    fs.mkdirSync(postsDir, { recursive: true });

    // Existing published post with slug sample-post
    fs.writeFileSync(
      path.join(postsDir, "sample-post.md"),
      buildValidPost({ slug: "sample-post", status: "published" }),
      "utf8"
    );
    // Draft with same slug must be blocked without overwriting existing post
    fs.writeFileSync(
      path.join(draftsDir, "sample-post.md"),
      buildValidPost({ slug: "sample-post" }),
      "utf8"
    );
    assert.equal(await runApproveCommand(["--slug", "sample-post"], dir), 1);
    const existingPost = fs.readFileSync(path.join(postsDir, "sample-post.md"), "utf8");
    assert.ok(existingPost.includes('status: "published"'));

    // Filename vs frontmatter slug mismatch blocked
    fs.writeFileSync(
      path.join(draftsDir, "mismatch.md"),
      buildValidPost({ slug: "other-slug" }),
      "utf8"
    );
    assert.equal(await runApproveCommand(["--slug", "mismatch"], dir), 1);
    assert.ok(fs.existsSync(path.join(draftsDir, "mismatch.md")));
  });
});
