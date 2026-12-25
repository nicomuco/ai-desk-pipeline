# AI·업무 생산성 툴 & 작업 환경 비교 파이프라인 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a zero-cost, Git-backed static curation site (Astro + GitHub Pages) and single Node.js/TypeScript CLI pipeline (`collect`, `links`, `draft`, `check`, `approve`, `share`, `publish`) with hybrid drafting, SoT-based affiliate disclosure derivation, and automated quality gates.

**Architecture:** Single TypeScript/Node.js repository where `data/*.yaml` and `config/site.yaml` act as the structured source of truth, `cli/` provides the 7 subcommands executed via `npm run pipe -- <cmd>`, and `src/` builds a fast static Astro site using a shared remark plugin that resolves `{{link:<id>}}` / `{{link:<id>|텍스트}}` tokens directly from `data/links.yaml`. GitHub Actions runs `check --target posts` and `astro build` before deploying to GitHub Pages.

**Tech Stack:** Node.js v26.13.0, TypeScript, `tsx` (CLI runner & `node:test`), Astro, `@astrojs/sitemap`, `@astrojs/rss`, `yaml`, `zod`, `fast-xml-parser`, `gray-matter`, `@google/genai` (optional runtime usage when `GEMINI_API_KEY` is set), `node:test` + `node:assert/strict`.

