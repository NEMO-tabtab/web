/**
 * 물건 알아보기의 서버 쪽 처리(#277).
 *
 * 순서: 우리 화면에서 왔는가 → 작은 JPEG 한 장인가 → 키가 있는가 → Gemini → 답을 다시 거른다.
 * 받은 그림과 Gemini 의 답은 저장하지도 로그에 남기지도 않는다(R4). 남기는 것은 실패의 종류뿐이다.
 * AI 가 모르겠다고 하면 실패가 아니다 — 빈 답(`data: {}`)을 돌려준다.
 */

import {
    GOODS_IMAGE_MAX_CHARS,
    cleanGoodsRecognition,
    goodsRecognitionRequestSchema,
    goodsRecognitionSchema,
    isJpegBase64,
} from "@/lib/ai/goodsRecognition";

import { generateJsonWithFallback } from "../_lib/gemini";
import { fail, failFromGemini, isSameOrigin, noAnswer, ok, readJson } from "../_lib/respond";

import { BUDGET_MS, MODEL_STEPS, RESPONSE_SCHEMA, SYSTEM, USER_TEXT } from "./prompt";

/** 그림(base64) 말고는 `{"image":""}` 뿐이다 */
const MAX_BODY_CHARS = GOODS_IMAGE_MAX_CHARS + 100;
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
    let model: string;
    try {
        // 높은 모델부터 묻고, 무료 한도가 차면 가벼운 모델로 내려간다(#327)
        ({ answer, model } = await generateJsonWithFallback({
            apiKey,
            system: SYSTEM,
            user: USER_TEXT,
            image: { mimeType: "image/jpeg", data: parsed.data.image },
            schema: RESPONSE_SCHEMA,
            fetchImpl,
            steps: MODEL_STEPS,
            budgetMs: BUDGET_MS,
        }));
    } catch (error) {
        return failFromGemini(error, "goods-recognition");
    }

    const shaped = goodsRecognitionSchema.safeParse(answer);
    if (!shaped.success) return noAnswer();
    // 어느 모델이 답했는지는 본문이 아니라 헤더로 알린다 — 머지한 뒤 운영에서 확인하려는 것이다
    return ok(cleanGoodsRecognition(shaped.data) ?? {}, { "x-ai-model": model });
}
