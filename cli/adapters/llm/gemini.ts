import { GoogleGenAI } from "@google/genai";
import { buildPromptBundle } from "./hybrid.ts";
import type { DraftInput, DraftResult, LlmAdapter } from "./types.ts";

export class GeminiLlmAdapter implements LlmAdapter {
  readonly provider = "gemini" as const;

  async generateDraft(input: DraftInput): Promise<DraftResult> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        "GEMINI_API_KEY 환경변수가 설정되지 않았습니다. 무과금 기본 모드(--provider hybrid)를 사용하거나 .env/환경변수에 키를 설정한 뒤 다시 시도하세요."
      );
    }

    const promptBundle = buildPromptBundle(input);
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model,
      contents: `${promptBundle}\n\n위 조건을 지켜 frontmatter를 제외한 순수 Markdown 본문만 한국어로 작성하세요.`,
    });

    const draftBody = (response.text ?? "").trim();
    if (!draftBody) {
      throw new Error("Gemini API 응답 본문이 비어 있습니다.");
    }

    return {
      promptBundle,
      draftBody: `${draftBody}\n`,
    };
  }
}