**Spec:** [2026-12-25-ai-desk-pipeline-design.md](file:///C:/Users/koko2021/.gemini/antigravity/scratch/ai-desk-pipeline/docs/superpowers/specs/2026-12-25-ai-desk-pipeline-design.md)

## Global Constraints

- OS: Windows (PowerShell 5.1). Any `.bat`/`.cmd` wrapper (if ever created) must use pure ASCII + CRLF (`\r\n`).
- Verified runtimes: `Node.js v26.13.0`, `npm 11.20.0`, `Git 2.38.0`; `gh` CLI is NOT installed — use standard `git push` only (never `--force`).
- Operating cost target: 0원 (GitHub Free + GitHub Pages + GitHub Actions; default `hybrid` drafting mode requires no API key).
- Coupang Partners API cannot be called until cumulative sales reach 150,000 KRW (final approval); keep `manual` registry + `pending_affiliate` fallback (`official_url`) and stub `coupang` adapter interface only.
- Post format is standard `.md` (not `.mdx`). Disclosure state is derived solely from `data/links.yaml` (`active` links) and optional `disclosure_mode: auto | force` (default `auto`).
- Coupang disclosure exact text: `이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.`
- Secrets (`.env`, `GEMINI_API_KEY`) must never be committed; `.gitignore` must exclude `.env`, `node_modules/`, `dist/`, `.astro/`.
- Exact CLI entrypoint format: `npm run pipe -- <command> [options]`.
- Test runner: built-in `node:test` via `node --import tsx --test`.

## Review Focus

1. Korean/mixed-language titles producing empty or colliding slugs during `draft` (e.g. `"AI 노트 비교!!!"`) → deterministic fallback slug + dedup suffix, never empty string. (Pinned in Task 5)
2. Malformed YAML file or crash mid-write in `data/topics.yaml` / `data/links.yaml` → error message naming file and field path, original file intact via atomic temp+rename write. (Pinned in Task 1)
3. Link marked `status: active` with an empty or non-HTTP `affiliate_url` → rejected by schema validation and `check`, never emitting `href=""`. (Pinned in Task 1 & Task 6)
4. Windows CRLF (`\r\n`) line endings in Markdown posts breaking frontmatter parsing, required-section detection, or `{{link:...}}` token extraction. (Pinned in Task 6)
5. RSS feed returning HTML error page, Atom `<entry>` XML instead of RSS `<item>`, or HTML/CDATA-wrapped summary over 400 chars → isolated per-feed error, Atom parsing support, stripped summary truncated to 400 chars. (Pinned in Task 4)

---

### File Structure

```text
ai-desk-pipeline/
├── package.json
├── tsconfig.json
├── .gitignore
├── astro.config.ts
├── config/site.yaml
├── data/
│   ├── sources.yaml
│   ├── links.yaml
│   └── topics.yaml
├── content/
│   ├── prompts/
│   └── drafts/
├── dist-social/
├── cli/
│   ├── index.ts
│   ├── lib/
│   │   ├── types.ts
│   │   ├── store.ts
│   │   ├── links-token.ts
│   │   ├── rss.ts
│   │   ├── markdown.ts
│   │   └── checker.ts
│   ├── adapters/
│   │   ├── affiliate/
│   │   │   ├── types.ts
│   │   │   ├── manual.ts
│   │   │   └── coupang.ts
│   │   └── llm/
│   │       ├── types.ts
│   │       ├── hybrid.ts
│   │       └── gemini.ts
│   └── commands/
│       ├── collect.ts
│       ├── links.ts
│       ├── draft.ts
│       ├── check.ts
│       ├── approve.ts
│       ├── share.ts
│       └── publish.ts
├── src/
│   ├── content/
│   │   ├── config.ts
│   │   └── posts/
│   ├── components/
│   │   ├── DisclosureBanner.astro
│   │   └── AffiliateCards.astro
│   ├── layouts/
│   │   ├── BaseLayout.astro
│   │   └── PostLayout.astro
│   ├── pages/
│   │   ├── index.astro
│   │   ├── about.astro
│   │   ├── rss.xml.ts
│   │   ├── category/[category].astro
│   │   └── posts/[slug].astro
│   └── styles/global.css
├── tests/
│   ├── store.test.ts
│   ├── links-token.test.ts
│   ├── links-command.test.ts
│   ├── collect.test.ts
│   ├── draft.test.ts
│   ├── workflow.test.ts
│   └── publish.test.ts
└── .github/workflows/deploy.yml
```

---

### Task 1: Project Scaffolding, Config Schemas & Atomic YAML Store

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore`
- Create: `config/site.yaml`, `data/sources.yaml`, `data/links.yaml`, `data/topics.yaml`
- Create: `cli/lib/types.ts`, `cli/lib/store.ts`
- Test: `tests/store.test.ts`

**Interfaces:**
- Produces:
  - Types in `cli/lib/types.ts`: `SiteConfig`, `SourceItem`, `SourcesFile`, `LinkCategory`, `LinkProvider`, `LinkStatus`, `DisclosureType`, `LinkItem`, `LinksFile`, `TopicStatus`, `TopicCategory`, `TopicItem`, `TopicsFile`, `DisclosureSummary`
  - Schemas in `cli/lib/store.ts`: `SiteConfigSchema`, `SourcesFileSchema`, `LinksFileSchema`, `TopicsFileSchema`
  - Functions in `cli/lib/store.ts`:
    - `getProjectRoot(override?: string): string`
    - `loadYamlValidated<T>(filePath: string, schema: z.ZodType<T>): T`
    - `saveYamlAtomic(filePath: string, data: unknown): void`
    - `loadSiteConfig(root?: string): SiteConfig`
    - `loadSources(root?: string): SourcesFile`
    - `loadLinks(root?: string): LinksFile`
    - `saveLinks(data: LinksFile, root?: string): void`
    - `loadTopics(root?: string): TopicsFile`
    - `saveTopics(data: TopicsFile, root?: string): void`

- [ ] **Step 1: Initialize `package.json`, `tsconfig.json`, `.gitignore`, default YAML configs**
  - Scripts in `package.json`: `"dev": "astro dev"`, `"build": "astro build"`, `"preview": "astro preview"`, `"pipe": "node --import tsx cli/index.ts"`, `"test": "node --import tsx --test tests/*.test.ts"`.
  - Dependencies: `astro`, `@astrojs/sitemap`, `@astrojs/rss`, `yaml`, `zod`, `fast-xml-parser`, `gray-matter`, `@google/genai`, `unist-util-visit` (and devDeps: `tsx`, `typescript`, `@types/node`).
  - `config/site.yaml` includes placeholder `siteUrl: "https://example.github.io"`, `base: "/ai-desk-pipeline"`, Korean title/description, `author`, `disclosureTexts` (`general`, `coupang` exact spec copy), `forbiddenPhrases` (e.g. `["직접 써보니", "제가 직접 구매해", "100% 보장", "무조건 수익", "확정 수익", "기적의"]`), `categories`.
  - `data/sources.yaml` includes 2-3 reputable public RSS feeds (`ai-tools`, `productivity`).
  - `data/links.yaml` seeds 3-5 initial `pending_affiliate` links (e.g. `notion-plus`, `cursor-pro`, `perplexity-pro`, `obsidian-sync`, `keychron-k2`) with real official URLs.
  - `data/topics.yaml` starts with `topics: []` (or 3 queued/seed topics finalized in Task 8).
  - Run `npm install`.

- [ ] **Step 2: Write failing tests in `tests/store.test.ts`**
  - Test `loadLinks` accepts valid `pending_affiliate` with empty `affiliate_url`.
  - Test `loadLinks` rejects `status: active` with empty `affiliate_url` (error message includes file path and `affiliate_url`).
  - Test `loadLinks` rejects duplicate `id` values.
  - Test `loadYamlValidated` throws contextual error naming file path when YAML syntax is malformed, without modifying the file.
  - Test `saveYamlAtomic` writes valid YAML cleanly and leaves no leftover `.tmp` files in the temp directory.

- [ ] **Step 3: Run test to verify it fails**
  - Run: `node --import tsx --test tests/store.test.ts`
  - Expected: FAIL (`cli/lib/store.ts` not found).

- [ ] **Step 4: Implement `cli/lib/types.ts` and `cli/lib/store.ts`**
  - Use `zod` `.superRefine()` on `LinksFileSchema` to require non-empty `http(s)` `affiliate_url` when `status === "active"` and reject duplicate `id`s.
  - Implement `saveYamlAtomic` using unique temp file in same directory + `fs.renameSync`.
  - Include filename and Zod issue path in thrown error messages.

- [ ] **Step 5: Run test to verify it passes**
  - Run: `node --import tsx --test tests/store.test.ts`
  - Expected: PASS.

- [ ] **Step 6: Commit**
  - `git init` (if not initialized yet), stage Task 1 files, commit `"chore: scaffold project config and validated atomic YAML store"`.

---

### Task 2: Link Token Parser, Resolver, Disclosure SoT & Remark Plugin

**Files:**
- Create: `cli/lib/links-token.ts`
- Test: `tests/links-token.test.ts`

**Interfaces:**
- Consumes: `LinkItem`, `SiteConfig`, `DisclosureSummary` from `cli/lib/types.ts`
- Produces:
  - `LinkToken`: `{ id: string; label?: string; raw: string }`
  - `extractLinkTokens(markdown: string): LinkToken[]`
  - `detectMarkdownWrappedLinkTokens(markdown: string): string[]`
  - `resolveLinkTarget(link: LinkItem): { href: string; rel: string; isAffiliate: boolean }`
  - `deriveDisclosure(linkIds: string[], linkMap: Map<string, LinkItem>, disclosureMode?: "auto" | "force"): DisclosureSummary` (`{ showBanner: boolean; hasActiveAffiliate: boolean; hasCoupang: boolean; activeLinkIds: string[] }`)
  - `remarkAffiliateLinks(options: { links: LinkItem[] }): (tree: unknown) => void`

- [ ] **Step 1: Write failing tests in `tests/links-token.test.ts`**
  - `extractLinkTokens` parses `{{link:notion-plus}}` and `{{link:notion-plus|요금제 보기}}` (with both `\n` and `\r\n`).
  - `detectMarkdownWrappedLinkTokens` catches `[노션]({{link:notion-plus}})` and ignores valid `{{link:notion-plus}}`.
  - `resolveLinkTarget` returns `affiliate_url` + `rel="sponsored noopener noreferrer"` + `isAffiliate: true` for `active`, `official_url` + `rel="noopener noreferrer"` + `isAffiliate: false` for `pending_affiliate`, and throws for `paused`.
  - `deriveDisclosure` returns `showBanner: false` when only `pending_affiliate` links exist in `auto` mode, `showBanner: true` when `disclosureMode === "force"`, and `hasCoupang: true` when an `active` link has `disclosure_type === "coupang"`.
  - `remarkAffiliateLinks` transforms MDAST text nodes containing `{{link:notion-plus}}` and `{{link:notion-plus|공식 사이트}}` into link nodes with `data.hProperties` (`href`, `rel`, `target: "_blank"`), and leaves code blocks/inline code untouched.

- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --import tsx --test tests/links-token.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `cli/lib/links-token.ts`**
  - Token regex: `/\{\{link:([a-z0-9][a-z0-9-]*)(?:\|([^}]+))?\}\}/g`
  - Wrapped regex: `/\[[^\]]*\]\(\{\{link:[^)]+\}\}\)/g`
  - Remark plugin visits `text` nodes (skipping `code` and `inlineCode` ancestors) and splits matched tokens into `link` nodes with `data.hProperties`.

- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --import tsx --test tests/links-token.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Stage and commit `"feat: add affiliate link token parser, disclosure SoT, and remark plugin"`.

---

### Task 3: Affiliate Adapters & CLI `links` Command (`list`, `add`, `check`)

**Files:**
- Create: `cli/adapters/affiliate/types.ts`, `cli/adapters/affiliate/manual.ts`, `cli/adapters/affiliate/coupang.ts`
- Create: `cli/commands/links.ts`
- Test: `tests/links-command.test.ts`

**Interfaces:**
- Consumes: `loadLinks`, `saveLinks` from `cli/lib/store.ts`; `LinkItem`, `LinkCategory`, `LinkProvider`, `LinkStatus`, `DisclosureType` from `cli/lib/types.ts`
- Produces:
  - `AffiliateAdapter` interface in `cli/adapters/affiliate/types.ts`
  - `runLinksCommand(args: string[], root?: string): Promise<number>` in `cli/commands/links.ts`
  - `checkSingleUrl(url: string, timeoutMs?: number): Promise<{ url: string; ok: boolean; status: number | null; redirectedTo?: string; error?: string }>`

- [ ] **Step 1: Write failing tests in `tests/links-command.test.ts`**
  - Spin up a local `node:http` server serving `200`, `405` on HEAD with `200` on GET (fallback test), `302` redirect, and `404`.
  - Test `checkSingleUrl` returns `ok: true` for `200`, falls back to GET on `405`, records `redirectedTo` for `302`, and reports `ok: false` for `404`.
  - Test `runLinksCommand(["add", ...])` persists valid new link to temp `data/links.yaml` and rejects duplicate `--id` or invalid URL.
  - Test `runLinksCommand(["list"])` exits `0`.
  - Test `CoupangAffiliateAdapter` throws informative error noting the 150,000 KRW final approval requirement.

- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --import tsx --test tests/links-command.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement affiliate adapters and `cli/commands/links.ts`**
  - Parse flags (`--id`, `--name`, `--category`, `--provider`, `--status`, `--official-url`, `--affiliate-url`, `--disclosure-type`, `--price-note`).
  - `check` updates `last_checked_at` only on passing checks or prints clean status report; exits `1` if any checked URL fails.

- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --import tsx --test tests/links-command.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Stage and commit `"feat: add affiliate adapters and links CLI command"`.

---

### Task 4: RSS/Atom Parser & CLI `collect` Command

**Files:**
- Create: `cli/lib/rss.ts`, `cli/commands/collect.ts`
- Test: `tests/collect.test.ts`

**Interfaces:**
- Consumes: `loadSources`, `loadTopics`, `saveTopics` from `cli/lib/store.ts`; `SourceItem`, `TopicItem` from `cli/lib/types.ts`
- Produces:
  - `ParsedFeedItem`: `{ title: string; url: string; summary: string; publishedAt?: string }`
  - `parseFeedXml(xml: string): ParsedFeedItem[]`
  - `normalizeUrl(rawUrl: string): string`
  - `normalizeTitle(title: string): string`
  - `stripAndTruncate(htmlOrText: string, maxLen?: number): string`
  - `runCollectCommand(args: string[], root?: string, fetchImpl?: typeof fetch): Promise<number>`

- [ ] **Step 1: Write failing tests in `tests/collect.test.ts`**
  - `parseFeedXml` parses RSS 2.0 `<item>` entries AND Atom `<entry>` entries (including `<link href="..."/>` and CDATA).
  - `stripAndTruncate` strips HTML tags, collapses whitespace, decodes basic entities, and truncates to `<= 400` chars.
  - `parseFeedXml` throws on non-XML HTML error page.
  - `runCollectCommand` isolates one failing feed (mock `fetchImpl` returning HTTP 500 or HTML) while still collecting from a healthy feed.
  - `runCollectCommand` deduplicates by normalized URL (ignoring trailing slash and `utm_*` params) and normalized title, respects `--limit N`, and does not write to disk with `--dry-run`.

- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --import tsx --test tests/collect.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `cli/lib/rss.ts` and `cli/commands/collect.ts`**
  - Use `fast-xml-parser` with `ignoreAttributes: false` to read Atom link attributes cleanly.
  - Use `AbortController` timeout per feed (default 10s).
  - Generate sequential topic IDs (`topic-YYYYMMDD-NNN`).

- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --import tsx --test tests/collect.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Stage and commit `"feat: add RSS/Atom collector with deduplication and error isolation"`.

---

### Task 5: Markdown Helpers, LLM Adapters (`hybrid` + `gemini`) & CLI `draft` Command

**Files:**
- Create: `cli/lib/markdown.ts`
- Create: `cli/adapters/llm/types.ts`, `cli/adapters/llm/hybrid.ts`, `cli/adapters/llm/gemini.ts`
- Create: `cli/commands/draft.ts`
- Test: `tests/draft.test.ts`

**Interfaces:**
- Consumes: `loadSiteConfig`, `loadTopics`, `saveTopics`, `loadLinks` from `cli/lib/store.ts`; `TopicItem`, `LinkItem`, `SiteConfig` from `cli/lib/types.ts`
- Produces:
  - `PostFrontmatter`: `{ title: string; description: string; slug: string; pubDate: string; updatedDate: string; category: string; tags: string[]; sources: string[]; links: string[]; status: "draft" | "approved" | "published"; disclosure_mode?: "auto" | "force" }`
  - `parseMarkdownDoc(raw: string): { data: Record<string, unknown>; content: string }`
  - `serializeMarkdownDoc(data: Record<string, unknown>, content: string): string`
  - `createSafeSlug(input: string, fallbackId: string, existingSlugs?: Set<string>): string`
  - `runDraftCommand(args: string[], root?: string): Promise<number>`

- [ ] **Step 1: Write failing tests in `tests/draft.test.ts`**
  - `createSafeSlug` handles pure Korean + punctuation titles (`"AI 노트 비교!!!"`) by falling back deterministically to `fallbackId`, never returning `""`.
  - `createSafeSlug` appends `-2`, `-3` when colliding with `existingSlugs`.
  - `parseMarkdownDoc` handles CRLF (`\r\n`) frontmatter identically to LF (`\n`).
  - `runDraftCommand(["--topic", "topic-1"])` (default `hybrid`) writes `content/prompts/topic-1.md` (containing title, RSS summary, source URLs, allowed `link_ids`, forbidden rules) and `content/drafts/<slug>.md` with required section headings, and updates `topics.yaml` status to `drafted` and `slug`.
  - `runDraftCommand(["--topic", "topic-1", "--provider", "gemini"])` with unset `GEMINI_API_KEY` returns exit code `1` with clear guidance and leaves `topics.yaml` status unchanged.

- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --import tsx --test tests/draft.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `cli/lib/markdown.ts`, LLM adapters, and `cli/commands/draft.ts`**
  - `gemini.ts` uses official `@google/genai` SDK (`new GoogleGenAI({ apiKey })` → `ai.models.generateContent(...)`) only when `GEMINI_API_KEY` is provided.
  - Draft skeleton includes the exact Korean required headings: `## 핵심 요약`, `## 비교표`, `## 장단점 및 추천 대상`, `## 출처 및 확인일`.

- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --import tsx --test tests/draft.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Stage and commit `"feat: add hybrid and optional Gemini draft command"`.

---

### Task 6: Quality Checker & CLI `check`, `approve`, `share` Commands

**Files:**
- Create: `cli/lib/checker.ts`
- Create: `cli/commands/check.ts`, `cli/commands/approve.ts`, `cli/commands/share.ts`
- Test: `tests/workflow.test.ts`

**Interfaces:**
- Consumes: `loadSiteConfig`, `loadLinks`, `loadTopics`, `saveTopics` from `cli/lib/store.ts`; `extractLinkTokens`, `detectMarkdownWrappedLinkTokens`, `deriveDisclosure` from `cli/lib/links-token.ts`; `parseMarkdownDoc`, `serializeMarkdownDoc` from `cli/lib/markdown.ts`
- Produces:
  - `CheckIssue`: `{ file: string; rule: string; message: string }`
  - `checkMarkdownFile(filePath: string, content: string, ctx: { site: SiteConfig; linkMap: Map<string, LinkItem>; target: "drafts" | "posts" }): CheckIssue[]`
  - `checkAll(options: { target: "drafts" | "posts" | "all"; slug?: string; root?: string }): CheckIssue[]`
  - `runCheckCommand(args: string[], root?: string): Promise<number>`
  - `runApproveCommand(args: string[], root?: string): Promise<number>`
  - `runShareCommand(args: string[], root?: string): Promise<number>`

