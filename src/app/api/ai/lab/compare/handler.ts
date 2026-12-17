/**
 * AI 모델 비교의 서버 쪽 처리(#325). 시험용이라 시험용 배포(`NEXT_PUBLIC_ENABLE_DEV_TOOLS`)에서만 열린다.
 *
 * 같은 그림을 모델마다, 안내문마다 한 번씩 보내 답과 걸린 시간을 나란히 돌려준다(#501에서 안내문 비교를 더했다).
 * v2 는 앱이 쓰는 것과 같은 지시문·응답 형식·거르기이고, v1 은 이전 것의 사본이다(`./promptV1`).
 * 받은 그림과 답은 저장하지도 로그에 남기지도 않는다(R4). 한도를 쓰므로 사용자가 누를 때만 부른다.
 */

import { cleanGoodsRecognition, goodsRecognitionSchema, isJpegBase64 } from "@/lib/ai/goodsRecognition";
import {
    LAB_DEFAULT_PROMPT,
    LAB_MODEL_IDS,
    LAB_PROMPT_IDS,
    labCompareRequestSchema,
    type LabResult,
} from "@/lib/ai/labCompare";

import { GeminiError, generateJson } from "../../_lib/gemini";
import { fail, isSameOrigin, ok, readJson } from "../../_lib/respond";
import { RESPONSE_SCHEMA, SYSTEM, USER_TEXT } from "../../goods-recognition/prompt";

import { RESPONSE_SCHEMA_V1, SYSTEM_V1, cleanGoodsRecognitionV1 } from "./promptV1";

/** 그림(base64) 말고는 모델·안내문 이름 몇 개뿐이다 */
const MAX_BODY_CHARS = 400_000 + 700;
const TIMEOUT_MS = 20_000;

/** 안내문마다 무엇을 보내고 어떻게 거르는가 */
const PROMPTS: Record<
    string,
    { system: string; schema: Record<string, unknown>; clean: typeof cleanGoodsRecognition }
> = {
    v1: { system: SYSTEM_V1, schema: RESPONSE_SCHEMA_V1, clean: cleanGoodsRecognitionV1 },
    v2: { system: SYSTEM, schema: RESPONSE_SCHEMA, clean: cleanGoodsRecognition },
};

export interface LabCompareDeps {
    /** 시험용 배포인가. 아니면 404 로 답한다 */
    enabled: boolean;
    apiKey: string | undefined;
    fetchImpl?: typeof fetch;
}

export async function handleLabCompare(request: Request, { enabled, apiKey, fetchImpl }: LabCompareDeps) {
    // 운영에서는 이 길이 있는지도 알 수 없게 한다
    if (!enabled) return fail(404, "NOT_FOUND", "없는 주소예요.");
    if (!isSameOrigin(request)) return fail(403, "FORBIDDEN", "앱 안에서만 쓸 수 있어요.");

    const body = await readJson(request, MAX_BODY_CHARS);
    if ("response" in body) return body.response;

    const parsed = labCompareRequestSchema.safeParse(body.json);
    if (!parsed.success || !isJpegBase64(parsed.data.image)) return fail(400, "BAD_REQUEST", "그림을 읽지 못했어요.");

    // 목록에 없는 모델·안내문은 쓰지 않는다 — 시험용 길로 아무 모델이나 아무 지시문이나 쓰지 못하게
    const models = (parsed.data.models ?? LAB_MODEL_IDS).filter((model) => LAB_MODEL_IDS.includes(model));
    if (models.length === 0) return fail(400, "BAD_REQUEST", "비교할 모델을 읽지 못했어요.");
    const prompts = (parsed.data.prompts ?? [LAB_DEFAULT_PROMPT]).filter((prompt) => LAB_PROMPT_IDS.includes(prompt));
    if (prompts.length === 0) return fail(400, "BAD_REQUEST", "비교할 안내문을 읽지 못했어요.");

    if (!apiKey) return fail(503, "AI_NOT_CONFIGURED", "지금은 물어볼 수 없어요.");

    const results = await Promise.all(
        models.flatMap((model) =>
            prompts.map(async (promptId): Promise<LabResult> => {
                const prompt = PROMPTS[promptId];
                const startedAt = Date.now();
                try {
                    const answer = await generateJson({
                        apiKey,
                        model,
                        system: prompt.system,
                        user: USER_TEXT,
                        image: { mimeType: "image/jpeg", data: parsed.data.image },
                        schema: prompt.schema,
                        fetchImpl,
                        timeoutMs: TIMEOUT_MS,
                    });
                    const shaped = goodsRecognitionSchema.safeParse(answer);
                    return {
                        model,
                        prompt: promptId,
                        ms: Date.now() - startedAt,
                        answer: shaped.success ? (prompt.clean(shaped.data) ?? {}) : null,
                        ...(!shaped.success && { error: "shape" }),
                    };
                } catch (error) {
                    return {
                        model,
                        prompt: promptId,
                        ms: Date.now() - startedAt,
                        answer: null,
                        error: error instanceof GeminiError ? error.kind : "upstream",
                    };
                }
            }),
        ),
    );

    return ok({ results });
}
