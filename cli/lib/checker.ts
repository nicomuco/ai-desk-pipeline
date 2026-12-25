import fs from "node:fs";
import path from "node:path";
import {
  deriveDisclosure,
  detectMalformedLinkTokens,
  detectMarkdownWrappedLinkTokens,
  extractLinkTokens,
} from "./links-token.ts";
import { normalizeNewlines, parseMarkdownDoc } from "./markdown.ts";
import { getProjectRoot, loadLinks, loadSiteConfig } from "./store.ts";
import type { LinkItem, SiteConfig } from "./types.ts";

export interface CheckIssue {
  file: string;
  rule: string;
  message: string;
}

const REQUIRED_FIELDS = [
  "title",
  "description",
  "slug",
  "pubDate",
  "updatedDate",
  "category",
  "tags",
  "sources",
  "links",
  "status",
] as const;

const REQUIRED_HEADING_KEYWORDS = [
  "핵심 요약",
  "비교표",
  "장단점",
  "추천 대상",
  "출처",
] as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isValidCalendarDate(text: string): boolean {
  if (!DATE_RE.test(text)) return false;
  const parsed = new Date(`${text}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === text;
}

export function checkMarkdownFile(
  filePath: string,
  rawContent: string,
  ctx: { site: SiteConfig; linkMap: Map<string, LinkItem>; target: "drafts" | "posts" }
): CheckIssue[] {
  const issues: CheckIssue[] = [];
  let data: Record<string, unknown>;
  let content: string;
  try {
    const parsed = parseMarkdownDoc(rawContent);
    data = parsed.data;
    content = parsed.content;
  } catch (err) {
    return [
      {
        file: filePath,
        rule: "invalid-frontmatter",
        message: `frontmatter YAML 파싱 실패: ${err instanceof Error ? err.message : String(err)}`,
      },
    ];
  }
  const body = normalizeNewlines(content);

  // 1. Required frontmatter fields
  for (const field of REQUIRED_FIELDS) {
    const val = data[field];
    const missing =
      val === undefined ||
      val === null ||
      (typeof val === "string" && val.trim() === "");
    if (missing) {
      issues.push({
        file: filePath,
        rule: "missing-frontmatter",
        message: `필수 frontmatter 필드가 누락되었습니다: ${field}`,
      });
    }
  }

  for (const dateField of ["pubDate", "updatedDate"] as const) {
    const val = data[dateField];
    if (val !== undefined && val !== null) {
      const text = val instanceof Date ? val.toISOString().slice(0, 10) : String(val).trim();
      if (!isValidCalendarDate(text)) {
        issues.push({
          file: filePath,
          rule: "invalid-date",
          message: `${dateField}은(는) 유효한 YYYY-MM-DD 날짜여야 합니다 (현재: ${text})`,
        });
      }
    }
  }

  const allowedCategories = new Set(ctx.site.categories.map((c) => c.id));
  if (typeof data.category === "string" && data.category.trim() && !allowedCategories.has(data.category.trim())) {
    issues.push({
      file: filePath,
      rule: "invalid-category",
      message: `허용되지 않은 category입니다: "${data.category}" (허용: ${[...allowedCategories].join(", ")})`,
    });
  }

  if (data.tags !== undefined && (!Array.isArray(data.tags) || data.tags.some((v) => typeof v !== "string"))) {
    issues.push({
      file: filePath,
      rule: "invalid-frontmatter",
      message: "tags는 문자열 배열이어야 합니다.",
    });
  }
  if (
    data.sources !== undefined &&
    (!Array.isArray(data.sources) || data.sources.some((v) => typeof v !== "string" || !isHttpUrl(v)))
  ) {
    issues.push({
      file: filePath,
      rule: "invalid-frontmatter",
      message: "sources는 유효한 http(s) URL 문자열 배열이어야 합니다.",
    });
  }
  if (data.links !== undefined && (!Array.isArray(data.links) || data.links.some((v) => typeof v !== "string"))) {
    issues.push({
      file: filePath,
      rule: "invalid-frontmatter",
      message: "links는 문자열 배열이어야 합니다.",
    });
  }

  const disclosureMode = data.disclosure_mode ?? "auto";
  if (disclosureMode !== "auto" && disclosureMode !== "force") {
    issues.push({
      file: filePath,
      rule: "invalid-disclosure-mode",
      message: `disclosure_mode는 auto 또는 force여야 합니다 (현재: ${String(disclosureMode)})`,
    });
  }

  if (
    ctx.target === "posts" &&
    data.status !== "approved" &&
    data.status !== "published"
  ) {
    issues.push({
      file: filePath,
      rule: "invalid-status",
      message: `posts 폴더의 글 status는 approved 또는 published여야 합니다 (현재: ${String(data.status)})`,
    });
  }

  // 2. Link token validation, malformed token & wrapped token prohibition
  const malformed = detectMalformedLinkTokens(body);
  for (const hit of malformed) {
    issues.push({
      file: filePath,
      rule: "malformed-link-token",
      message: `잘못된 링크 토큰 형식입니다 (소문자·숫자·하이픈 ID 및 닫는 중괄호 필수): ${hit}`,
    });
  }

  const wrapped = detectMarkdownWrappedLinkTokens(body);
  for (const hit of wrapped) {
    issues.push({
      file: filePath,
      rule: "wrapped-link-token",
      message: `Markdown 링크 내부에 토큰을 넣지 마세요. 단독 {{link:id}} 또는 {{link:id|텍스트}} 형식을 사용하세요: ${hit}`,
    });
  }

  const fmLinks = Array.isArray(data.links)
    ? data.links.filter((v): v is string => typeof v === "string")
    : [];
  const bodyTokens = extractLinkTokens(body);
  const allLinkIds = new Set<string>([...fmLinks, ...bodyTokens.map((t) => t.id)]);

  for (const id of allLinkIds) {
    const item = ctx.linkMap.get(id);
    if (!item) {
      issues.push({
        file: filePath,
        rule: "unknown-link",
        message: `data/links.yaml에 등록되지 않은 링크 ID입니다: ${id}`,
      });
      continue;
    }
    if (item.status === "paused") {
      issues.push({
        file: filePath,
        rule: "paused-link",
        message: `중지된(paused) 링크 ID를 참조했습니다: ${id}`,
      });
    }
    if (item.status === "active" && !isHttpUrl(item.affiliate_url)) {
      issues.push({
        file: filePath,
        rule: "invalid-active-link",
        message: `active 링크(${id})의 affiliate_url이 유효한 http(s) URL이 아닙니다.`,
      });
    }
  }

  // 3. Disclosure SoT sanity check (cannot bypass banner when active links exist)
  const effectiveMode = disclosureMode === "force" ? "force" : "auto";
  const disclosure = deriveDisclosure([...allLinkIds], ctx.linkMap, effectiveMode);
  if (disclosure.hasActiveAffiliate && !disclosure.showBanner) {
    issues.push({
      file: filePath,
      rule: "missing-disclosure",
      message: "active 제휴 링크가 포함되었으나 고지 배너가 비활성화되어 있습니다.",
    });
  }

  // 4. Forbidden phrases
  for (const phrase of ctx.site.forbiddenPhrases) {
    if (
      body.includes(phrase) ||
      String(data.title ?? "").includes(phrase) ||
      String(data.description ?? "").includes(phrase)
    ) {
      issues.push({
        file: filePath,
        rule: "forbidden-phrase",
        message: `금지어/거짓 체험·과장 표현이 감지되었습니다: "${phrase}"`,
      });
    }
  }

  // 5. Required Korean headings
  const headingLines = body
    .split("\n")
    .filter((line) => /^#{2,4}\s+/.test(line.trim()))
    .join(" ");

  for (const keyword of REQUIRED_HEADING_KEYWORDS) {
    if (!headingLines.includes(keyword)) {
      issues.push({
        file: filePath,
        rule: "missing-section",
        message: `필수 섹션 제목이 누락되었습니다: "${keyword}"`,
      });
    }
  }

  return issues;
}

export function checkAll(options: {
  target: "drafts" | "posts" | "all";
  slug?: string;
  root?: string;
}): CheckIssue[] {
  const root = getProjectRoot(options.root);
  const site = loadSiteConfig(root);
  const linksFile = loadLinks(root);
  const linkMap = new Map(linksFile.links.map((l) => [l.id, l]));

  const targets: Array<{ kind: "drafts" | "posts"; dir: string }> = [];
  if (options.target === "drafts" || options.target === "all") {
    targets.push({ kind: "drafts", dir: path.join(root, "content", "drafts") });
  }
  if (options.target === "posts" || options.target === "all") {
    targets.push({ kind: "posts", dir: path.join(root, "src", "content", "posts") });
  }

  const issues: CheckIssue[] = [];
  const seenSlugs = new Map<string, string>();

  for (const target of targets) {
    if (!fs.existsSync(target.dir)) continue;
    const files = fs
      .readdirSync(target.dir)
      .filter((name) => name.endsWith(".md"))
      .sort();

    for (const fileName of files) {
      const fullPath = path.join(target.dir, fileName);
      const relPath = path.relative(root, fullPath).replace(/\\/g, "/");
      const raw = fs.readFileSync(fullPath, "utf8");
      let docSlug = fileName.slice(0, -3);
      try {
        const { data } = parseMarkdownDoc(raw);
        if (typeof data.slug === "string" && data.slug.trim()) {
          docSlug = data.slug.trim();
        }
      } catch {
        // Defer YAML syntax error reporting to checkMarkdownFile below
      }

      if (options.slug && docSlug !== options.slug && fileName !== `${options.slug}.md`) {
        continue;
      }

      const prevFile = seenSlugs.get(docSlug);
      if (prevFile) {
        issues.push({
          file: relPath,
          rule: "duplicate-slug",
          message: `중복된 slug입니다: "${docSlug}" (기존 파일: ${prevFile})`,
        });
      } else {
        seenSlugs.set(docSlug, relPath);
      }

      issues.push(
        ...checkMarkdownFile(relPath, raw, { site, linkMap, target: target.kind })
      );
    }
  }

  return issues;
}
