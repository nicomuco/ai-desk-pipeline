import { XMLParser } from "fast-xml-parser";

export interface ParsedFeedItem {
  title: string;
  url: string;
  summary: string;
  publishedAt?: string;
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  cdataPropName: "__cdata",
  trimValues: true,
});

function extractText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record.__cdata === "string") return record.__cdata;
    if (typeof record["#text"] === "string") return record["#text"];
  }
  return "";
}

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

export function stripAndTruncate(htmlOrText: string, maxLen = 400): string {
  const decoded = decodeHtmlEntities(htmlOrText);
  const stripped = decoded
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (stripped.length <= maxLen) return stripped;
  return `${stripped.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

export function normalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    parsed.hash = "";
    for (const key of [...parsed.searchParams.keys()]) {
      if (key.toLowerCase().startsWith("utm_")) {
        parsed.searchParams.delete(key);
      }
    }
    let normalized = parsed.toString();
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, "");
      normalized = parsed.toString();
    }
    return normalized;
  } catch {
    return trimmed.replace(/\/+$/, "");
  }
}

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractAtomLink(linkField: unknown): string {
  const candidates = asArray(linkField);
  for (const cand of candidates) {
    if (typeof cand === "string" && cand.trim()) return cand.trim();
    if (cand && typeof cand === "object") {
      const rec = cand as Record<string, unknown>;
      const rel = typeof rec["@_rel"] === "string" ? rec["@_rel"] : "alternate";
      if (rel === "alternate" && typeof rec["@_href"] === "string") {
        return rec["@_href"].trim();
      }
    }
  }
  const first = candidates[0];
  if (first && typeof first === "object") {
    const rec = first as Record<string, unknown>;
    if (typeof rec["@_href"] === "string") return rec["@_href"].trim();
  }
  return "";
}

export function parseFeedXml(xml: string): ParsedFeedItem[] {
  const trimmed = xml.trim();
  if (!trimmed || /^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) {
    throw new Error("유효한 RSS/Atom 피드 XML이 아닙니다 (HTML 응답 감지).");
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = xmlParser.parse(trimmed) as Record<string, unknown>;
  } catch (err) {
    throw new Error(`RSS/Atom 피드 XML 파싱 실패: ${err instanceof Error ? err.message : String(err)}`);
  }

  const results: ParsedFeedItem[] = [];

  // RSS 2.0
  const rssChannel = (parsed.rss as Record<string, unknown> | undefined)?.channel as
    | Record<string, unknown>
    | undefined;
  if (rssChannel) {
    for (const item of asArray<Record<string, unknown>>(
      rssChannel.item as Record<string, unknown> | Record<string, unknown>[]
    )) {
      const title = stripAndTruncate(extractText(item.title), 200);
      const url = extractText(item.link).trim();
      const summary = stripAndTruncate(
        extractText(item.description) || extractText(item["content:encoded"]),
        400
      );
      const publishedAt = extractText(item.pubDate).trim() || undefined;
      if (title && url) {
        results.push({ title, url, summary, publishedAt });
      }
    }
    return results;
  }

  // Atom
  const atomFeed = parsed.feed as Record<string, unknown> | undefined;
  if (atomFeed) {
    for (const entry of asArray<Record<string, unknown>>(
      atomFeed.entry as Record<string, unknown> | Record<string, unknown>[]
    )) {
      const title = stripAndTruncate(extractText(entry.title), 200);
      const url = extractAtomLink(entry.link);
      const summary = stripAndTruncate(
        extractText(entry.summary) || extractText(entry.content),
        400
      );
      const publishedAt =
        extractText(entry.updated).trim() || extractText(entry.published).trim() || undefined;
      if (title && url) {
        results.push({ title, url, summary, publishedAt });
      }
    }
    return results;
  }

  throw new Error("지원하지 않는 RSS/Atom 피드 형식입니다.");
}
