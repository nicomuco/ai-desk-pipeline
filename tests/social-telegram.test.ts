import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  buildTelegramRichPayload,
  collectSocialQueue,
  extractTelegramMessage,
  runPostTelegramCommand,
} from "../cli/commands/post-telegram.ts";
import { loadSocialPosted, saveSocialPosted } from "../cli/lib/store.ts";

function withTempSocialWorkspace(fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-desk-telegram-"));
  fs.mkdirSync(path.join(dir, "dist-social"), { recursive: true });
  fs.mkdirSync(path.join(dir, "data"), { recursive: true });
  fs.writeFileSync(path.join(dir, "data", "social-posted.yaml"), "telegram: []\n", "utf8");

  fs.writeFileSync(
    path.join(dir, "dist-social", "INDEX.md"),
    `# INDEX\n\n| 일정 | 요약본 |\n| --- | --- |\n| Day 1 | [B 글](./post-b.md) |\n| Day 2 | [A 글](./post-a.md) |\n`,
    "utf8"
  );
  fs.writeFileSync(
    path.join(dir, "dist-social", "post-a.md"),
    `# 공유 요약본: A\n\n## 텔레그램용\n[제휴 링크 포함] A 요약\n\nhttps://example.com/a\n\n## X / 스레드용\n짧은 A\n`,
    "utf8"
  );
  fs.writeFileSync(
    path.join(dir, "dist-social", "post-b.md"),
    `# 공유 요약본: B\r\n\r\n## 텔레그램용\r\n[제휴 링크 포함] B 요약\r\n\r\n쿠팡 공식 문구\r\n\r\n## X / 스레드용\r\n짧은 B\r\n`,
    "utf8"
  );
  fs.writeFileSync(
    path.join(dir, "dist-social", "post-c.md"),
    `# 공유 요약본: C\n\n## 텔레그램용\nC 요약\n\n## X / 스레드용\n짧은 C\n`,
    "utf8"
  );

  return fn(dir).finally(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

test("extractTelegramMessage extracts only telegram section including CRLF files", () => {
  const md = "# 제목\r\n\r\n## 텔레그램용\r\n첫 줄\r\n둘째 줄\r\n\r\n## X / 스레드용\r\n제외\r\n";
  assert.equal(extractTelegramMessage(md), "첫 줄\n둘째 줄");
  assert.equal(extractTelegramMessage("# 제목\n\n## X / 스레드용\n없음"), null);
});

test("buildTelegramRichPayload escapes HTML, formats bullets, and extracts CTA URL", () => {
  const plain = `[제휴 링크 포함] A < B & C 비교

- 포인트 1
- 포인트 2

전체 비교 보기: https://nicomuco.github.io/ai-desk-pipeline/posts/sample/

이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.`;
  const rich = buildTelegramRichPayload(plain);
  assert.equal(rich.postUrl, "https://nicomuco.github.io/ai-desk-pipeline/posts/sample/");
  assert.ok(rich.html.startsWith("<b>[제휴 링크 포함] A &lt; B &amp; C 비교</b>"));
  assert.ok(rich.html.includes("• 포인트 1"));
  assert.equal(rich.html.includes("전체 비교 보기:"), false);
  assert.ok(rich.html.includes("<i>이 포스팅은 쿠팡 파트너스 활동의 일환으로"));
  assert.ok(rich.buttonLabel.includes("가격/혜택"));
});

test("collectSocialQueue follows INDEX.md order first and appends unlisted summaries", async () => {
  await withTempSocialWorkspace(async (dir) => {
    const queue = collectSocialQueue(path.join(dir, "dist-social"));
    assert.deepEqual(queue, ["post-b", "post-a", "post-c"]);
  });
});

test("post-telegram supports dry-run without token and posts in order without duplicates", async () => {
  await withTempSocialWorkspace(async (dir) => {
    // 1. dry-run succeeds with empty env and does not mutate social-posted.yaml
    assert.equal(await runPostTelegramCommand(["--dry-run"], { root: dir, env: {} }), 0);
    assert.equal(loadSocialPosted(dir).telegram.length, 0);

    // 2. real run without token fails with exit code 1
    assert.equal(await runPostTelegramCommand([], { root: dir, env: {} }), 1);

    // 3. mock sender posts Day 1 (post-b) and records message_id
    const sent: string[] = [];
    const code1 = await runPostTelegramCommand([], {
      root: dir,
      env: { TELEGRAM_BOT_TOKEN: "tok", TELEGRAM_CHAT_ID: "@test_ch" },
      sender: async ({ text }) => {
        sent.push(text);
        return { ok: true, messageId: 101 };
      },
    });
    assert.equal(code1, 0);
    assert.equal(sent.length, 1);
    assert.ok(sent[0].includes("B 요약"));
    assert.ok(sent[0].includes("쿠팡 공식 문구"));
    assert.equal(sent[0].includes("짧은 B"), false);
    assert.equal(loadSocialPosted(dir).telegram[0].slug, "post-b");
    assert.equal(loadSocialPosted(dir).telegram[0].message_id, 101);

    // 4. duplicate slug skipped unless --force
    assert.equal(
      await runPostTelegramCommand(["--slug", "post-b"], {
        root: dir,
        env: { TELEGRAM_BOT_TOKEN: "tok", TELEGRAM_CHAT_ID: "@test_ch" },
        sender: async () => {
          throw new Error("should not be called");
        },
      }),
      0
    );

    // 5. next run posts Day 2 (post-a)
    const code2 = await runPostTelegramCommand([], {
      root: dir,
      env: { TELEGRAM_BOT_TOKEN: "tok", TELEGRAM_CHAT_ID: "@test_ch" },
      sender: async ({ text }) => {
        sent.push(text);
        return { ok: true, messageId: 102 };
      },
    });
    assert.equal(code2, 0);
    assert.equal(loadSocialPosted(dir).telegram.map((e) => e.slug).join(","), "post-b,post-a");

    // 6. failed send does not record slug
    const codeFail = await runPostTelegramCommand([], {
      root: dir,
      env: { TELEGRAM_BOT_TOKEN: "tok", TELEGRAM_CHAT_ID: "@test_ch" },
      sender: async () => ({ ok: false, error: "HTTP 500" }),
    });
    assert.equal(codeFail, 1);
    assert.equal(loadSocialPosted(dir).telegram.length, 2);

    // 7. --status exits 0 even when some items remain
    assert.equal(await runPostTelegramCommand(["--status"], { root: dir, env: {} }), 0);

    // 8. saveSocialPosted roundtrip validates schema
    const saved = loadSocialPosted(dir);
    saveSocialPosted(saved, dir);
    assert.equal(loadSocialPosted(dir).telegram.length, 2);
  });
});
