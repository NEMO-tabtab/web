/**
 * 이름 제안(#275) — 일본어·한자로 적힌 제품명·브랜드를 한국어나 영어로 바꿔 제안받는다.
 *
 * 앱(`./client`)과 서버 함수(`src/app/api/ai/name-suggestion/`)가 함께 쓰는 주소와 형식이다.
 * 서버 함수를 백엔드로 옮겨도 이 주소와 형식은 그대로 둔다 — 앱에서 바뀌는 것은 `./client` 의 서버 주소뿐이다.
 */

import { z } from "zod";

import { CONTRIBUTE_TEXT_LIMIT, isKoreanOrEnglish, tidyContributionText } from "@/lib/api/barcode";

export const NAME_SUGGESTION_PATH = "/api/ai/name-suggestion";

/** 공유 창의 칸과 같은 길이까지만 받는다 — 긴 글을 보내 남의 한도를 쓰지 못하게 하는 첫 번째 막이다 */
export const nameSuggestionRequestSchema = z.object({
    name: z.string().max(CONTRIBUTE_TEXT_LIMIT),
    brandName: z.string().max(CONTRIBUTE_TEXT_LIMIT).optional(),
});

export const nameSuggestionSchema = z.object({
    name: z.string(),
    brandName: z.string().optional(),
});

export type NameSuggestionRequest = z.infer<typeof nameSuggestionRequestSchema>;
export type NameSuggestion = z.infer<typeof nameSuggestionSchema>;

/** 제안받을 것이 있는가 — 한국어·영어가 아닌 글자가 이름이나 브랜드에 섞여 있을 때만 */
export function needsNameSuggestion(input: NameSuggestionRequest): boolean {
    return !isKoreanOrEnglish(input.name) || !isKoreanOrEnglish(input.brandName ?? "");
}

/**
 * AI 가 준 답을 공유 창에 넣을 수 있는 모양으로 다듬는다. 쓸 수 없으면 null.
 *
 * AI 는 시킨 대로만 답하지 않는다. 그래서 공유 창과 같은 규칙(길이, 한국어·영어만)으로 한 번 더 거른다.
 * 서버에서 한 번, 받은 앱에서 한 번 쓴다 — 서버가 바뀌어도 앱이 받은 값을 그대로 믿지 않게 한다.
 */
export function cleanNameSuggestion(raw: NameSuggestion): NameSuggestion | null {
    const name = tidyContributionText(raw.name);
    if (!name || !isKoreanOrEnglish(name)) return null;

    const brandName = tidyContributionText(raw.brandName ?? "");
    // 브랜드만 못 쓰는 답이면 이름은 살린다
    return brandName && isKoreanOrEnglish(brandName) ? { name, brandName } : { name };
}
