import { parseArgs } from "../lib/args.ts";
import { loadLinks, saveLinks } from "../lib/store.ts";
import type {
  DisclosureType,
  LinkCategory,
  LinkItem,
  LinkProvider,
  LinkStatus,
} from "../lib/types.ts";

export interface UrlCheckResult {
  url: string;
  ok: boolean;
  status: number | null;
  redirectedTo?: string;
  error?: string;
}

export async function checkSingleUrl(
  url: string,
  timeoutMs = 8000
): Promise<UrlCheckResult> {
  const attempt = async (method: "HEAD" | "GET"): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        method,
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": "ai-desk-pipeline-link-checker/0.1",
        },
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let response = await attempt("HEAD");
    if (response.status === 405 || response.status === 403 || response.status === 501) {
      response = await attempt("GET");
    }
    const ok = response.status >= 200 && response.status < 400;
    const redirectedTo = response.redirected && response.url !== url ? response.url : undefined;
    return {
      url,
      ok,
      status: response.status,
      ...(redirectedTo ? { redirectedTo } : {}),
    };
  } catch (err) {
    return {
      url,
      ok: false,
      status: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function inferDisclosureType(category: LinkCategory, provider: LinkProvider): DisclosureType {
  if (provider === "coupang") return "coupang";
  if (category === "saas") return "saas";
  return "general";
}

export async function runLinksCommand(args: string[], root?: string): Promise<number> {
  const { positional, flags } = parseArgs(args);
  const sub = positional[0] ?? "list";

  if (sub === "list") {
    const { links } = loadLinks(root);
    if (links.length === 0) {
      console.log("등록된 제휴 링크가 없습니다.");
      return 0;
    }
    for (const link of links) {
      console.log(
        `[${link.status}] ${link.id} | ${link.name} (${link.category}/${link.provider}) | 고지:${link.disclosure_type} | ${link.status === "active" ? link.affiliate_url : link.official_url}`
      );
    }
    return 0;
  }

  if (sub === "add") {
    const id = typeof flags.id === "string" ? flags.id.trim() : "";
    const name = typeof flags.name === "string" ? flags.name.trim() : "";
    const category = (typeof flags.category === "string" ? flags.category.trim() : "saas") as LinkCategory;
    const provider = (typeof flags.provider === "string" ? flags.provider.trim() : "manual") as LinkProvider;
    const status = (typeof flags.status === "string" ? flags.status.trim() : "pending_affiliate") as LinkStatus;
    const officialUrl = typeof flags["official-url"] === "string" ? flags["official-url"].trim() : "";
    const affiliateUrl = typeof flags["affiliate-url"] === "string" ? flags["affiliate-url"].trim() : "";
    const disclosureType = (
      typeof flags["disclosure-type"] === "string"
        ? flags["disclosure-type"].trim()
        : inferDisclosureType(category, provider)
    ) as DisclosureType;
    const priceNote = typeof flags["price-note"] === "string" ? flags["price-note"].trim() : "";
    const commissionNote =
      typeof flags["commission-note"] === "string" ? flags["commission-note"].trim() : "";

    if (!id || !name || !officialUrl) {
      console.error(
        "사용법: npm run pipe -- links add --id <id> --name <이름> --official-url <URL> [--category saas|hardware|book|other] [--provider manual|coupang|...] [--status pending_affiliate|active|paused] [--affiliate-url <URL>]"
      );
      return 1;
    }

    const data = loadLinks(root);
    const nextItem: LinkItem = {
      id,
      name,
      category,
      provider,
      status,
      affiliate_url: affiliateUrl,
      official_url: officialUrl,
      disclosure_type: disclosureType,
      price_note: priceNote,
      commission_note: commissionNote,
      last_checked_at: todayIso(),
    };

    try {
      saveLinks({ links: [...data.links, nextItem] }, root);
    } catch (err) {
      console.error(err instanceof Error ? err.message : String(err));
      return 1;
    }

    console.log(`링크 등록 완료: ${id} (${status})`);
    return 0;
  }

  if (sub === "check") {
    const data = loadLinks(root);
    const timeoutMs = typeof flags.timeout === "string" ? Number(flags.timeout) : 8000;
    let failures = 0;

    for (const link of data.links) {
      if (link.status === "paused") {
        console.log(`[SKIP] ${link.id} (paused)`);
        continue;
      }
      const urlsToCheck = new Set<string>([link.official_url]);
      if (link.affiliate_url.trim()) {
        urlsToCheck.add(link.affiliate_url.trim());
      }
      let allOk = true;
      for (const targetUrl of urlsToCheck) {
        const res = await checkSingleUrl(targetUrl, Number.isFinite(timeoutMs) ? timeoutMs : 8000);
        if (res.ok) {
          const redirNote = res.redirectedTo ? ` -> ${res.redirectedTo}` : "";
          console.log(`[OK ${res.status}] ${link.id}: ${targetUrl}${redirNote}`);
        } else {
          allOk = false;
          failures++;
          const detail = res.status !== null ? `HTTP ${res.status}` : res.error ?? "오류";
          console.error(`[FAIL] ${link.id}: ${targetUrl} (${detail})`);
        }
      }
      if (allOk) {
        link.last_checked_at = todayIso();
      }
    }

    saveLinks(data, root);
    return failures === 0 ? 0 : 1;
  }

  console.error(`알 수 없는 links 하위 명령어: ${sub} (list | add | check)`);
  return 1;
}
