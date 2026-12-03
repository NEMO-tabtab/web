/**
 * AI 기능을 부르는 앱 쪽 입구(#275). 화면은 여기만 거친다.
 *
 * 지금은 같은 주소의 Vercel 서버 함수(`src/app/api/ai/`)를 부른다. 백엔드로 옮기면 `aiBase` 만
 * `DEFAULT_API_BASE`(`@/lib/api/client`)로 바꾼다. 응답은 백엔드와 같은 봉투(`{ success, data }`)다.
 *
 * AI 는 있으면 좋은 도움이다. 키가 없거나(미리보기·로컬), 무료 한도를 다 썼거나, 오프라인이면
 * 조용히 null 을 돌려주고 사용자는 지금처럼 직접 적는다.
 *
 * 로그인하지 않았으면 서버를 부르지 않는다(#324, `./access`). 화면도 그때는 버튼을 보여 주지 않는다.
 */

import { apiFetch } from "@/lib/api/client";

import { hasAiAccess } from "./access";
import {
    GOODS_IMAGE_MAX_CHARS,
    GOODS_RECOGNITION_PATH,
    cleanGoodsRecognition,
    goodsRecognitionSchema,
    type GoodsRecognition,
} from "./goodsRecognition";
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
    if (!needsNameSuggestion(input) || !hasAiAccess()) return null;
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

/**
 * found = 알아봄, unknown = AI 도 모름, failed = 물어보지 못함(키 없음·한도·오프라인),
 * login = 로그인하지 않아 물어보지 않음(#324)
 */
export type GoodsAnswer =
    | { kind: "found"; found: GoodsRecognition }
    | { kind: "unknown" }
    | { kind: "failed" }
    | { kind: "login" };

/** 서버 함수가 두 모델을 기다리는 시간(22초)과 함수의 제한(25초)보다 조금 길게 — 높은 모델이 늦어 가벼운 모델로 넘어가는 것까지 기다린다 */
const IMAGE_TIMEOUT_MS = 27_000;

async function toBase64(blob: Blob): Promise<string> {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    // 한 번에 펼치면 큰 그림에서 인자 수 한도에 걸린다 — 조각으로 나눈다
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
}

/**
 * 오린 물건 그림(JPEG)을 보여 주고 어떤 작품의 어떤 캐릭터인지, 어떤 종류인지 물어본다.
 * 그림은 부르는 쪽이 배경을 지우고 줄여서 넘긴다(`@/lib/cutout/render` 의 `cutoutForAi`).
 */
export async function recognizeGoods(image: Blob): Promise<GoodsAnswer> {
    if (!hasAiAccess()) return { kind: "login" };
    try {
        const data = await toBase64(image);
        if (data.length > GOODS_IMAGE_MAX_CHARS) return { kind: "failed" };
        const answer = await apiFetch(
            {
                method: "POST",
                path: GOODS_RECOGNITION_PATH,
                json: { image: data },
                baseUrl: aiBase(),
                timeoutMs: IMAGE_TIMEOUT_MS,
            },
            goodsRecognitionSchema,
        );
        const found = cleanGoodsRecognition(answer);
        return found ? { kind: "found", found } : { kind: "unknown" };
    } catch {
        // 일부러 삼킨다 — 없어도 되는 도움이고, 부른 화면이 "물어보지 못했어요"를 알린다
        return { kind: "failed" };
    }
}
