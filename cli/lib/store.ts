import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { z } from "zod";
import type {
  LinksFile,
  SiteConfig,
  SocialPostedFile,
  SourcesFile,
  TopicsFile,
} from "./types.ts";

const HttpUrlSchema = z.string().refine(
  (value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  },
  { message: "유효한 http(s) URL이어야 합니다." }
);

const TopicCategorySchema = z.enum(["ai-tools", "productivity", "desk-gear", "workflow"]);

export const SiteConfigSchema: z.ZodType<SiteConfig> = z.object({
  siteTitle: z.string().min(1),
  siteDescription: z.string().min(1),
  siteUrl: HttpUrlSchema,
  base: z.string(),
  author: z.string().min(1),
  locale: z.string().min(1),
  disclosureTexts: z.object({
    general: z.string().min(1),
    coupang: z.string().min(1),
  }),
  forbiddenPhrases: z.array(z.string().min(1)),
  categories: z.array(
    z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      description: z.string(),
    })
  ),
});

export const SourcesFileSchema: z.ZodType<SourcesFile> = z.object({
  sources: z.array(
    z.object({
      id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
      name: z.string().min(1),
      url: HttpUrlSchema,
      category: TopicCategorySchema,
      enabled: z.boolean(),
    })
  ),
});

const LinkItemSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  name: z.string().min(1),
  category: z.enum(["saas", "hardware", "book", "other"]),
  provider: z.enum(["manual", "coupang", "partnerstack", "impact", "amazon"]),
  status: z.enum(["active", "paused", "pending_affiliate"]),
  affiliate_url: z.string(),
  official_url: HttpUrlSchema,
  disclosure_type: z.enum(["none", "saas", "coupang", "general"]),
  price_note: z.string(),
  commission_note: z.string(),
  last_checked_at: z.string(),
});

export const LinksFileSchema: z.ZodType<LinksFile> = z
  .object({
    links: z.array(LinkItemSchema),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.links.forEach((item, index) => {
      if (seen.has(item.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["links", index, "id"],
          message: `중복된 링크 ID입니다: ${item.id}`,
        });
      }
      seen.add(item.id);

      if (item.status === "active") {
        const trimmed = item.affiliate_url.trim();
        let valid = false;
        try {
          const parsed = new URL(trimmed);
          valid = parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
          valid = false;
        }
        if (!valid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["links", index, "affiliate_url"],
            message: `status가 active인 링크(${item.id})는 유효한 http(s) affiliate_url이 필수입니다.`,
          });
        }
      }
    });
  });

const TopicItemSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  status: z.enum(["queued", "drafted", "approved", "published", "skipped"]),
  title: z.string().min(1),
  category: TopicCategorySchema,
  keywords: z.array(z.string()),
  summary: z.string(),
  source_urls: z.array(z.string()),
  link_ids: z.array(z.string()),
  priority: z.number().int().min(1),
  slug: z.string(),
  created_at: z.string().min(1),
});

export const TopicsFileSchema: z.ZodType<TopicsFile> = z
  .object({
    topics: z.array(TopicItemSchema),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.topics.forEach((item, index) => {
      if (seen.has(item.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["topics", index, "id"],
          message: `중복된 토픽 ID입니다: ${item.id}`,
        });
      }
      seen.add(item.id);
    });
  });

export function getProjectRoot(override?: string): string {
  return override ? path.resolve(override) : process.cwd();
}

export function loadYamlValidated<T>(filePath: string, schema: z.ZodType<T>): T {
  const raw = fs.readFileSync(filePath, "utf8");
  let parsed: unknown;
  try {
    parsed = parseYaml(raw);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`YAML 파싱 오류 (${filePath}): ${detail}`);
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".") || "<root>"}: ${issue.message}`)
      .join("; ");
    throw new Error(`YAML 스키마 오류 (${filePath}): ${issues}`);
  }
  return result.data;
}

export function saveYamlAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    `.${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`
  );
  const content = stringifyYaml(data, { lineWidth: 0 });
  try {
    fs.writeFileSync(tmpPath, content, "utf8");
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    if (fs.existsSync(tmpPath)) {
      fs.unlinkSync(tmpPath);
    }
    throw err;
  }
}

export function loadSiteConfig(root?: string): SiteConfig {
  return loadYamlValidated(path.join(getProjectRoot(root), "config", "site.yaml"), SiteConfigSchema);
}

export function loadSources(root?: string): SourcesFile {
  return loadYamlValidated(path.join(getProjectRoot(root), "data", "sources.yaml"), SourcesFileSchema);
}

export function loadLinks(root?: string): LinksFile {
  return loadYamlValidated(path.join(getProjectRoot(root), "data", "links.yaml"), LinksFileSchema);
}

export function saveLinks(data: LinksFile, root?: string): void {
  const validated = LinksFileSchema.parse(data);
  saveYamlAtomic(path.join(getProjectRoot(root), "data", "links.yaml"), validated);
}

export function loadTopics(root?: string): TopicsFile {
  return loadYamlValidated(path.join(getProjectRoot(root), "data", "topics.yaml"), TopicsFileSchema);
}

export function saveTopics(data: TopicsFile, root?: string): void {
  const validated = TopicsFileSchema.parse(data);
  saveYamlAtomic(path.join(getProjectRoot(root), "data", "topics.yaml"), validated);
}

export const SocialPostedFileSchema: z.ZodType<SocialPostedFile> = z.object({
  telegram: z.array(
    z.object({
      slug: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
      posted_at: z.string().min(1),
      message_id: z.number().int().optional(),
    })
  ),
});

export function loadSocialPosted(root?: string): SocialPostedFile {
  const filePath = path.join(getProjectRoot(root), "data", "social-posted.yaml");
  if (!fs.existsSync(filePath)) {
    return { telegram: [] };
  }
  return loadYamlValidated(filePath, SocialPostedFileSchema);
}

export function saveSocialPosted(data: SocialPostedFile, root?: string): void {
  const validated = SocialPostedFileSchema.parse(data);
  saveYamlAtomic(path.join(getProjectRoot(root), "data", "social-posted.yaml"), validated);
}
