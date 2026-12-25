import fs from "node:fs";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { parseArgs } from "../lib/args.ts";
import { deriveDisclosure, extractLinkTokens } from "../lib/links-token.ts";
import { parseMarkdownDoc } from "../lib/markdown.ts";
import { getProjectRoot, loadLinks, loadSiteConfig } from "../lib/store.ts";

interface CategoryTheme {
  bgStart: string;
  bgEnd: string;
  accent: string;
  accentSoft: string;
  iconLabel: string;
}

const CATEGORY_THEMES: Record<string, CategoryTheme> = {
  "desk-gear": {
    bgStart: "#0f172a",
    bgEnd: "#1e3a5f",
    accent: "#38bdf8",
    accentSoft: "rgba(56, 189, 248, 0.16)",
    iconLabel: "DESK GEAR",
  },
  workflow: {
    bgStart: "#14132a",
    bgEnd: "#2e1065",
    accent: "#a78bfa",
    accentSoft: "rgba(167, 139, 250, 0.18)",
    iconLabel: "WORKFLOW",
  },
  "ai-tools": {
    bgStart: "#0b192c",
    bgEnd: "#1d4ed8",
    accent: "#60a5fa",
    accentSoft: "rgba(96, 165, 250, 0.18)",
    iconLabel: "AI TOOLS",
  },
  productivity: {
    bgStart: "#062c2b",
    bgEnd: "#0f766e",
    accent: "#2dd4bf",
    accentSoft: "rgba(45, 212, 191, 0.16)",
    iconLabel: "PRODUCTIVITY",
  },
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** 한글(전각)과 영문/숫자(반각) 폭을 고려해 제목을 읽기 좋게 최대 3줄로 분할한다. */
function wrapKoreanTitle(title: string, maxUnitsPerLine = 26, maxLines = 3): string[] {
  const words = title.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  let currentUnits = 0;

  const measureUnits = (s: string): number => {
    let units = 0;
    for (const ch of s) {
      units += /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(ch) ? 1.85 : 1.05;
    }
    return units;
  };

  for (const word of words) {
    const wordUnits = measureUnits(word);
    const spaceUnits = current ? 0.6 : 0;
    if (current && currentUnits + spaceUnits + wordUnits > maxUnitsPerLine) {
      lines.push(current);
      if (lines.length === maxLines) {
        lines[maxLines - 1] = lines[maxLines - 1].replace(/[.,:;·\s]+$/, "") + "…";
        return lines;
      }
      current = word;
      currentUnits = wordUnits;
    } else {
      current = current ? `${current} ${word}` : word;
      currentUnits += spaceUnits + wordUnits;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function buildOgSvg(params: {
  title: string;
  categoryLabel: string;
  categoryId: string;
  tags: string[];
  siteTitle: string;
  monetizationBadge: string | null;
}): string {
  const theme = CATEGORY_THEMES[params.categoryId] ?? CATEGORY_THEMES["ai-tools"];
  const titleLines = wrapKoreanTitle(params.title, 28, 3);
  const startY = titleLines.length === 1 ? 305 : titleLines.length === 2 ? 270 : 240;
  const lineHeight = 76;

  const titleSvg = titleLines
    .map(
      (line, idx) =>
        `<text x="78" y="${startY + idx * lineHeight}" font-family="NanumGothic" font-weight="700" font-size="54" fill="#f8fafc">${escapeXml(line)}</text>`
    )
    .join("\n  ");

  const chipTags = params.tags.slice(0, 3);
  let chipX = 78;
  const chipsSvg = chipTags
    .map((tag) => {
      const label = `#${tag}`;
      let approxW = 34;
      for (const ch of label) approxW += /[가-힣]/.test(ch) ? 21 : 12;
      const x = chipX;
      chipX += approxW + 14;
      return `<g>
    <rect x="${x}" y="470" width="${approxW}" height="42" rx="21" fill="${theme.accentSoft}" stroke="${theme.accent}" stroke-opacity="0.45" stroke-width="1.5" />
    <text x="${x + approxW / 2}" y="497" text-anchor="middle" font-family="NanumGothic" font-weight="700" font-size="20" fill="${theme.accent}">${escapeXml(label)}</text>
  </g>`;
    })
    .join("\n  ");

  const adBadgeSvg = params.monetizationBadge
    ? `<g>
    <rect x="912" y="64" width="210" height="44" rx="22" fill="#f59e0b" fill-opacity="0.2" stroke="#fbbf24" stroke-width="1.5" />
    <text x="1017" y="93" text-anchor="middle" font-family="NanumGothic" font-weight="700" font-size="20" fill="#fde68a">${escapeXml(params.monetizationBadge)}</text>
  </g>`
    : "";

  const catBadgeWidth = Math.max(150, params.categoryLabel.length * 24 + 54);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.bgStart}" />
      <stop offset="100%" stop-color="${theme.bgEnd}" />
    </linearGradient>
    <linearGradient id="bar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${theme.accent}" />
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.25" />
    </linearGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#bg)" />
  <circle cx="1090" cy="110" r="240" fill="${theme.accent}" fill-opacity="0.09" />
  <circle cx="100" cy="590" r="200" fill="${theme.accent}" fill-opacity="0.07" />
  <rect x="44" y="34" width="1112" height="562" rx="28" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="1.5" />
  <rect x="78" y="138" width="104" height="5" rx="2.5" fill="url(#bar)" />

  <g>
    <rect x="78" y="64" width="${catBadgeWidth}" height="44" rx="22" fill="${theme.accentSoft}" stroke="${theme.accent}" stroke-width="1.5" />
    <text x="${78 + catBadgeWidth / 2}" y="93" text-anchor="middle" font-family="NanumGothic" font-weight="700" font-size="21" fill="${theme.accent}">${escapeXml(params.categoryLabel)}</text>
  </g>
  ${adBadgeSvg}

  ${titleSvg}

  ${chipsSvg}

  <line x1="78" y1="538" x2="1122" y2="538" stroke="#ffffff" stroke-opacity="0.14" stroke-width="1" />
  <text x="78" y="576" font-family="NanumGothic" font-weight="700" font-size="24" fill="#e2e8f0">${escapeXml(params.siteTitle)}</text>
  <text x="1122" y="576" text-anchor="end" font-family="NanumGothic" font-weight="400" font-size="20" fill="#94a3b8">공식 문서 · 사양 기준 비교 · ${escapeXml(theme.iconLabel)}</text>
</svg>`;
}

export async function runOgCommand(args: string[], root?: string): Promise<number> {
  const { flags } = parseArgs(args);
  const targetSlug = typeof flags.slug === "string" ? flags.slug.trim() : "";

  const projectRoot = getProjectRoot(root);
  const site = loadSiteConfig(projectRoot);
  const linksFile = loadLinks(projectRoot);
  const linkMap = new Map(linksFile.links.map((l) => [l.id, l]));
  const categoryLabelMap = new Map(site.categories.map((c) => [c.id, c.label]));

  const fontsDir = path.join(projectRoot, "cli", "assets", "fonts");
  const fontFiles = ["NanumGothic.ttf", "NanumGothicBold.ttf"]
    .map((f) => path.join(fontsDir, f))
    .filter((f) => fs.existsSync(f));

  if (fontFiles.length === 0) {
    console.error("한글 폰트 파일이 없습니다: cli/assets/fonts/NanumGothic*.ttf");
    return 1;
  }

  const postsDir = path.join(projectRoot, "src", "content", "posts");
  if (!fs.existsSync(postsDir)) {
    console.log("OG 이미지를 생성할 포스트가 없습니다.");
    return 0;
  }

  const outDir = path.join(projectRoot, "public", "og");
  fs.mkdirSync(outDir, { recursive: true });

  const files = targetSlug
    ? [`${targetSlug}.md`]
    : fs.readdirSync(postsDir).filter((f) => f.endsWith(".md")).sort();

  let generated = 0;
  for (const fileName of files) {
    const postPath = path.join(postsDir, fileName);
    if (!fs.existsSync(postPath)) {
      console.error(`포스트를 찾을 수 없습니다: src/content/posts/${fileName}`);
      return 1;
    }

    const { data, content } = parseMarkdownDoc(fs.readFileSync(postPath, "utf8"));
    const slug = typeof data.slug === "string" ? data.slug.trim() : fileName.slice(0, -3);
    const title = String(data.title ?? slug);
    const categoryId = String(data.category ?? "ai-tools");
    const categoryLabel = categoryLabelMap.get(categoryId) ?? categoryId;
    const tags = Array.isArray(data.tags)
      ? data.tags.filter((v): v is string => typeof v === "string")
      : [];
    const fmLinks = Array.isArray(data.links)
      ? data.links.filter((v): v is string => typeof v === "string")
      : [];
    const bodyLinks = extractLinkTokens(content).map((t) => t.id);
    const mode = data.disclosure_mode === "force" ? "force" : "auto";
    const disclosure = deriveDisclosure([...fmLinks, ...bodyLinks], linkMap, mode);

    const monetizationBadge = disclosure.hasCoupang
      ? "쿠팡 파트너스 · 광고"
      : disclosure.showBanner
        ? "제휴 링크 포함"
        : null;

    const svg = buildOgSvg({
      title,
      categoryLabel,
      categoryId,
      tags,
      siteTitle: site.siteTitle,
      monetizationBadge,
    });

    const resvg = new Resvg(svg, {
      font: {
        fontFiles,
        loadSystemFonts: false,
        defaultFontFamily: "NanumGothic",
      },
      fitTo: {
        mode: "width",
        value: 1200,
      },
    });
    const pngData = resvg.render().asPng();
    fs.writeFileSync(path.join(outDir, `${slug}.png`), pngData);
    generated++;
    console.log(`OG 카드 생성: public/og/${slug}.png (${Math.round(pngData.byteLength / 1024)}KB)`);
  }

  console.log(`총 ${generated}장 생성 완료.`);
  return 0;
}
