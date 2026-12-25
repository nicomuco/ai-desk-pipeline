import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "../lib/args.ts";
import { getProjectRoot, loadSocialPosted, saveSocialPosted } from "../lib/store.ts";

export interface TelegramSendResult {
  ok: boolean;
  messageId?: number;
  error?: string;
}

export type TelegramSender = (params: {
  token: string;
  chatId: string;
  text: string;
  html?: string;
  postUrl?: string;
  photoPath?: string;
}) => Promise<TelegramSendResult>;

function escapeTelegramHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** 텔레그램 평문 요약본에서 원문 URL과 구조화된 HTML 본문, 인라인 CTA 버튼용 URL을 생성한다. */
export function buildTelegramRichPayload(plainText: string): {
  html: string;
  postUrl?: string;
  buttonLabel: string;
} {
  const urlMatch = plainText.match(/https?:\/\/[^\s)]+/);
  const postUrl = urlMatch?.[0];
  const lines = plainText.replace(/\r\n/g, "\n").split("\n");
  const isCoupang = plainText.includes("쿠팡 파트너스");
  const isAffiliate = plainText.includes("[제휴 링크 포함]") || isCoupang;

  const formatted: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw) {
      if (formatted.length > 0 && formatted[formatted.length - 1] !== "") {
        formatted.push("");
      }
      continue;
    }
    if (i === 0) {
      formatted.push(`<b>${escapeTelegramHtml(raw)}</b>`);
      continue;
    }
    if (raw.startsWith("전체 비교 보기:") && postUrl) {
      continue; // 인라인 CTA 버튼으로 대체해 깔끔하게 유지
    }
    if (raw.startsWith("- ")) {
      formatted.push(`• ${escapeTelegramHtml(raw.slice(2).trim())}`);
      continue;
    }
    if (raw.includes("쿠팡 파트너스")) {
      formatted.push(`<i>${escapeTelegramHtml(raw)}</i>`);
      continue;
    }
    formatted.push(escapeTelegramHtml(raw));
  }

  while (formatted[formatted.length - 1] === "") {
    formatted.pop();
  }

  const buttonLabel = isAffiliate ? "📊 비교표 · 가격/혜택 보기" : "📖 전체 비교표 보기";
  return {
    html: formatted.join("\n"),
    ...(postUrl ? { postUrl } : {}),
    buttonLabel,
  };
}

/** dist-social/<slug>.md에서 "## 텔레그램용" 본문만 정확히 추출한다. */
export function extractTelegramMessage(markdown: string): string | null {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const match = normalized.match(/##\s*텔레그램용\s*\n([\s\S]*?)(?=\n##\s|$)/);
  if (!match) return null;
  const body = match[1].trim();
  return body.length > 0 ? body : null;
}

/**
 * dist-social/INDEX.md의 교차 편성 순서(Day 1..N)를 우선 반환하고,
 * INDEX.md에 없는 신규 요약본 파일이 있으면 이름순으로 뒤에 이어 붙인다.
 */
export function collectSocialQueue(socialDir: string): string[] {
  if (!fs.existsSync(socialDir)) return [];

  const available = new Set(
    fs
      .readdirSync(socialDir)
      .filter((f) => f.endsWith(".md") && f.toUpperCase() !== "INDEX.MD")
      .map((f) => f.slice(0, -3))
      .sort()
  );

  const ordered: string[] = [];
  const seen = new Set<string>();
  const indexPath = path.join(socialDir, "INDEX.md");
  if (fs.existsSync(indexPath)) {
    const raw = fs.readFileSync(indexPath, "utf8");
    const linkMatches = raw.matchAll(/\]\(\.\/([a-z0-9][a-z0-9-]*)\.md\)/gi);
    for (const match of linkMatches) {
      const slug = match[1];
      if (available.has(slug) && !seen.has(slug)) {
        ordered.push(slug);
        seen.add(slug);
      }
    }
  }

  for (const slug of available) {
    if (!seen.has(slug)) {
      ordered.push(slug);
      seen.add(slug);
    }
  }
  return ordered;
}

