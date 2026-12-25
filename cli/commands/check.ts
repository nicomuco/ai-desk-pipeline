import { parseArgs } from "../lib/args.ts";
import { checkAll } from "../lib/checker.ts";

export async function runCheckCommand(args: string[], root?: string): Promise<number> {
  const { flags } = parseArgs(args);
  const rawTarget = typeof flags.target === "string" ? flags.target.trim() : "all";
  if (rawTarget !== "drafts" && rawTarget !== "posts" && rawTarget !== "all") {
    console.error(`지원하지 않는 target입니다: ${rawTarget} (drafts | posts | all)`);
    return 1;
  }
  const slug = typeof flags.slug === "string" ? flags.slug.trim() : undefined;

  const issues = checkAll({ target: rawTarget, slug, root });
  if (issues.length === 0) {
    console.log(`검사 통과 (target=${rawTarget}${slug ? `, slug=${slug}` : ""})`);
    return 0;
  }

  console.error(`검사 실패: 총 ${issues.length}건의 문제가 발견되었습니다.`);
  for (const issue of issues) {
    console.error(`- [${issue.rule}] ${issue.file}: ${issue.message}`);
  }
  return 1;
}
