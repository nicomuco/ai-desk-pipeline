import fs from "node:fs";
import path from "node:path";
import { GeminiLlmAdapter } from "../adapters/llm/gemini.ts";
import { HybridLlmAdapter } from "../adapters/llm/hybrid.ts";
import { parseArgs } from "../lib/args.ts";
import { createSafeSlug, parseMarkdownDoc, serializeMarkdownDoc } from "../lib/markdown.ts";
import {
  getProjectRoot,
  loadLinks,
  loadSiteConfig,
  loadTopics,
  saveTopics,
} from "../lib/store.ts";

function collectExistingSlugs(root: string, otherTopicSlugs: string[] = []): Set<string> {
  const slugs = new Set<string>(otherTopicSlugs.filter(Boolean));
  for (const relDir of ["content/drafts", "src/content/posts"]) {
    const dir = path.join(root, relDir);
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith(".md")) continue;
      slugs.add(entry.slice(0, -3));
      try {
        const { data } = parseMarkdownDoc(fs.readFileSync(path.join(dir, entry), "utf8"));
        if (typeof data.slug === "string" && data.slug.trim()) {
          slugs.add(data.slug.trim());
        }
      } catch {
        // Ignore broken drafts during slug scanning
      }
    }
  }
  return slugs;
}

export async function runDraftCommand(args: string[], root?: string): Promise<number> {
  const { flags } = parseArgs(args);
  const topicId = typeof flags.topic === "string" ? flags.topic.trim() : "";
  const provider = typeof flags.provider === "string" ? flags.provider.trim() : "hybrid";
  const slugOverride = typeof flags.slug === "string" ? flags.slug.trim() : "";

  if (!topicId) {
    console.error("사용법: npm run pipe -- draft --topic <topic-id> [--provider hybrid|gemini] [--slug <slug>]");
    return 1;
  }
  if (provider !== "hybrid" && provider !== "gemini") {
    console.error(`지원하지 않는 provider입니다: ${provider} (hybrid | gemini)`);
    return 1;
  }

  const projectRoot = getProjectRoot(root);
  const site = loadSiteConfig(projectRoot);
  const topicsFile = loadTopics(projectRoot);
  const linksFile = loadLinks(projectRoot);

  const topic = topicsFile.topics.find((t) => t.id === topicId);
  if (!topic) {
    console.error(`data/topics.yaml에서 토픽을 찾을 수 없습니다: ${topicId}`);
    return 1;
  }
  if (topic.status === "approved" || topic.status === "published") {
    console.error(
      `초안 생성 거부: 이미 ${topic.status} 상태인 토픽입니다 (${topicId}). 수정이 필요하면 src/content/posts/의 글을 직접 편집하거나 새 토픽을 등록하세요.`
    );
    return 1;
  }

  const linkMap = new Map(linksFile.links.map((l) => [l.id, l]));
  const selectedLinks = topic.link_ids
    .map((id) => linkMap.get(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const otherTopicSlugs = topicsFile.topics
    .filter((t) => t.id !== topic.id && t.slug.trim())
    .map((t) => t.slug.trim());
  const existingSlugs = collectExistingSlugs(projectRoot, otherTopicSlugs);
  const candidate = slugOverride || topic.slug || topic.title;
  const slug = createSafeSlug(candidate, topic.id, existingSlugs);

  const today = new Date().toISOString().slice(0, 10);
  const adapter = provider === "gemini" ? new GeminiLlmAdapter() : new HybridLlmAdapter();

  let result;
  try {
    result = await adapter.generateDraft({
      topic,
      links: selectedLinks,
      site,
      slug,
      today,
    });
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }

  const promptPath = path.join(projectRoot, "content", "prompts", `${topic.id}.md`);
  fs.mkdirSync(path.dirname(promptPath), { recursive: true });
  fs.writeFileSync(promptPath, result.promptBundle, "utf8");

  const draftPath = path.join(projectRoot, "content", "drafts", `${slug}.md`);
  fs.mkdirSync(path.dirname(draftPath), { recursive: true });
  const frontmatter = {
    title: topic.title,
    description: topic.summary || `${topic.title} — 공식 문서 기준 비교 정리`,
    slug,
    pubDate: today,
    updatedDate: today,
    category: topic.category,
    tags: topic.keywords.length > 0 ? topic.keywords : [topic.category],
    sources: topic.source_urls,
    links: selectedLinks.map((l) => l.id),
    status: "draft",
    disclosure_mode: "auto",
  };
  fs.writeFileSync(draftPath, serializeMarkdownDoc(frontmatter, result.draftBody), "utf8");

  topic.status = "drafted";
  topic.slug = slug;
  saveTopics(topicsFile, projectRoot);

  console.log(`프롬프트 번들 생성: content/prompts/${topic.id}.md`);
  console.log(`초안 생성: content/drafts/${slug}.md (provider=${provider})`);
  return 0;
}
