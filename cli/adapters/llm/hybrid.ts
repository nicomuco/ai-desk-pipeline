import type { DraftInput, DraftResult, LlmAdapter } from "./types.ts";

export function buildPromptBundle(input: DraftInput): string {
  const { topic, links, site, slug } = input;
  const linkLines =
    links.length > 0
      ? links.map(
          (l) =>
            `- \`{{link:${l.id}}}\` (${l.name}, 상태: ${l.status}, 유형: ${l.disclosure_type}, 가격 메모: ${l.price_note || "공식 페이지 참고"})`
        )
      : ["- (연결된 링크 없음 — 필요 시 data/links.yaml에 먼저 등록하세요)"];

  const sourceLines =
    topic.source_urls.length > 0
      ? topic.source_urls.map((u) => `- ${u}`)
      : ["- (공식 문서 URL을 추가하세요)"];

  return `# 작성 프롬프트 번들: ${topic.id}

- **제목 후보**: ${topic.title}
- **슬러그**: \`${slug}\`
- **카테고리**: \`${topic.category}\`
- **키워드**: ${topic.keywords.join(", ") || "(없음)"}

## 수집된 요약 (근거 범위)
${topic.summary || "(RSS 요약 없음 — 반드시 공식 문서 확인 후 작성)"}

## 출처 URL
${sourceLines.join("\n")}

## 허용 제휴/공식 링크 토큰
본문에는 원시 URL 대신 반드시 아래 토큰 형식만 사용하세요. (\`[텍스트]({{link:id}})\` 형식 금지)
${linkLines.join("\n")}

## 필수 작성 규칙
1. **필수 섹션**: \`## 핵심 요약\`, \`## 비교표\`, \`## 장단점 및 추천 대상\`, \`## 출처 및 확인일\`
2. **사실 기준**: 공식 문서·요약에서 확인된 사실만 적고, 미확인 가격/수치/할인율은 단정하지 마세요.
3. **금지어(거짓 체험/과장 표현 금지)**: ${site.forbiddenPhrases.join(", ")}
4. **표기**: 비교표는 표준 Markdown 표(\`| ... |\`)로 작성하세요.
`;
}

export function buildDraftSkeleton(input: DraftInput): string {
  const { topic, links, today } = input;
  const tableRows =
    links.length > 0
      ? links.map((l) => `| {{link:${l.id}}} | ${l.price_note || "공식 페이지 확인 필요"} | 핵심 특징 입력 |`).join("\n")
      : "| 항목 A | 공식 페이지 확인 필요 | 핵심 특징 입력 |";

  const sourceLines =
    topic.source_urls.length > 0
      ? topic.source_urls.map((u) => `- ${u}`).join("\n")
      : "- (공식 문서 출처 URL 입력)";

  return `## 핵심 요약

- ${topic.summary || "공식 문서 기준으로 주요 기능과 요금제를 정리합니다."}
- (핵심 결론 2~3줄 작성)

## 비교표

| 툴 / 장비 | 가격·플랜 참고 | 주요 특징 |
| --- | --- | --- |
${tableRows}

## 장단점 및 추천 대상

### 장점
- (공식 문서 기준 강점 정리)

### 주의할 점 / 한계
- (제한 사항·유료 전환 기준 정리)

### 이런 분께 추천
- (구체적 활용 시나리오 2~3개)

## 출처 및 확인일

${sourceLines}
- 확인일: ${today}
`;
}

export class HybridLlmAdapter implements LlmAdapter {
  readonly provider = "hybrid" as const;

  async generateDraft(input: DraftInput): Promise<DraftResult> {
    return {
      promptBundle: buildPromptBundle(input),
      draftBody: buildDraftSkeleton(input),
    };
  }
}
