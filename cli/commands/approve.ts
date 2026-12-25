import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "../lib/args.ts";
import { checkAll } from "../lib/checker.ts";
import { parseMarkdownDoc, serializeMarkdownDoc } from "../lib/markdown.ts";
import { getProjectRoot, loadTopics, saveTopics } from "../lib/store.ts";
import { runShareCommand } from "./share.ts";

export async function runApproveCommand(args: string[], root?: string): Promise<number> {
  const { flags } = parseArgs(args);
  const slug = typeof flags.slug === "string" ? flags.slug.trim() : "";
  if (!slug) {
    console.error("사용법: npm run pipe -- approve --slug <slug>");
    return 1;
  }

  const projectRoot = getProjectRoot(root);
  const draftPath = path.join(projectRoot, "content", "drafts", `${slug}.md`);
  if (!fs.existsSync(draftPath)) {
    console.error(`초안 파일을 찾을 수 없습니다: content/drafts/${slug}.md`);
    return 1;
  }

  const issues = checkAll({ target: "drafts", slug, root: projectRoot });
  if (issues.length > 0) {
    console.error(`승인 거부: 초안 검사 실패 (${issues.length}건)`);
    for (const issue of issues) {
      console.error(`- [${issue.rule}] ${issue.file}: ${issue.message}`);
    }
    return 1;
  }

  const raw = fs.readFileSync(draftPath, "utf8");
  const { data, content } = parseMarkdownDoc(raw);
  data.status = "approved";
  data.updatedDate = new Date().toISOString().slice(0, 10);

  const postPath = path.join(projectRoot, "src", "content", "posts", `${slug}.md`);
  fs.mkdirSync(path.dirname(postPath), { recursive: true });
  fs.writeFileSync(postPath, serializeMarkdownDoc(data, content), "utf8");
  fs.unlinkSync(draftPath);

  const topicsFile = loadTopics(projectRoot);
  const matched = topicsFile.topics.find((t) => t.slug === slug);
  if (matched) {
    matched.status = "approved";
    saveTopics(topicsFile, projectRoot);
  }

  console.log(`승인 완료: src/content/posts/${slug}.md`);
  await runShareCommand(["--slug", slug], projectRoot);
  return 0;
}
