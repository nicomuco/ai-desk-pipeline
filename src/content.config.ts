import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const posts = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/posts" }),
  schema: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    slug: z.string().min(1),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date(),
    category: z.enum(["ai-tools", "productivity", "desk-gear", "workflow"]),
    tags: z.array(z.string()),
    sources: z.array(z.string()),
    links: z.array(z.string()),
    status: z.enum(["approved", "published"]),
    disclosure_mode: z.enum(["auto", "force"]).default("auto"),
  }),
});

export const collections = { posts };
