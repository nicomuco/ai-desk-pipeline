import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { PUBLISH_PATHS, runPublishCommand } from "../cli/commands/publish.ts";
import { parseMarkdownDoc } from "../cli/lib/markdown.ts";
import { loadTopics, saveLinks, saveTopics, saveYamlAtomic } from "../cli/lib/store.ts";

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function setupTempGitWorkspace(options: { withRemote?: boolean } = {}): {
  dir: string;
  remoteDir?: string;
  cleanup: () => void;
} {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-desk-pub-"));
  let remoteDir: string | undefined;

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
    forbiddenPhrases: ["직접 써보니"],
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
          status: "approved",
          title: "AI 노트 툴 비교",
          category: "ai-tools",
          keywords: ["AI"],
          summary: "",
          source_urls: ["https://www.notion.com/"],
          link_ids: ["notion-plus"],
          priority: 1,
          slug: "sample-post",
          created_at: "2026-12-25T00:00:00+09:00",
        },
      ],
    },
    dir
  );

  fs.mkdirSync(path.join(dir, "src", "content", "posts"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "src", "content", "posts", "sample-post.md"),
    `---
title: "AI 노트 툴 비교"
description: "설명"
slug: "sample-post"
pubDate: "2026-12-25"
updatedDate: "2026-12-25"
category: "ai-tools"
tags: ["AI"]
sources: ["https://www.notion.com/"]
links: ["notion-plus"]
status: "approved"
---

## 핵심 요약
- 요약

## 비교표
| 툴 | 특징 |
| --- | --- |
| {{link:notion-plus}} | 노트 |

## 장단점 및 추천 대상
- 협업

## 출처 및 확인일
- https://www.notion.com/
`,
    "utf8"
  );
  fs.mkdirSync(path.join(dir, "dist-social"), { recursive: true });
  fs.writeFileSync(path.join(dir, "dist-social", "sample-post.md"), "# summary\n", "utf8");

  // Unreviewed WIP draft & prompt must NOT be committed by publish
  fs.mkdirSync(path.join(dir, "content", "drafts"), { recursive: true });
  fs.writeFileSync(path.join(dir, "content", "drafts", "wip.md"), "WIP\n", "utf8");
  fs.mkdirSync(path.join(dir, "content", "prompts"), { recursive: true });
  fs.writeFileSync(path.join(dir, "content", "prompts", "p1.md"), "PROMPT\n", "utf8");

  git(dir, ["init", "-b", "main"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["config", "user.name", "Tester"]);
  git(dir, ["add", "config", "data"]);
  git(dir, ["commit", "-m", "initial"]);

  if (options.withRemote !== false) {
    remoteDir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-desk-remote-"));
    git(remoteDir, ["init", "--bare"]);
    git(dir, ["remote", "add", "origin", remoteDir]);
    git(dir, ["push", "-u", "origin", "main"]);
  }

  return {
    dir,
    remoteDir,
    cleanup: () => {
      fs.rmSync(dir, { recursive: true, force: true });
      if (remoteDir) fs.rmSync(remoteDir, { recursive: true, force: true });
    },
  };
}

test("publish dry-run does not mutate status or commit; real run transitions & selectively commits", async () => {
  assert.deepEqual(PUBLISH_PATHS, [
    "src/content/posts",
    "data/topics.yaml",
    "data/links.yaml",
    "dist-social",
  ]);
  const env = setupTempGitWorkspace({ withRemote: true });
  try {
    const initialHead = git(env.dir, ["rev-parse", "HEAD"]);
    const dryCode = await runPublishCommand(["--dry-run"], env.dir, { runBuild: () => {} });
    assert.equal(dryCode, 0);
    assert.equal(git(env.dir, ["rev-parse", "HEAD"]), initialHead);
    assert.equal(loadTopics(env.dir).topics[0].status, "approved");

    const code = await runPublishCommand(["--message", "publish sample"], env.dir, {
      runBuild: () => {},
    });
    assert.equal(code, 0);
    assert.notEqual(git(env.dir, ["rev-parse", "HEAD"]), initialHead);

    // Status transitioned to published in both post & topics.yaml
    const postDoc = parseMarkdownDoc(
      fs.readFileSync(path.join(env.dir, "src", "content", "posts", "sample-post.md"), "utf8")
    );
    assert.equal(postDoc.data.status, "published");
    assert.equal(loadTopics(env.dir).topics[0].status, "published");

    // Only PUBLISH_PATHS committed; drafts & prompts untouched
    const committedFiles = git(env.dir, ["show", "--name-only", "--pretty=format:", "HEAD"]);
    assert.ok(committedFiles.includes("src/content/posts/sample-post.md"));
    assert.ok(committedFiles.includes("data/topics.yaml"));
    assert.ok(committedFiles.includes("dist-social/sample-post.md"));
    assert.equal(committedFiles.includes("content/drafts/wip.md"), false);
    assert.equal(committedFiles.includes("content/prompts/p1.md"), false);

    // Remote received push
    const remoteHead = git(env.remoteDir!, ["rev-parse", "refs/heads/main"]);
    assert.equal(remoteHead, git(env.dir, ["rev-parse", "HEAD"]));
  } finally {
    env.cleanup();
  }
});

test("publish aborts without origin remote or when build fails", async () => {
  const noRemote = setupTempGitWorkspace({ withRemote: false });
  try {
    const code = await runPublishCommand([], noRemote.dir, { runBuild: () => {} });
    assert.equal(code, 1);
    assert.equal(loadTopics(noRemote.dir).topics[0].status, "approved");
  } finally {
    noRemote.cleanup();
  }

  const buildFail = setupTempGitWorkspace({ withRemote: true });
  try {
    const headBefore = git(buildFail.dir, ["rev-parse", "HEAD"]);
    const code = await runPublishCommand([], buildFail.dir, {
      runBuild: () => {
        throw new Error("astro build failed");
      },
    });
    assert.equal(code, 1);
    assert.equal(git(buildFail.dir, ["rev-parse", "HEAD"]), headBefore);
    assert.equal(loadTopics(buildFail.dir).topics[0].status, "approved");
  } finally {
    buildFail.cleanup();
  }
});

test("publish does not mark unrelated approved topics when 0 approved posts exist and ignores pre-staged non-publish files", async () => {
  const env = setupTempGitWorkspace({ withRemote: true });
  try {
    // Post is already published, while an unrelated topic is still approved (not yet moved to posts)
    const postPath = path.join(env.dir, "src", "content", "posts", "sample-post.md");
    fs.writeFileSync(
      postPath,
      fs.readFileSync(postPath, "utf8").replace('status: "approved"', 'status: "published"'),
      "utf8"
    );
    // Pre-stage an unreviewed WIP draft manually
    git(env.dir, ["add", "content/drafts/wip.md"]);
    fs.writeFileSync(
      path.join(env.dir, "dist-social", "sample-post.md"),
      "# updated summary\n",
      "utf8"
    );

    const code = await runPublishCommand(["--message", "sync summary only"], env.dir, {
      runBuild: () => {},
    });
    assert.equal(code, 0);

    // Unrelated approved topic must remain approved
    assert.equal(loadTopics(env.dir).topics[0].status, "approved");

    // Pre-staged WIP draft must NOT be included in commit
    const committedFiles = git(env.dir, ["show", "--name-only", "--pretty=format:", "HEAD"]);
    assert.ok(committedFiles.includes("dist-social/sample-post.md"));
    assert.equal(committedFiles.includes("content/drafts/wip.md"), false);
  } finally {
    env.cleanup();
  }
});
