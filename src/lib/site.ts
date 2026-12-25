import { loadLinks, loadSiteConfig } from "../../cli/lib/store.ts";

export function getSiteData() {
  const site = loadSiteConfig();
  const links = loadLinks().links;
  const linkMap = new Map(links.map((l) => [l.id, l]));
  return { site, links, linkMap };
}

export function withBase(subPath: string, base: string): string {
  const cleanBase = base.trim() ? `/${base.trim().replace(/^\/+|\/+$/g, "")}` : "";
  const cleanPath = subPath.replace(/^\/+/, "");
  if (!cleanPath) {
    return cleanBase ? `${cleanBase}/` : "/";
  }
  return cleanBase ? `${cleanBase}/${cleanPath}` : `/${cleanPath}`;
}

export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