- [ ] **Step 1: Write failing tests in `tests/workflow.test.ts`**
  - Valid post with CRLF (`\r\n`) line endings, required sections, and `{{link:notion-plus}}` passes `checkMarkdownFile` with `0` issues.
  - Fails on: missing required frontmatter, unknown link ID, `paused` link ID, `active` link with empty `affiliate_url`, markdown-wrapped `[text]({{link:id}})`, forbidden phrase (`"직접 써보니"`), missing required section (`비교표`), duplicate `slug` across files.
  - `runApproveCommand(["--slug", "sample-post"])` rejects invalid draft without moving it; moves valid draft from `content/drafts/` to `src/content/posts/`, sets frontmatter `status: approved`, updates matching `topics.yaml` item to `approved`, and writes `dist-social/sample-post.md`.
  - `runShareCommand` omits `[제휴 링크 포함]` / `#광고` when all referenced links are `pending_affiliate` (`auto` mode), and inserts them when at least one link is `active` (or `disclosure_mode: force`). Also test `--all` regenerates summaries after flipping a link to `active`.

- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --import tsx --test tests/workflow.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `cli/lib/checker.ts`, `cli/commands/check.ts`, `cli/commands/approve.ts`, `cli/commands/share.ts`**
  - Normalize `\r\n` → `\n` before section matching.
  - Required headings checked: `핵심 요약`, `비교표`, `장단점`, `추천 대상` (accepting combined `## 장단점 및 추천 대상`), `출처`.
  - Cross-check both `frontmatter.links` and inline `{{link:...}}` tokens against `data/links.yaml`.

- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --import tsx --test tests/workflow.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Stage and commit `"feat: add check, approve, and share CLI commands"`.

---

### Task 7: CLI `publish` Command & Unified CLI Entrypoint (`cli/index.ts`)

**Files:**
- Create: `cli/commands/publish.ts`, `cli/index.ts`
- Test: `tests/publish.test.ts`

**Interfaces:**
- Consumes: `checkAll` from `cli/lib/checker.ts`; `loadTopics`, `saveTopics` from `cli/lib/store.ts`; `parseMarkdownDoc`, `serializeMarkdownDoc` from `cli/lib/markdown.ts`; all command runners from `cli/commands/*.ts`
- Produces:
  - `PUBLISH_PATHS`: `readonly ["src/content/posts", "data/topics.yaml", "data/links.yaml", "dist-social"]`
  - `runPublishCommand(args: string[], root?: string, options?: { runBuild?: () => void }): Promise<number>`
  - `cli/index.ts` dispatching `collect`, `links`, `draft`, `check`, `approve`, `share`, `publish`, `--help`.

- [ ] **Step 1: Write failing tests in `tests/publish.test.ts`**
  - Create a temp git repository + bare remote in `os.tmpdir()`.
  - With a valid `status: approved` post + untracked/modified `content/drafts/wip.md` and `content/prompts/p1.md`:
    - `--dry-run` prints planned commands/paths, does NOT mutate `status` or create a commit.
    - Real run transitions post & `topics.yaml` `approved` → `published`, stages ONLY `PUBLISH_PATHS` (draft/prompt files remain unstaged/uncommitted!), commits, and pushes to bare remote.
  - Missing `origin` remote → aborts with exit code `1` and clear message.
  - Failing `check` or failing `runBuild` → aborts before modifying status or committing.

- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --import tsx --test tests/publish.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `cli/commands/publish.ts` and `cli/index.ts`**
  - Use `child_process.execFileSync("git", [...], { cwd: root })` (no shell interpolation, no `--force`).
  - Only stage entries inside `PUBLISH_PATHS` that exist in the repo.
  - `cli/index.ts` prints Korean usage guide on `--help` or unknown subcommand.

- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --import tsx --test tests/publish.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Stage and commit `"feat: add selective publish command and unified CLI entrypoint"`.

---

### Task 8: Astro Static Site, Sample Seed Posts, GitHub Actions CI & E2E Build Verification

**Files:**
- Create: `astro.config.ts`, `src/content/config.ts`, `src/styles/global.css`
- Create: `src/components/DisclosureBanner.astro`, `src/components/AffiliateCards.astro`
- Create: `src/layouts/BaseLayout.astro`, `src/layouts/PostLayout.astro`
- Create: `src/pages/index.astro`, `src/pages/about.astro`, `src/pages/rss.xml.ts`, `src/pages/category/[category].astro`, `src/pages/posts/[slug].astro`
- Create: `.github/workflows/deploy.yml`
- Create: 3 sample seed posts via `draft` / `approve` flow (official-doc based AI/productivity tool & desk gear comparisons) using `data/links.yaml` (`pending_affiliate` initially)
- Modify: `data/topics.yaml`, `README.md`

