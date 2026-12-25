import assert from "node:assert/strict";
import { test } from "node:test";
import {
  deriveDisclosure,
  detectMarkdownWrappedLinkTokens,
  extractLinkTokens,
  remarkAffiliateLinks,
  resolveLinkTarget,
} from "../cli/lib/links-token.ts";
import type { LinkItem } from "../cli/lib/types.ts";

const sampleLinks: LinkItem[] = [
  {
    id: "notion-plus",
    name: "Notion",
    category: "saas",
    provider: "manual",
    status: "pending_affiliate",
    affiliate_url: "",
    official_url: "https://www.notion.com/product/ai",
    disclosure_type: "saas",
    price_note: "무료 플랜 제공",
    commission_note: "",
    last_checked_at: "2026-12-25",
  },
  {
    id: "cursor-pro",
    name: "Cursor",
    category: "saas",
    provider: "partnerstack",
    status: "active",
    affiliate_url: "https://partner.example.com/cursor",
    official_url: "https://www.cursor.com/",
    disclosure_type: "saas",
    price_note: "유료 플랜 있음",
    commission_note: "20%",
    last_checked_at: "2026-12-25",
  },
  {
    id: "keychron-q1",
    name: "Keychron Q1",
    category: "hardware",
    provider: "coupang",
    status: "active",
    affiliate_url: "https://link.coupang.com/a/example",
    official_url: "https://www.keychron.com/",
    disclosure_type: "coupang",
    price_note: "변동",
    commission_note: "3%",
    last_checked_at: "2026-12-25",
  },
  {
    id: "old-tool",
    name: "Old Tool",
    category: "saas",
    provider: "manual",
    status: "paused",
    affiliate_url: "",
    official_url: "https://example.com/old",
    disclosure_type: "none",
    price_note: "",
    commission_note: "",
    last_checked_at: "2026-12-25",
  },
];

test("extractLinkTokens parses plain and labeled tokens with CRLF line endings", () => {
  const md = "첫 줄 {{link:notion-plus}}\r\n둘째 줄 {{link:cursor-pro|요금제 보기}}";
  const tokens = extractLinkTokens(md);
  assert.deepEqual(tokens, [
    { id: "notion-plus", label: undefined, raw: "{{link:notion-plus}}" },
    { id: "cursor-pro", label: "요금제 보기", raw: "{{link:cursor-pro|요금제 보기}}" },
  ]);
});

test("detectMarkdownWrappedLinkTokens catches markdown-wrapped tokens only", () => {
  const md = "정상 {{link:notion-plus}} / 오용 [노션]({{link:notion-plus}}) / 일반 [링크](https://example.com)";
  assert.deepEqual(detectMarkdownWrappedLinkTokens(md), ["[노션]({{link:notion-plus}})"]);
  assert.deepEqual(detectMarkdownWrappedLinkTokens("[노션](<{{link:notion-plus}}>)"), [
    "[노션](<{{link:notion-plus}}>)",
  ]);
});

test("resolveLinkTarget rejects non-http(s) affiliate_url", () => {
  assert.throws(
    () =>
      resolveLinkTarget({
        ...sampleLinks[1],
        affiliate_url: "javascript:alert(1)",
      }),
    /http/
  );
});

test("resolveLinkTarget resolves active, pending_affiliate, and rejects paused", () => {
  const active = resolveLinkTarget(sampleLinks[1]);
  assert.deepEqual(active, {
    href: "https://partner.example.com/cursor",
    rel: "sponsored noopener noreferrer",
    isAffiliate: true,
  });

  const pending = resolveLinkTarget(sampleLinks[0]);
  assert.deepEqual(pending, {
    href: "https://www.notion.com/product/ai",
    rel: "noopener noreferrer",
    isAffiliate: false,
  });

  assert.throws(() => resolveLinkTarget(sampleLinks[3]), /paused/);
});

test("deriveDisclosure derives banner and coupang flag solely from links.yaml", () => {
  const map = new Map(sampleLinks.map((l) => [l.id, l]));

  assert.deepEqual(deriveDisclosure(["notion-plus"], map, "auto"), {
    showBanner: false,
    hasActiveAffiliate: false,
    hasCoupang: false,
    activeLinkIds: [],
  });

  assert.deepEqual(deriveDisclosure(["notion-plus"], map, "force"), {
    showBanner: true,
    hasActiveAffiliate: false,
    hasCoupang: false,
    activeLinkIds: [],
  });

  assert.deepEqual(deriveDisclosure(["cursor-pro", "keychron-q1"], map, "auto"), {
    showBanner: true,
    hasActiveAffiliate: true,
    hasCoupang: true,
    activeLinkIds: ["cursor-pro", "keychron-q1"],
  });
});

test("remarkAffiliateLinks transforms text tokens and skips inlineCode/code", () => {
  const tree = {
    type: "root",
    children: [
      {
        type: "paragraph",
        children: [
          { type: "text", value: "추천: {{link:notion-plus}} 및 {{link:cursor-pro|Cursor 바로가기}}." },
          { type: "inlineCode", value: "{{link:notion-plus}}" },
        ],
      },
      {
        type: "code",
        value: "{{link:cursor-pro}}",
      },
    ],
  };

  remarkAffiliateLinks({ links: sampleLinks })(tree);

  const paraChildren = tree.children[0].children as Array<Record<string, unknown>>;
  assert.equal(paraChildren[1].type, "link");
  assert.equal(paraChildren[1].url, "https://www.notion.com/product/ai");
  assert.deepEqual((paraChildren[1].data as Record<string, unknown>).hProperties, {
    href: "https://www.notion.com/product/ai",
    rel: "noopener noreferrer",
    target: "_blank",
  });
  assert.equal(paraChildren[3].type, "link");
  assert.equal(paraChildren[3].url, "https://partner.example.com/cursor");
  assert.deepEqual((paraChildren[3].data as Record<string, unknown>).hProperties, {
    href: "https://partner.example.com/cursor",
    rel: "sponsored noopener noreferrer",
    target: "_blank",
  });
  assert.equal(((paraChildren[3].children as Array<Record<string, unknown>>)[0]).value, "Cursor 바로가기");
  // inlineCode and code remain untouched
  assert.equal(paraChildren[paraChildren.length - 1].type, "inlineCode");
  assert.equal(paraChildren[paraChildren.length - 1].value, "{{link:notion-plus}}");
  assert.equal(tree.children[1].value, "{{link:cursor-pro}}");
});
