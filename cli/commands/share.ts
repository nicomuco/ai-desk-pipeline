import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "../lib/args.ts";
import { deriveDisclosure, extractLinkTokens } from "../lib/links-token.ts";
import { parseMarkdownDoc } from "../lib/markdown.ts";
import { getProjectRoot, loadLinks, loadSiteConfig } from "../lib/store.ts";
import type { LinkItem } from "../lib/types.ts";

function renderLinkTokensAsText(text: string, linkMap: Map<string, LinkItem>): string {
  return text.replace(
    /\{\{link:([a-z0-9][a-z0-9-]*)(?:\|([^}]+))?\}\}/g,
    (_full, id: string, label?: string) => {
      const trimmedLabel = label?.trim();
      if (trimmedLabel) return trimmedLabel;
      return linkMap.get(id)?.name ?? id;
    }
  );
}

/** SNS 붙여넣기 시 마크다운 기호(**, *, `, 링크)가 그대로 보이지 않도록 평문으로 정리한다. */
function stripMarkdownFormatting(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function buildPostUrl(siteUrl: string, base: string, slug: string): string {
  const cleanSite = siteUrl.replace(/\/+$/, "");
  const cleanBase = base.trim() ? `/${base.trim().replace(/^\/+|\/+$/g, "")}` : "";
  return `${cleanSite}${cleanBase}/posts/${slug}/`;
}

function extractSummaryBullets(body: string): string[] {
  const match = body.match(/##\s*핵심 요약\s*\n([\s\S]*?)(?=\n##\s|$)/);
  if (!match) return [];
  return match[1]
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2).trim())
    .slice(0, 3);
}

function extractRecommendBullets(body: string): string[] {
  const match = body.match(/###\s*이런 분께 추천\s*\n([\s\S]*?)(?=\n##\s|\n###\s|$)/);
  if (!match) return [];
  return match[1]
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2).trim())
    .slice(0, 3);
}

function buildHashtags(tags: string[], showAd: boolean): string {
  const normalized: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags) {
    const cleaned = raw.replace(/\s+/g, "").replace(/[^0-9A-Za-z가-힣_]/g, "");
    if (!cleaned || seen.has(cleaned.toLowerCase())) continue;
    seen.add(cleaned.toLowerCase());
    normalized.push(`#${cleaned}`);
    if (normalized.length >= 4) break;
  }
  if (showAd && !seen.has("광고")) {
    normalized.push("#광고");
  }
  return normalized.join(" ");
}

function buildHookLine(title: string, category: string): string {
  const shortTopic = title.includes(":") ? title.split(":")[0].trim() : title.trim();
  if (category === "desk-gear") {
    return `${shortTopic}, 어떤 기준으로 골라야 후회가 적을까요?`;
  }
  if (category === "workflow") {
    return `${shortTopic}, 처음 시작할 때 핵심만 정리했습니다.`;
  }
  return `${shortTopic}, 선택 전에 꼭 비교해 볼 기준입니다.`;
}

function formatMonetizationLabel(
  showBanner: boolean,
  hasCoupang: boolean
): string {
  if (hasCoupang) return "쿠팡 파트너스 (수익형)";
  if (showBanner) return "SaaS 제휴 (수익형)";
  return "일반 정보 (유입·신뢰용)";
}

interface ShareSummaryMeta {
  slug: string;
  title: string;
  category: string;
  postUrl: string;
  showBanner: boolean;
  hasCoupang: boolean;
  updatedDate: string;
}

function buildIndexMarkdown(items: ShareSummaryMeta[]): string {
  const revenueItems = items.filter((i) => i.showBanner);
  const infoItems = items.filter((i) => !i.showBanner);

  // 광고 피로도를 줄이기 위해 수익형 2편 -> 정보형 1편 순서로 교차 편성
  const schedule: ShareSummaryMeta[] = [];
  let ri = 0;
  let ii = 0;
  while (ri < revenueItems.length || ii < infoItems.length) {
    if (ri < revenueItems.length) schedule.push(revenueItems[ri++]);
    if (ri < revenueItems.length) schedule.push(revenueItems[ri++]);
    if (ii < infoItems.length) schedule.push(infoItems[ii++]);
  }

  const scheduleRows = schedule
    .map(
      (item, idx) =>
        `| Day ${idx + 1} | [${item.title}](./${item.slug}.md) | \`${item.category}\` | ${formatMonetizationLabel(item.showBanner, item.hasCoupang)} | [원문](${item.postUrl}) |`
    )
    .join("\n");

  return `# SNS 초기 유입 배포 허브 (\`dist-social/\`)

총 **${items.length}편** (수익형 **${revenueItems.length}편** · 일반 정보 **${infoItems.length}편**)

> 각 문서는 **텔레그램 / X(트위터) / 스레드·인스타 / 네이버 블로그·카페·브런치** 4개 채널별로 바로 복사·붙여넣기 할 수 있는 평문 요약본을 포함합니다.

## 게시 전 필수 체크리스트

- [ ] **쿠팡 파트너스 채널 등록**: 쿠팡 파트너스 글을 올릴 **실제 SNS/블로그/채널 URL**을 쿠팡 파트너스 마이페이지에 먼저 등록했는지 확인
- [ ] **제휴 고지 유지**: 수익형 글의 \`[제휴 링크 포함]\`, \`#광고\`, 쿠팡 공식 문구를 삭제하지 않고 그대로 게시
- [ ] **과장 문구 금지**: 본문에 개인 체험을 꾸며내는 문장("직접 써보니" 등)을 임의로 덧붙이지 않기
- [ ] **링크 동작 확인**: 원문 URL 클릭 시 200 응답 및 제휴 카드 표시 확인

## 추천 초기 배포 순서 (수익형 2 : 정보형 1 교차 편성)

| 일정 | 요약본 파일 | 카테고리 | 구분 | 라이브 글 |
| --- | --- | --- | --- | --- |
${scheduleRows}

## 갱신 명령어

\`\`\`bash
npm run pipe -- share --all
\`\`\`
`;
}

