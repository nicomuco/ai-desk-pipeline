import { runApproveCommand } from "./commands/approve.ts";
import { runCheckCommand } from "./commands/check.ts";
import { runCollectCommand } from "./commands/collect.ts";
import { runDraftCommand } from "./commands/draft.ts";
import { runLinksCommand } from "./commands/links.ts";
import { runOgCommand } from "./commands/og.ts";
import { runPostTelegramCommand } from "./commands/post-telegram.ts";
import { runPublishCommand } from "./commands/publish.ts";
import { runShareCommand } from "./commands/share.ts";
import { runWeeklyCommand } from "./commands/weekly.ts";

function printHelp(): void {
  console.log(`AI 데스크랩 CLI 파이프라인

사용법: npm run pipe -- <command> [options]

명령어:
  collect [--dry-run] [--limit N]                  RSS/Atom 피드 글감 수집 및 중복 제거
  links list | add | check                         제휴/공식 링크 레지스트리 관리·상태 점검
  draft --topic <id> [--provider hybrid|gemini]    프롬프트 번들 + 초안 골격 생성
  weekly [--count 3] [--provider hybrid|gemini]    대기열 점검 + 글감 수집 + 주간 3편 초안 준비
  check [--target drafts|posts|all] [--slug <s>]   품질·고지문·링크·금지어 검증
  approve --slug <slug>                            검증 통과 초안 승인 이동 + 공유본 생성
  share --slug <slug> | --all                      텔레그램/X/스레드/블로그 공유 요약본 생성
  og [--slug <slug>]                               포스트별 1200x630 OG 대표 카드 PNG 생성
  post-telegram [--dry-run] [--status] [--slug]    텔레그램 채널 자동 게시(사진·HTML·버튼)
  publish [--dry-run] [--message "..."]            검증·빌드·선별 스테이징 후 origin push
`);
}

async function main(): Promise<void> {
  const [, , cmd, ...rest] = process.argv;

  if (!cmd || cmd === "--help" || cmd === "-h" || cmd === "help") {
    printHelp();
    process.exitCode = 0;
    return;
  }

  let code = 0;
  switch (cmd) {
    case "collect":
      code = await runCollectCommand(rest);
      break;
    case "links":
      code = await runLinksCommand(rest);
      break;
    case "draft":
      code = await runDraftCommand(rest);
      break;
    case "weekly":
      code = await runWeeklyCommand(rest);
      break;
    case "check":
      code = await runCheckCommand(rest);
      break;
    case "approve":
      code = await runApproveCommand(rest);
      break;
    case "share":
      code = await runShareCommand(rest);
      break;
    case "og":
      code = await runOgCommand(rest);
      break;
    case "post-telegram":
      code = await runPostTelegramCommand(rest);
      break;
    case "publish":
      code = await runPublishCommand(rest);
      break;
    default:
      console.error(`알 수 없는 명령어입니다: ${cmd}`);
      printHelp();
      code = 1;
      break;
  }
  process.exitCode = code;
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
