/**
 * 물건 알아보기의 서버 쪽 처리(#277).
 *
 * 순서: 우리 화면에서 왔는가 → 작은 JPEG 한 장인가 → 키가 있는가 → Gemini → 답을 다시 거른다.
 * 받은 그림과 Gemini 의 답은 저장하지도 로그에 남기지도 않는다(R4). 남기는 것은 실패의 종류와, 답이 어떻게 끝났는지의
 * 이름표(`outcomeOf`)뿐이다 — 왜 "모르겠대요"가 되는지 세려는 것이고, 이름·원문 같은 내용은 들어가지 않는다(#501).
 * AI 가 모르겠다고 하면 실패가 아니다 — 빈 답(`data: {}`)을 돌려준다.
 */

import {
    GOODS_IMAGE_MAX_CHARS,
    cleanGoodsRecognition,
    goodsRecognitionRequestSchema,
    goodsRecognitionSchema,
    isJpegBase64,
    type GoodsRecognition,
} from "@/lib/ai/goodsRecognition";

import { generateJson } from "../_lib/gemini";
import { fail, failFromGemini, isSameOrigin, noAnswer, ok, readJson } from "../_lib/respond";

import { MODEL, RESPONSE_SCHEMA, SYSTEM, USER_TEXT } from "./prompt";

/** 그림(base64) 말고는 `{"image":""}` 뿐이다 */
const MAX_BODY_CHARS = GOODS_IMAGE_MAX_CHARS + 100;
/** 그림은 글자보다 오래 걸린다 */
const TIMEOUT_MS = 15_000;

/**
 * 답이 어떻게 끝났는지(#501) — 로그에 남기는 이름표. 내용은 담지 않는다.
 * - named: 이름 칸에 쓸 작품·캐릭터를 알아봄
 * - original-only: 원문만 읽음(한국어로 옮기지 못함)
 * - partial: 종류·만든 곳·바코드·후보만 알아봄
 * - empty: 모델이 모두 비움(모른다고 함)
 * - filtered: 모델은 무언가 답했는데 거르는 쪽이 모두 버림 — 이것이 늘면 거르는 규칙을 다시 봐야 한다
 */
export type Outcome = "named" | "original-only" | "partial" | "empty" | "filtered";

const hasText = (value: string | undefined) => Boolean(value?.trim());

export function outcomeOf(raw: GoodsRecognition, cleaned: GoodsRecognition | null): Outcome {
    if (!cleaned) {
        const said =
            [raw.title, raw.titleOriginal, raw.character, raw.characterOriginal, raw.kind, raw.brand, raw.barcode].some(
                hasText,
            ) || Boolean(raw.alternatives?.length);
        return said ? "filtered" : "empty";
    }
    if (cleaned.title || cleaned.character) return "named";
    if (cleaned.titleOriginal || cleaned.characterOriginal) return "original-only";
    return "partial";
}

export interface GoodsRecognitionDeps {
    /** 서버 환경변수 `GEMINI_API_KEY`. 없으면(미리보기·로컬) 503 으로 답한다 */
    apiKey: string | undefined;
    fetchImpl?: typeof fetch;
}

export async function handleGoodsRecognition(request: Request, { apiKey, fetchImpl }: GoodsRecognitionDeps) {
    if (!isSameOrigin(request)) return fail(403, "FORBIDDEN", "앱 안에서만 쓸 수 있어요.");

    const body = await readJson(request, MAX_BODY_CHARS);
    if ("response" in body) return body.response;

    const parsed = goodsRecognitionRequestSchema.safeParse(body.json);
    if (!parsed.success || !isJpegBase64(parsed.data.image)) {
        return fail(400, "BAD_REQUEST", "그림을 읽지 못했어요.");
    }

    if (!apiKey) return fail(503, "AI_NOT_CONFIGURED", "지금은 물어볼 수 없어요.");

    let answer: unknown;
    try {
        answer = await generateJson({
            apiKey,
            model: MODEL,
            system: SYSTEM,
            user: USER_TEXT,
            image: { mimeType: "image/jpeg", data: parsed.data.image },
            schema: RESPONSE_SCHEMA,
            fetchImpl,
            timeoutMs: TIMEOUT_MS,
        });
    } catch (error) {
        return failFromGemini(error, "goods-recognition");
    }

    const shaped = goodsRecognitionSchema.safeParse(answer);
    if (!shaped.success) {
        console.info("[ai/goods-recognition] outcome=bad-shape");
        return noAnswer();
    }
    const cleaned = cleanGoodsRecognition(shaped.data);
    // 이름표와 개수만 — 사진·이름·원문은 남기지 않는다(R4)
    console.info(
        `[ai/goods-recognition] outcome=${outcomeOf(shaped.data, cleaned)} confidence=${cleaned?.confidence ?? "-"} alternatives=${cleaned?.alternatives?.length ?? 0}`,
    );
    return ok(cleaned ?? {});
}
