import { parseArgs } from "../lib/args.ts";
import { normalizeTitle, normalizeUrl, parseFeedXml } from "../lib/rss.ts";
import { loadSources, loadTopics, saveTopics } from "../lib/store.ts";
import type { TopicItem } from "../lib/types.ts";

function buildNextId(existingIds: Set<string>, dateStamp: string): string {
  let seq = 1;
  while (true) {
    const id = `topic-${dateStamp}-${String(seq).padStart(3, "0")}`;
    if (!existingIds.has(id)) {
      existingIds.add(id);
      return id;
    }
    seq++;
  }
}

export async function runCollectCommand(
  args: string[],
  root?: string,
  fetchImpl: typeof fetch = fetch
): Promise<number> {
  const { flags } = parseArgs(args);
  const dryRun = Boolean(flags["dry-run"]);
  const limitRaw = typeof flags.limit === "string" ? Number(flags.limit) : Number.POSITIVE_INFINITY;
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.floor(limitRaw) : Number.POSITIVE_INFINITY;

  const { sources } = loadSources(root);
  const topicsFile = loadTopics(root);

  const existingIds = new Set(topicsFile.topics.map((t) => t.id));
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();

  for (const topic of topicsFile.topics) {
    seenTitles.add(normalizeTitle(topic.title));
    for (const url of topic.source_urls) {
      seenUrls.add(normalizeUrl(url));
    }
  }

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  const added: TopicItem[] = [];

  for (const source of sources) {
    if (!source.enabled) continue;
    if (added.length >= limit) break;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let xml = "";
    try {
      const response = await fetchImpl(source.url, {
        signal: controller.signal,
        headers: { "User-Agent": "ai-desk-pipeline-collector/0.1" },
      });
      if (!response.ok) {
        console.warn(`[SKIP] ${source.id}: HTTP ${response.status}`);
        continue;
      }
      xml = await response.text();
    } catch (err) {
      console.warn(
        `[SKIP] ${source.id}: 수집 실패 (${err instanceof Error ? err.message : String(err)})`
      );
      continue;
    } finally {
      clearTimeout(timer);
    }

    let items;
    try {
      items = parseFeedXml(xml);
    } catch (err) {
      console.warn(
        `[SKIP] ${source.id}: 파싱 실패 (${err instanceof Error ? err.message : String(err)})`
      );
      continue;
    }

    for (const item of items) {
      if (added.length >= limit) break;
      const normUrl = normalizeUrl(item.url);
      const normTitle = normalizeTitle(item.title);
      if (seenUrls.has(normUrl) || seenTitles.has(normTitle)) continue;

      seenUrls.add(normUrl);
      seenTitles.add(normTitle);

      added.push({
        id: buildNextId(existingIds, dateStamp),
        status: "queued",
        title: item.title,
        category: source.category,
        keywords: [],
        summary: item.summary,
        source_urls: [item.url],
        link_ids: [],
        priority: 2,
        slug: "",
        created_at: now.toISOString(),
      });
    }
  }

  if (added.length === 0) {
    console.log("새로 추가할 글감이 없습니다.");
    return 0;
  }

  if (dryRun) {
    console.log(`[dry-run] 추가 예정 글감 ${added.length}건:`);
    for (const topic of added) {
      console.log(`- ${topic.id} [${topic.category}] ${topic.title}`);
    }
    return 0;
  }

  saveTopics({ topics: [...topicsFile.topics, ...added] }, root);
  console.log(`글감 ${added.length}건을 data/topics.yaml에 추가했습니다.`);
  return 0;
}
