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
    const description = String(data.description ?? "");
    const fmLinks = Array.isArray(data.links)
      ? data.links.filter((v): v is string => typeof v === "string")
      : [];
    const tokenLinks = extractLinkTokens(content).map((t) => t.id);
    const mode = data.disclosure_mode === "force" ? "force" : "auto";
    const disclosure = deriveDisclosure([...fmLinks, ...tokenLinks], linkMap, mode);

    const postUrl = buildPostUrl(site.siteUrl, site.base, postSlug);
    const bullets = extractSummaryBullets(content).map((b) =>
      renderLinkTokensAsText(b, linkMap)
    );
    const bulletBlock =
      bullets.length > 0 ? bullets.map((b) => `- ${b}`).join("\n") : `- ${description}`;

    const adPrefix = disclosure.showBanner ? "[제휴 링크 포함] " : "";
    const adTag = disclosure.showBanner ? " #광고" : "";
    const coupangLine = disclosure.hasCoupang ? `\n\n${site.disclosureTexts.coupang}` : "";

    const output = `# 공유 요약본: ${title}

## 텔레그램용
${adPrefix}${title}

${bulletBlock}

전체 비교 보기: ${postUrl}${coupangLine}

## X / 스레드용
${adPrefix}${title}
${bullets[0] ?? description}
${postUrl}${adTag}
`;

    fs.writeFileSync(path.join(socialDir, `${postSlug}.md`), output, "utf8");
    count++;
    console.log(`공유 요약본 생성: dist-social/${postSlug}.md (광고표기=${disclosure.showBanner})`);
  }

  return count > 0 ? 0 : 0;
}
