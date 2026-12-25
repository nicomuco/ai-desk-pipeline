import { visit } from "unist-util-visit";
import type { DisclosureSummary, LinkItem } from "./types.ts";

export interface LinkToken {
  id: string;
  label?: string;
  raw: string;
}

const TOKEN_SOURCE = /\{\{link:([a-z0-9][a-z0-9-]*)(?:\|([^}]+))?\}\}/;
const VALID_TOKEN_FULL = /^\{\{link:[a-z0-9][a-z0-9-]*(?:\|[^}]+)?\}\}$/;
const ANY_TOKEN_OPEN = /\{\{link:[^}\n]*\}?\}?/g;
const WRAPPED_TOKEN_REGEX = /\[[^\]]*\]\(<?\{\{link:[^)>\n]+\}\}>?\)/g;

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function extractLinkTokens(markdown: string): LinkToken[] {
  const regex = new RegExp(TOKEN_SOURCE.source, "g");
  const tokens: LinkToken[] = [];
  for (const match of markdown.matchAll(regex)) {
    tokens.push({
      id: match[1],
      label: match[2]?.trim() || undefined,
      raw: match[0],
    });
  }
  return tokens;
}

export function detectMalformedLinkTokens(markdown: string): string[] {
  const hits: string[] = [];
  for (const match of markdown.matchAll(ANY_TOKEN_OPEN)) {
    const raw = match[0];
    if (!VALID_TOKEN_FULL.test(raw)) {
      hits.push(raw);
    }
  }
  return hits;
}

export function detectMarkdownWrappedLinkTokens(markdown: string): string[] {
  const matches = markdown.match(WRAPPED_TOKEN_REGEX);
  return matches ? [...matches] : [];
}

export function resolveLinkTarget(link: LinkItem): {
  href: string;
  rel: string;
  isAffiliate: boolean;
} {
  if (link.status === "paused") {
    throw new Error(`중지된(paused) 제휴 링크는 사용할 수 없습니다: ${link.id}`);
  }
  if (link.status === "active") {
    const affiliateUrl = link.affiliate_url.trim();
    if (!affiliateUrl || !isHttpUrl(affiliateUrl)) {
      throw new Error(`active 링크(${link.id})의 affiliate_url이 유효한 http(s) URL이 아닙니다.`);
    }
    return {
      href: affiliateUrl,
      rel: "sponsored noopener noreferrer",
      isAffiliate: true,
    };
  }
  const officialUrl = link.official_url.trim();
  if (!officialUrl || !isHttpUrl(officialUrl)) {
    throw new Error(`링크(${link.id})의 official_url이 유효한 http(s) URL이 아닙니다.`);
  }
  return {
    href: officialUrl,
    rel: "noopener noreferrer",
    isAffiliate: false,
  };
}

export function deriveDisclosure(
  linkIds: string[],
  linkMap: Map<string, LinkItem>,
  disclosureMode: "auto" | "force" = "auto"
): DisclosureSummary {
  const activeLinkIds: string[] = [];
  let hasCoupang = false;
  const seen = new Set<string>();

  for (const id of linkIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const link = linkMap.get(id);
    if (!link || link.status !== "active") continue;
    activeLinkIds.push(id);
    if (link.disclosure_type === "coupang") {
      hasCoupang = true;
    }
  }

  const hasActiveAffiliate = activeLinkIds.length > 0;
  return {
    showBanner: disclosureMode === "force" || hasActiveAffiliate,
    hasActiveAffiliate,
    hasCoupang,
    activeLinkIds,
  };
}

interface MdastNode {
  type: string;
  value?: string;
  url?: string;
  children?: MdastNode[];
  data?: Record<string, unknown>;
}

export function remarkAffiliateLinks(options: { links: LinkItem[] }) {
  const linkMap = new Map(options.links.map((item) => [item.id, item]));

  return (tree: unknown): void => {
    visit(
      tree as MdastNode,
      "text",
      (node: MdastNode, index: number | undefined, parent: MdastNode | undefined) => {
        if (!parent || typeof index !== "number" || !parent.children || typeof node.value !== "string") {
          return;
        }
        if (parent.type === "code" || parent.type === "inlineCode") {
          return;
        }

        const regex = new RegExp(TOKEN_SOURCE.source, "g");
        if (!regex.test(node.value)) {
          return;
        }
        regex.lastIndex = 0;

        const replacements: MdastNode[] = [];
        let lastIndex = 0;

        for (const match of node.value.matchAll(regex)) {
          const matchStart = match.index ?? 0;
          if (matchStart > lastIndex) {
            replacements.push({
              type: "text",
              value: node.value.slice(lastIndex, matchStart),
            });
          }

          const linkId = match[1];
          const label = match[2]?.trim();
          const linkItem = linkMap.get(linkId);
          if (!linkItem) {
            throw new Error(`본문에서 등록되지 않은 링크 ID를 참조했습니다: ${linkId}`);
          }

          const resolved = resolveLinkTarget(linkItem);
          replacements.push({
            type: "link",
            url: resolved.href,
            data: {
              hProperties: {
                href: resolved.href,
                rel: resolved.rel,
                target: "_blank",
              },
            },
            children: [
              {
                type: "text",
                value: label || linkItem.name,
              },
            ],
          });

          lastIndex = matchStart + match[0].length;
        }

        if (lastIndex < node.value.length) {
          replacements.push({
            type: "text",
            value: node.value.slice(lastIndex),
          });
        }

        parent.children.splice(index, 1, ...replacements);
        return index + replacements.length;
      }
    );
  };
}
