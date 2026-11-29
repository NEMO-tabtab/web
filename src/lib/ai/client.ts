/**
 * AI 기능을 부르는 앱 쪽 입구(#275). 화면은 여기만 거친다.
 *
 * 지금은 같은 주소의 Vercel 서버 함수(`src/app/api/ai/`)를 부른다. 백엔드로 옮기면 `aiBase` 만
 * `DEFAULT_API_BASE`(`@/lib/api/client`)로 바꾼다. 응답은 백엔드와 같은 봉투(`{ success, data }`)다.
 *
 * AI 는 있으면 좋은 도움이다. 키가 없거나(미리보기·로컬), 무료 한도를 다 썼거나, 오프라인이면
 * 조용히 null 을 돌려주고 사용자는 지금처럼 직접 적는다.
 */

import { apiFetch } from "@/lib/api/client";

import {
    NAME_SUGGESTION_PATH,
    cleanNameSuggestion,
    nameSuggestionSchema,
    needsNameSuggestion,
    type NameSuggestion,
    type NameSuggestionRequest,
} from "./nameSuggestion";

const aiBase = () => window.location.origin;

/** 서버 함수가 Gemini 를 기다리는 시간(12초)보다 조금 길게 */
const TIMEOUT_MS = 15_000;

/** 일본어·한자로 적힌 제품명·브랜드의 한국어·영어 이름을 제안받는다. 받지 못하면 null */
export async function suggestName(input: NameSuggestionRequest): Promise<NameSuggestion | null> {
    if (!needsNameSuggestion(input)) return null;
    try {
        const data = await apiFetch(
            { method: "POST", path: NAME_SUGGESTION_PATH, json: input, baseUrl: aiBase(), timeoutMs: TIMEOUT_MS },
            nameSuggestionSchema,
        );
        return cleanNameSuggestion(data);
    } catch {
        // 일부러 삼킨다 — 제안은 없어도 되는 도움이고, 부른 화면이 "받지 못했어요"를 알린다
        return null;
    }
}
