import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

export interface PostFrontmatter {
  title: string;
  description: string;
  slug: string;
  pubDate: string;
  updatedDate: string;
  category: string;
  tags: string[];
  sources: string[];
  links: string[];
  status: "draft" | "approved" | "published";
  disclosure_mode?: "auto" | "force";
}

export function normalizeNewlines(input: string): string {
  return input.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

export function parseMarkdownDoc(raw: string): {
  data: Record<string, unknown>;
  content: string;
} {
  const normalized = normalizeNewlines(raw);
  if (!normalized.startsWith("---\n")) {
    return { data: {}, content: normalized };
  }
  const endMarker = normalized.indexOf("\n---", 4);
  if (endMarker === -1) {
    return { data: {}, content: normalized };
  }
  const afterMarker = normalized.slice(endMarker + 4);
  if (afterMarker.length > 0 && !afterMarker.startsWith("\n")) {
    return { data: {}, content: normalized };
  }
  const yamlBlock = normalized.slice(4, endMarker);
  const parsed = parseYaml(yamlBlock);
  const data =
    parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  return {
    data,
    content: afterMarker.replace(/^\n/, ""),
  };
}

export function serializeMarkdownDoc(
  data: Record<string, unknown>,
  content: string
): string {
  const fm = stringifyYaml(data, { lineWidth: 0 }).trimEnd();
  const body = normalizeNewlines(content).replace(/^\n+/, "");
  return `---\n${fm}\n---\n\n${body}`;
}

export function createSafeSlug(
  input: string,
  fallbackId: string,
  existingSlugs: Set<string> = new Set()
): string {
  const ascii = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const base = ascii || fallbackId.toLowerCase().replace(/[^a-z0-9-]+/g, "-") || "post";
  if (!existingSlugs.has(base)) {
    return base;
  }
  let counter = 2;
  while (existingSlugs.has(`${base}-${counter}`)) {
    counter++;
  }
  return `${base}-${counter}`;
}