export async function runShareCommand(args: string[], root?: string): Promise<number> {
  const { flags } = parseArgs(args);
  const slug = typeof flags.slug === "string" ? flags.slug.trim() : "";
  const all = Boolean(flags.all);

  if (!slug && !all) {
    console.error("사용법: npm run pipe -- share --slug <slug> | --all");
    return 1;
  }

  const projectRoot = getProjectRoot(root);
  const site = loadSiteConfig(projectRoot);
  const linksFile = loadLinks(projectRoot);
  const linkMap = new Map(linksFile.links.map((l) => [l.id, l]));

  const postsDir = path.join(projectRoot, "src", "content", "posts");
  if (!fs.existsSync(postsDir)) {
    console.log("생성할 승인/발행 글이 없습니다.");
    return 0;
  }

  const targetFiles = all
    ? fs.readdirSync(postsDir).filter((f) => f.endsWith(".md")).sort()
    : [`${slug}.md`];

  const socialDir = path.join(projectRoot, "dist-social");
  fs.mkdirSync(socialDir, { recursive: true });

  const generatedMeta: ShareSummaryMeta[] = [];
  let count = 0;
  for (const fileName of targetFiles) {
    const postPath = path.join(postsDir, fileName);
    if (!fs.existsSync(postPath)) {
      console.error(`포스트를 찾을 수 없습니다: src/content/posts/${fileName}`);
      return 1;
    }

    const { data, content } = parseMarkdownDoc(fs.readFileSync(postPath, "utf8"));
    const postSlug = typeof data.slug === "string" ? data.slug.trim() : fileName.slice(0, -3);
    const title = String(data.title ?? postSlug);
    const description = stripMarkdownFormatting(String(data.description ?? ""));
    const category = String(data.category ?? "general");
    const updatedDate = String(data.updatedDate ?? data.pubDate ?? "");
    const tags = Array.isArray(data.tags)
      ? data.tags.filter((v): v is string => typeof v === "string")
      : [];
    const fmLinks = Array.isArray(data.links)
      ? data.links.filter((v): v is string => typeof v === "string")
      : [];
    const tokenLinks = extractLinkTokens(content).map((t) => t.id);
    const mode = data.disclosure_mode === "force" ? "force" : "auto";
    const disclosure = deriveDisclosure([...fmLinks, ...tokenLinks], linkMap, mode);

    const postUrl = buildPostUrl(site.siteUrl, site.base, postSlug);
    const bullets = extractSummaryBullets(content).map((b) =>
      stripMarkdownFormatting(renderLinkTokensAsText(b, linkMap))
    );
    const recommendBullets = extractRecommendBullets(content).map((b) =>
      stripMarkdownFormatting(renderLinkTokensAsText(b, linkMap))
    );
    const bulletBlock =
      bullets.length > 0 ? bullets.map((b) => `- ${b}`).join("\n") : `- ${description}`;
    const recommendBlock =
      recommendBullets.length > 0
        ? `\n\n추천 대상:\n${recommendBullets.map((b) => `- ${b}`).join("\n")}`
        : "";

    const adPrefix = disclosure.showBanner ? "[제휴 링크 포함] " : "";
    const hashtags = buildHashtags(tags, disclosure.showBanner);
    const hashtagLine = hashtags ? `\n${hashtags}` : "";
    const hookLine = buildHookLine(title, category);
    const coupangLine = disclosure.hasCoupang ? `\n\n${site.disclosureTexts.coupang}` : "";
    const monetization = formatMonetizationLabel(disclosure.showBanner, disclosure.hasCoupang);

    const output = `# 공유 요약본: ${title}

- 카테고리: \`${category}\`
- 구분: ${monetization}
- 원문 URL: ${postUrl}
- 기준일: ${updatedDate || "미기재"}

## 텔레그램용
${adPrefix}${title}

${bulletBlock}

전체 비교 보기: ${postUrl}${coupangLine}

## X / 스레드용
${adPrefix}${title}
${bullets[0] ?? description}
${postUrl}${hashtagLine}${coupangLine}

## 스레드 · 인스타 캡션용
${adPrefix}${hookLine}

${bulletBlock}

자세한 비교표·체크리스트는 아래 글에서 확인하세요.
${postUrl}${hashtagLine}${coupangLine}

## 네이버 블로그 · 카페 · 브런치 요약용
${adPrefix}${title}

${description}

핵심 요약:
${bulletBlock}${recommendBlock}

원문 전체 보기: ${postUrl}${hashtagLine}${coupangLine}
`;

    fs.writeFileSync(path.join(socialDir, `${postSlug}.md`), output, "utf8");
    generatedMeta.push({
      slug: postSlug,
      title,
      category,
      postUrl,
      showBanner: disclosure.showBanner,
      hasCoupang: disclosure.hasCoupang,
      updatedDate,
    });
    count++;
    console.log(`공유 요약본 생성: dist-social/${postSlug}.md (광고표기=${disclosure.showBanner})`);
  }

  if (all && generatedMeta.length > 0) {
    fs.writeFileSync(path.join(socialDir, "INDEX.md"), buildIndexMarkdown(generatedMeta), "utf8");
    console.log(`배포 인덱스 생성: dist-social/INDEX.md (${generatedMeta.length}편)`);
  }

  return count > 0 ? 0 : 0;
}
