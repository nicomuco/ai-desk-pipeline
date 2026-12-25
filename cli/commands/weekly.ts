import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "../lib/args.ts";
import {
  getProjectRoot,
  loadLinks,
  loadSocialPosted,
  loadTopics,
} from "../lib/store.ts";
import { runCollectCommand } from "./collect.ts";
import { runDraftCommand } from "./draft.ts";
import { collectSocialQueue } from "./post-telegram.ts";

export interface WeeklyOptions {
  root?: string;
  collectFn?: (args: string[], root?: string) => Promise<number>;
  draftFn?: (args: string[], root?: string) => Promise<number>;
}

/**
 * 주간 3편 배치 루틴을 한 번의 명령어로 실행한다.
 * - 현재 텔레그램 자동 게시 대기열 잔여 편수(일수) 확인
 * - queued 토픽이 부족하면 RSS 글감 수집(collect)
 * - 최대 count(기본 3)편의 초안 골격 + 프롬프트 번들 생성(draft)
 * - 품질 검수 없이 무인 자동 발행되지 않도록, 다음 단계(작성 보강 -> approve -> share -> publish)를 안내한다.
 */
export async function runWeeklyCommand(
  args: string[],
  options: WeeklyOptions = {}
): Promise<number> {
  const { flags } = parseArgs(args);
  const dryRun = Boolean(flags["dry-run"]);
  const rawCount = typeof flags.count === "string" ? Number(flags.count) : 3;
  const count = Number.isFinite(rawCount) && rawCount >= 1 ? Math.floor(rawCount) : 3;
  const provider =
    typeof flags.provider === "string" && flags.provider.trim()
      ? flags.provider.trim()
      : "hybrid";

  if (provider !== "hybrid" && provider !== "gemini") {
    console.error(`지원하지 않는 provider입니다: ${provider} (hybrid | gemini)`);
    return 1;
  }

  const projectRoot = getProjectRoot(options.root);
  const socialDir = path.join(projectRoot, "dist-social");
  const queue = collectSocialQueue(socialDir);
  const posted = loadSocialPosted(projectRoot);
  const postedSet = new Set(posted.telegram.map((e) => e.slug));
  const pendingTelegram = queue.filter((slug) => !postedSet.has(slug));

  const links = loadLinks(projectRoot).links;
  const activeCoupang = links.filter((l) => l.status === "active" && l.provider === "coupang").length;
  const activeSaas = links.filter((l) => l.status === "active" && l.category === "saas").length;

  console.log("=== AI 데스크랩 주간 배치 점검 ===");
  console.log(`- 텔레그램 게시 대기열: ${pendingTelegram.length}편 (완료 ${posted.telegram.length}편)`);
  console.log(`- 활성 수익 링크: 쿠팡 ${activeCoupang}건 / SaaS ${activeSaas}건`);
  console.log(`- 이번 목표 추가 편수: ${count}편 (provider=${provider}, dryRun=${dryRun})`);
  if (pendingTelegram.length <= 3) {
    console.log("- 알림: 텔레그램 대기열이 3일 이하로 남았습니다. 이번 주 새 글 발행을 권장합니다.");
  }

  const collectFn = options.collectFn ?? ((a, r) => runCollectCommand(a, r));
  const draftFn = options.draftFn ?? ((a, r) => runDraftCommand(a, r));

  // 1. queued 토픽 수 확인 후 부족하면 RSS 글감 수집
  let topicsFile = loadTopics(projectRoot);
  let queuedTopics = topicsFile.topics.filter((t) => t.status === "queued");
  const deficit = Math.max(0, count - queuedTopics.length);

  if (deficit > 0) {
    console.log(`\n[1/3] 대기 토픽(${queuedTopics.length}건) 부족 → 글감 수집 실행 (limit=${count})`);
    const collectArgs = ["--limit", String(count)];
    if (dryRun) collectArgs.push("--dry-run");
    const collectCode = await collectFn(collectArgs, projectRoot);
    if (collectCode !== 0) {
      console.error("글감 수집 단계에서 오류가 발생했습니다. 네트워크 또는 data/sources.yaml을 확인하세요.");
      return collectCode;
    }
    topicsFile = loadTopics(projectRoot);
    queuedTopics = topicsFile.topics.filter((t) => t.status === "queued");
  } else {
    console.log(`\n[1/3] 대기 토픽이 충분합니다 (${queuedTopics.length}건) → 수집 건너뜀`);
  }

  // 2. 우선순위 순으로 최대 count편 초안 생성
  const targets = [...queuedTopics]
    .sort((a, b) => a.priority - b.priority || a.created_at.localeCompare(b.created_at))
    .slice(0, count);

  console.log(`\n[2/3] 초안 생성 대상: ${targets.length}편`);
  if (targets.length === 0) {
    console.log("- 생성할 queued 토픽이 없습니다.");
  } else if (dryRun) {
    for (const topic of targets) {
      console.log(`- [dry-run] 초안 생성 예정: ${topic.id} | ${topic.title}`);
    }
  } else {
    for (const topic of targets) {
      console.log(`- 초안 생성 중: ${topic.id} | ${topic.title}`);
      const draftCode = await draftFn(
        ["--topic", topic.id, "--provider", provider],
        projectRoot
      );
      if (draftCode !== 0) {
        console.error(`초안 생성 실패: ${topic.id}`);
        return draftCode;
      }
    }
  }

  // 3. 현재 미승인 초안 목록 안내 (검수 없는 무인 발행 방지)
  const draftsDir = path.join(projectRoot, "content", "drafts");
  const draftFiles = fs.existsSync(draftsDir)
    ? fs.readdirSync(draftsDir).filter((f) => f.endsWith(".md")).sort()
    : [];

  console.log(`\n[3/3] 다음 단계 안내 (검수 후 배포)`);
  console.log(`- 현재 검수 대기 초안(content/drafts/): ${draftFiles.length}편`);
  for (const file of draftFiles) {
    console.log(`  · content/drafts/${file}`);
  }
  console.log(`- 품질 검사: npm run pipe -- check --target drafts`);
  console.log(`- 개별 승인: npm run pipe -- approve --slug <slug>`);
  console.log(`- 요약본 갱신: npm run pipe -- share --all`);
  console.log(`- 최종 배포: npm run pipe -- publish`);
  return 0;
}