**Interfaces:**
- Consumes: `loadSiteConfig`, `loadLinks` from `cli/lib/store.ts`; `remarkAffiliateLinks`, `deriveDisclosure`, `resolveLinkTarget` from `cli/lib/links-token.ts`
- Produces: Static build in `dist/` with `index.html`, category pages, post pages, `about/index.html`, `sitemap-index.xml`, `rss.xml`, and `dist-social/*.md` summaries.

- [ ] **Step 1: Build Astro configuration, styles, components, layouts, and pages**
  - `astro.config.ts` loads `config/site.yaml` (`siteUrl`, `base`) and `data/links.yaml`, registers `@astrojs/sitemap`, and attaches `remarkAffiliateLinks({ links })` to `markdown.remarkPlugins`.
  - `src/content/config.ts` defines Astro content collection schema matching `PostFrontmatter` (accepting `approved | published`).
  - `DisclosureBanner.astro` renders general FTC disclosure when `showBanner` is true and appends exact Coupang notice when `hasCoupang` is true.
  - `AffiliateCards.astro` renders cards for frontmatter `links` using `resolveLinkTarget` (correct `rel` attribute and badge: `공식 사이트` vs `제휴 링크`).
  - `global.css` provides clean Korean typography (`Pretendard` fallback to system Korean fonts), readable width, mobile-friendly horizontal scrolling wrapper for comparison tables.
  - Note: Handle `base` path properly on every internal `<a href=...>` so GitHub Pages subpath deployment works without 404s.

- [ ] **Step 2: Create `.github/workflows/deploy.yml` and `README.md`**
  - Workflow triggers on push to `main` (and `workflow_dispatch`), uses Node 24/22/26 LTS setup, runs `npm ci`, `npm test`, `npm run pipe -- check --target posts`, `npm run build`, and deploys `dist/` via `actions/upload-pages-artifact` + `actions/deploy-pages`.
  - `README.md` concisely documents the Korean quick-start workflow (`collect → draft → check → approve → share → publish`) and how to flip `pending_affiliate → active` later.

- [ ] **Step 3: Create 3 realistic sample seed topics & posts via the real CLI workflow**
  - Add 3 well-structured AI/productivity comparison topics to `data/topics.yaml` (e.g. AI 노트/지식관리 툴, AI 코딩 에디터, 재택 데스크 키보드/장비), citing only verified official pages and avoiding fake first-person claims.
  - Run `npm run pipe -- draft --topic <id>`, populate clean Markdown drafts, run `npm run pipe -- approve --slug <slug>` for all 3 (which also generates `dist-social/*.md`).

- [ ] **Step 4: Full E2E verification**
  - Run: `npm test` → Expected: all tests PASS.
  - Run: `npm run pipe -- check --target all` → Expected: exit `0`.
  - Run: `npm run pipe -- share --all` → Expected: `dist-social/*.md` generated for all 3 posts.
  - Run: `npm run build` → Expected: static build succeeds, emitting `dist/sitemap-index.xml` and `dist/rss.xml`.
  - Verify rendered HTML in `dist/posts/<slug>/index.html` contains resolved external links with `rel="noopener noreferrer"` (and add a quick test verification flipping one link temporarily or verifying via `links-token.test.ts`), responsive table styling, and SEO/OG meta tags.
  - Run: `npm run pipe -- publish --dry-run` → Expected: shows selective staging list and planned commands with no error.

- [ ] **Step 5: Commit & log command history**
  - Append verification commands/results to `command_history.md`.
  - Commit `"feat: add Astro static site, CI workflow, and sample seed posts"`.
