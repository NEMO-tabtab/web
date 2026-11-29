/**
 * 이름 제안의 서버 쪽 처리(#275). `route.ts` 에서 떼어 둔 것은 키와 fetch 를 바꿔 끼워 테스트하려는 것이다.
 *
 * 순서: 우리 화면에서 왔는가 → 입력이 짧고 제안할 것이 있는가 → 키가 있는가 → Gemini → 답을 다시 거른다.
 * 사용자가 적은 글자와 Gemini 의 답은 로그에 남기지 않는다(R4). 남기는 것은 실패의 종류뿐이다.
 */

import {
    cleanNameSuggestion,
    nameSuggestionRequestSchema,
    nameSuggestionSchema,
    needsNameSuggestion,
} from "@/lib/ai/nameSuggestion";
import { tidyContributionText } from "@/lib/api/barcode";

import { GeminiError, generateJson, type GeminiFailure } from "../_lib/gemini";
import { fail, isSameOrigin, ok } from "../_lib/respond";

import { MODEL, RESPONSE_SCHEMA, SYSTEM, buildUserText } from "./prompt";

/** 이름과 브랜드가 50자씩이라 정상 요청은 이보다 훨씬 짧다 */
const MAX_BODY_CHARS = 1_000;

const GEMINI_FAILURES: Record<GeminiFailure, [status: number, error: string, message: string]> = {
    quota: [429, "AI_QUOTA", "오늘 쓸 수 있는 제안을 다 썼어요."],
    timeout: [504, "AI_TIMEOUT", "제안을 받는 데 너무 오래 걸렸어요."],
    blocked: [502, "AI_NO_ANSWER", "제안을 받지 못했어요."],
    upstream: [502, "AI_FAILED", "제안을 받지 못했어요."],
};

export interface NameSuggestionDeps {
    /** 서버 환경변수 `GEMINI_API_KEY`. 없으면(미리보기·로컬) 503 으로 답한다 */
    apiKey: string | undefined;
    fetchImpl?: typeof fetch;
}

export async function handleNameSuggestion(request: Request, { apiKey, fetchImpl }: NameSuggestionDeps) {
    if (!isSameOrigin(request)) return fail(403, "FORBIDDEN", "앱 안에서만 쓸 수 있어요.");

    let json: unknown;
    try {
        const text = await request.text();
        if (text.length > MAX_BODY_CHARS) return fail(400, "BAD_REQUEST", "입력이 너무 길어요.");
        json = JSON.parse(text);
    } catch {
        return fail(400, "BAD_REQUEST", "입력을 읽지 못했어요.");
    }

    const parsed = nameSuggestionRequestSchema.safeParse(json);
    if (!parsed.success) return fail(400, "BAD_REQUEST", "입력을 읽지 못했어요.");

    // 앱이 보내는 값과 같은 규칙으로 다듬는다 — 제어 문자와 겹친 공백이 모델로 가지 않게
    const name = tidyContributionText(parsed.data.name);
    const brandName = tidyContributionText(parsed.data.brandName ?? "");
    const input = brandName ? { name, brandName } : { name };
    if (!name || !needsNameSuggestion(input)) return fail(400, "NOTHING_TO_SUGGEST", "제안할 것이 없어요.");

    if (!apiKey) return fail(503, "AI_NOT_CONFIGURED", "지금은 제안을 쓸 수 없어요.");

    let answer: unknown;
    try {
        answer = await generateJson({
            apiKey,
            model: MODEL,
            system: SYSTEM,
            user: buildUserText(input),
            schema: RESPONSE_SCHEMA,
            fetchImpl,
        });
    } catch (error) {
        const kind: GeminiFailure = error instanceof GeminiError ? error.kind : "upstream";
        // 무엇이 깨졌는지만 남긴다. 입력과 답은 남기지 않는다
        console.error("[ai/name-suggestion]", kind, error instanceof GeminiError ? (error.status ?? "") : "");
        return fail(...GEMINI_FAILURES[kind]);
    }

    const shaped = nameSuggestionSchema.safeParse(answer);
    const suggestion = shaped.success ? cleanNameSuggestion(shaped.data) : null;
    if (!suggestion) return fail(...GEMINI_FAILURES.blocked);

    // 브랜드를 보내지 않았는데 모델이 지어낸 브랜드는 버린다
    return ok(brandName ? suggestion : { name: suggestion.name });
}
