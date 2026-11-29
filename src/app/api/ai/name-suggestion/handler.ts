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

import { generateJson } from "../_lib/gemini";
import { fail, failFromGemini, isSameOrigin, noAnswer, ok, readJson } from "../_lib/respond";

import { MODEL, RESPONSE_SCHEMA, SYSTEM, buildUserText } from "./prompt";

/** 이름과 브랜드가 50자씩이라 정상 요청은 이보다 훨씬 짧다 */
const MAX_BODY_CHARS = 1_000;

export interface NameSuggestionDeps {
    /** 서버 환경변수 `GEMINI_API_KEY`. 없으면(미리보기·로컬) 503 으로 답한다 */
    apiKey: string | undefined;
    fetchImpl?: typeof fetch;
}

export async function handleNameSuggestion(request: Request, { apiKey, fetchImpl }: NameSuggestionDeps) {
    if (!isSameOrigin(request)) return fail(403, "FORBIDDEN", "앱 안에서만 쓸 수 있어요.");

    const body = await readJson(request, MAX_BODY_CHARS);
    if ("response" in body) return body.response;

    const parsed = nameSuggestionRequestSchema.safeParse(body.json);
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
        return failFromGemini(error, "name-suggestion");
    }

    const shaped = nameSuggestionSchema.safeParse(answer);
    const suggestion = shaped.success ? cleanNameSuggestion(shaped.data) : null;
    if (!suggestion) return noAnswer();

    // 브랜드를 보내지 않았는데 모델이 지어낸 브랜드는 버린다
    return ok(brandName ? suggestion : { name: suggestion.name });
}