export async function defaultTelegramSender({
  token,
  chatId,
  text,
  html,
  postUrl,
  photoPath,
}: {
  token: string;
  chatId: string;
  text: string;
  html?: string;
  postUrl?: string;
  photoPath?: string;
}): Promise<TelegramSendResult> {
  const rich = buildTelegramRichPayload(text);
  const effectiveHtml = html ?? rich.html;
  const effectiveUrl = postUrl ?? rich.postUrl;
  const replyMarkup = effectiveUrl
    ? {
        inline_keyboard: [[{ text: rich.buttonLabel, url: effectiveUrl }]],
      }
    : undefined;

  const canSendPhoto =
    Boolean(photoPath && fs.existsSync(photoPath)) && effectiveHtml.length <= 1020;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    let res: Response;
    if (canSendPhoto && photoPath) {
      const form = new FormData();
      const imageBytes = fs.readFileSync(photoPath);
      form.append("chat_id", chatId);
      form.append("photo", new Blob([imageBytes], { type: "image/png" }), path.basename(photoPath));
      form.append("caption", effectiveHtml);
      form.append("parse_mode", "HTML");
      if (replyMarkup) {
        form.append("reply_markup", JSON.stringify(replyMarkup));
      }
      res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: "POST",
        signal: controller.signal,
        body: form,
      });
    } else {
      res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          chat_id: chatId,
          text: effectiveHtml,
          parse_mode: "HTML",
          disable_web_page_preview: false,
          ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
        }),
      });
    }

    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number };
    };
    if (!res.ok || !payload.ok) {
      return {
        ok: false,
        error: payload.description
          ? `HTTP ${res.status}: ${payload.description}`
          : `HTTP ${res.status}`,
      };
    }
    return {
      ok: true,
      messageId: payload.result?.message_id,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface PostTelegramOptions {
  root?: string;
  sender?: TelegramSender;
  env?: NodeJS.ProcessEnv;
}

export async function runPostTelegramCommand(
  args: string[],
  options: PostTelegramOptions = {}
): Promise<number> {
  const { flags } = parseArgs(args);
  const dryRun = Boolean(flags["dry-run"]);
  const showStatus = Boolean(flags.status);
  const force = Boolean(flags.force);
  const noRecord = Boolean(flags["no-record"]);
  const requestedSlug = typeof flags.slug === "string" ? flags.slug.trim() : "";

  const projectRoot = getProjectRoot(options.root);
  const socialDir = path.join(projectRoot, "dist-social");
  const queue = collectSocialQueue(socialDir);
  const postedFile = loadSocialPosted(projectRoot);
  const postedSet = new Set(postedFile.telegram.map((entry) => entry.slug));

  if (showStatus) {
    const pending = queue.filter((slug) => !postedSet.has(slug));
    console.log(`텔레그램 자동 게시 현황: 완료 ${postedFile.telegram.length}건 / 대기 ${pending.length}건`);
    if (postedFile.telegram.length > 0) {
      console.log("\n[게시 완료]");
      for (const entry of postedFile.telegram) {
        const msgNote = entry.message_id !== undefined ? ` (message_id=${entry.message_id})` : "";
        console.log(`- ${entry.slug} | ${entry.posted_at}${msgNote}`);
      }
    }
    if (pending.length > 0) {
      console.log("\n[게시 대기 순서]");
      pending.forEach((slug, idx) => {
        console.log(`${idx + 1}. ${slug}`);
      });
    }
    return 0;
  }

  let targetSlug = "";
  if (requestedSlug) {
    const targetPath = path.join(socialDir, `${requestedSlug}.md`);
    if (!fs.existsSync(targetPath)) {
      console.error(`요약본 파일을 찾을 수 없습니다: dist-social/${requestedSlug}.md`);
      return 1;
    }
    if (postedSet.has(requestedSlug) && !force) {
      console.log(`이미 게시된 글이라 건너뜁니다: ${requestedSlug} (재게시하려면 --force)`);
      return 0;
    }
    targetSlug = requestedSlug;
  } else {
    const next = queue.find((slug) => !postedSet.has(slug));
    if (!next) {
      console.log("게시 대기 중인 새 요약본이 없습니다. (모든 글 게시 완료)");
      return 0;
    }
    targetSlug = next;
  }

  const rawMarkdown = fs.readFileSync(path.join(socialDir, `${targetSlug}.md`), "utf8");
  const message = extractTelegramMessage(rawMarkdown);
  if (!message) {
    console.error(`dist-social/${targetSlug}.md에서 "## 텔레그램용" 본문을 찾지 못했습니다.`);
    return 1;
  }

  const rich = buildTelegramRichPayload(message);
  const candidatePhoto = path.join(projectRoot, "public", "og", `${targetSlug}.png`);
  const photoPath = fs.existsSync(candidatePhoto) ? candidatePhoto : undefined;

  if (dryRun) {
    console.log(`[dry-run] 게시 예정 슬러그: ${targetSlug}`);
    console.log(`- 전송 방식: ${photoPath ? `sendPhoto (${path.relative(projectRoot, photoPath)})` : "sendMessage"}`);
    if (rich.postUrl) {
      console.log(`- 인라인 버튼: [${rich.buttonLabel}] -> ${rich.postUrl}`);
    }
    console.log("--- 전송 메시지 미리보기 (HTML) ---");
    console.log(rich.html);
    console.log("-----------------------------------");
    return 0;
  }

  const env = options.env ?? process.env;
  const token = (env.TELEGRAM_BOT_TOKEN ?? "").trim();
  const chatId = (env.TELEGRAM_CHAT_ID ?? "").trim();
  if (!token || !chatId) {
    console.error(
      "TELEGRAM_BOT_TOKEN 또는 TELEGRAM_CHAT_ID 환경변수가 설정되지 않았습니다. .env 또는 GitHub Actions Secrets에 등록한 뒤 실행하세요. (미리보기는 --dry-run)"
    );
    return 1;
  }

  const sender = options.sender ?? defaultTelegramSender;
  const result = await sender({
    token,
    chatId,
    text: message,
    html: rich.html,
    postUrl: rich.postUrl,
    photoPath,
  });
  if (!result.ok) {
    console.error(`텔레그램 전송 실패 (${targetSlug}): ${result.error ?? "알 수 없는 오류"}`);
    return 1;
  }

  if (!noRecord) {
    postedFile.telegram.push({
      slug: targetSlug,
      posted_at: new Date().toISOString(),
      ...(result.messageId !== undefined ? { message_id: result.messageId } : {}),
    });
    saveSocialPosted(postedFile, projectRoot);
  }

  const msgInfo = result.messageId !== undefined ? ` (message_id=${result.messageId})` : "";
  console.log(`텔레그램 자동 게시 완료: ${targetSlug}${msgInfo}`);
  return 0;
}
