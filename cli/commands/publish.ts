import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "../lib/args.ts";
import { checkAll } from "../lib/checker.ts";
import { parseMarkdownDoc, serializeMarkdownDoc } from "../lib/markdown.ts";
import { getProjectRoot, loadTopics, saveTopics } from "../lib/store.ts";

export const PUBLISH_PATHS = [
  "src/content/posts",
  "data/topics.yaml",
  "data/links.yaml",
  "dist-social",
] as const;

function runGit(root: string, args: string[]): string {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

function hasOriginRemote(root: string): boolean {
  try {
    const remotes = runGit(root, ["remote"]);
    return remotes.split(/\r?\n/).map((s) => s.trim()).includes("origin");
  } catch {
    return false;
  }
}

function defaultRunBuild(root: string): void {
  const astroBin = path.join(root, "node_modules", "astro", "astro.js");
  if (!fs.existsSync(astroBin)) {
    throw new Error("astro 실행 파일을 찾을 수 없습니다. npm install을 먼저 실행하세요.");
  }
  execFileSync(process.execPath, [astroBin, "build"], {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      ASTRO_TELEMETRY_DISABLED: "1",
    },
  });
}

function findApprovedPostSlugs(root: string): string[] {
  const postsDir = path.join(root, "src", "content", "posts");
  if (!fs.existsSync(postsDir)) return [];
  const slugs: string[] = [];
  for (const name of fs.readdirSync(postsDir).filter((f) => f.endsWith(".md")).sort()) {
    const { data } = parseMarkdownDoc(fs.readFileSync(path.join(postsDir, name), "utf8"));
    if (data.status === "approved") {
      slugs.push(typeof data.slug === "string" ? data.slug : name.slice(0, -3));
    }
  }
  return slugs;
}

function markApprovedAsPublished(root: string): string[] {
  const postsDir = path.join(root, "src", "content", "posts");
  if (!fs.existsSync(postsDir)) return [];

  const updatedSlugs: string[] = [];
  for (const name of fs.readdirSync(postsDir).filter((f) => f.endsWith(".md")).sort()) {
    const postPath = path.join(postsDir, name);
    const { data, content } = parseMarkdownDoc(fs.readFileSync(postPath, "utf8"));
    if (data.status !== "approved") continue;
    data.status = "published";
    data.updatedDate = new Date().toISOString().slice(0, 10);
    fs.writeFileSync(postPath, serializeMarkdownDoc(data, content), "utf8");
    updatedSlugs.push(typeof data.slug === "string" ? data.slug : name.slice(0, -3));
  }

  const topicsFile = loadTopics(root);
  let topicsChanged = false;
  for (const topic of topicsFile.topics) {
    if (topic.status === "approved" && updatedSlugs.includes(topic.slug)) {
      topic.status = "published";
      topicsChanged = true;
    }
  }
  if (topicsChanged) {
    saveTopics(topicsFile, root);
  }
  return updatedSlugs;
}

export async function runPublishCommand(
  args: string[],
  root?: string,
  options: { runBuild?: () => void } = {}
): Promise<number> {
  const { flags } = parseArgs(args);
  const dryRun = Boolean(flags["dry-run"]);
  const message =
    typeof flags.message === "string" && flags.message.trim()
      ? flags.message.trim()
      : `publish: ${new Date().toISOString().slice(0, 10)} content update`;

  const projectRoot = getProjectRoot(root);

  // 1. Check all posts first
  const issues = checkAll({ target: "posts", root: projectRoot });
  if (issues.length > 0) {
    console.error(`발행 중단: 포스트 품질 검사 실패 (${issues.length}건)`);
    for (const issue of issues) {
      console.error(`- [${issue.rule}] ${issue.file}: ${issue.message}`);
    }
    return 1;
  }

  // 2. Check remote availability (unless dry-run)
  const originExists = hasOriginRemote(projectRoot);
  if (!dryRun && !originExists) {
    console.error(
      "발행 중단: Git 원격 저장소(origin)가 설정되어 있지 않습니다. git remote add origin <URL> 실행 후 다시 시도하세요."
    );
    return 1;
  }

  // 3. Verify static build
  const runBuild = options.runBuild ?? (() => defaultRunBuild(projectRoot));
  try {
    runBuild();
  } catch (err) {
    console.error(
      `발행 중단: 정적 빌드 실패 (${err instanceof Error ? err.message : String(err)})`
    );
    return 1;
  }

  const existingPaths = PUBLISH_PATHS.filter((p) => fs.existsSync(path.join(projectRoot, p)));
  const approvedSlugs = findApprovedPostSlugs(projectRoot);

  if (dryRun) {
    console.log("[dry-run] 발행 시 수행할 작업:");
    console.log(`- approved -> published 전환 예정: ${approvedSlugs.length > 0 ? approvedSlugs.join(", ") : "(없음)"}`);
    console.log(`- 선별 스테이징 경로: ${existingPaths.join(", ")}`);
    console.log(`- Git 명령: git add -- ${existingPaths.join(" ")} && git commit -m "${message}" && git push origin HEAD`);
    if (!originExists) {
      console.log("- 참고: 현재 origin 원격이 미설정 상태입니다 (실제 발행 전 연결 필요).");
    }
    return 0;
  }

  // 4. Transition approved -> published only after check + build + remote passed
  const updatedSlugs = markApprovedAsPublished(projectRoot);

  // 5. Selective staging (drafts/prompts excluded)
  if (existingPaths.length === 0) {
    console.log("스테이징할 발행 경로가 없습니다.");
    return 0;
  }
  runGit(projectRoot, ["add", "--", ...existingPaths]);

  const staged = runGit(projectRoot, ["diff", "--cached", "--name-only", "--", ...existingPaths]);
  if (!staged) {
    console.log("커밋할 발행 변경 사항이 없습니다.");
    return 0;
  }

  runGit(projectRoot, ["commit", "--only", "-m", message, "--", ...existingPaths]);
  runGit(projectRoot, ["push", "origin", "HEAD"]);

  console.log(
    `발행 완료: ${updatedSlugs.length > 0 ? `전환(${updatedSlugs.join(", ")})` : "기존 포스트 동기화"} → origin push 성공`
  );
  return 0;
}
