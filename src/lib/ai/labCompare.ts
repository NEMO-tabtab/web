/**
 * AI 모델 비교 시험(#325)의 주소와 형식. 시험 화면(`src/app/dev/lab/325/`)과 서버의 시험용 길
 * (`src/app/api/ai/lab/compare/`)이 함께 쓴다. 시험이 끝나면 함께 지운다.
 */

import { z } from "zod";

import { GOODS_IMAGE_MAX_CHARS, goodsRecognitionSchema } from "./goodsRecognition";

export const LAB_COMPARE_PATH = "/api/ai/lab/compare";

/** 비교할 수 있는 모델. 서버는 이 목록에 있는 것만 부른다 */
export const LAB_MODELS = [
    { id: "gemini-3.5-flash-lite", label: "가벼운 모델" },
    { id: "gemini-3.8-flash", label: "높은 모델" },
] as const;

export const LAB_MODEL_IDS: readonly string[] = LAB_MODELS.map((model) => model.id);

export const labCompareRequestSchema = z.object({
    /** JPEG 의 base64. 실제 앱이 보내는 것과 같은 그림이다 */
    image: z.string().min(1).max(GOODS_IMAGE_MAX_CHARS),
    models: z.array(z.string()).max(LAB_MODELS.length).optional(),
});

/** 모델 하나의 결과. answer 가 null 이면 답을 받지 못한 것이고 error 가 까닭이다 */
export const labResultSchema = z.object({
    model: z.string(),
    /** 걸린 시간(ms) */
    ms: z.number(),
    /** 앱이 쓰는 것과 같은 규칙으로 거른 답. 모르면 빈 객체 */
    answer: goodsRecognitionSchema.nullable(),
    error: z.string().optional(),
});

export const labCompareSchema = z.object({ results: z.array(labResultSchema) });

export type LabResult = z.infer<typeof labResultSchema>;
