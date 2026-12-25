import type { LinkItem, SiteConfig, TopicItem } from "../../lib/types.ts";

export interface DraftInput {
  topic: TopicItem;
  links: LinkItem[];
  site: SiteConfig;
  slug: string;
  today: string;
}

export interface DraftResult {
  promptBundle: string;
  draftBody: string;
}

export interface LlmAdapter {
  readonly provider: "hybrid" | "gemini";
  generateDraft(input: DraftInput): Promise<DraftResult>;
}
