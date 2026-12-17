/**
 * AI 모델 비교 시험(#325)의 주소와 형식. 시험 화면(`src/app/dev/lab/325/`)과 서버의 시험용 길
 * (`src/app/api/ai/lab/compare/`)이 함께 쓴다. 시험이 끝나면 함께 지운다.
 *
 * #501 에서 모델뿐 아니라 안내문(프롬프트)도 견줄 수 있게 했다 — 같은 사진으로 이전 안내문과 수정한 안내문을 나란히 본다.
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

/**
 * 비교할 수 있는 안내문. v1 은 #494 머지 때의 것(`promptV1.ts`의 사본)이고, v2 는 앱이 지금 쓰는 것이다.
 * 서버는 이 목록에 있는 것만 쓴다.
 */
export const LAB_PROMPTS = [
    { id: "v1", label: "이전 안내문" },
    { id: "v2", label: "수정한 안내문" },
] as const;

export const LAB_PROMPT_IDS: readonly string[] = LAB_PROMPTS.map((prompt) => prompt.id);

/** 안내문을 고르지 않으면 앱이 지금 쓰는 안내문 하나로 묻는다 */
export const LAB_DEFAULT_PROMPT = "v2";

/** 결과 한 칸(모델 × 안내문)의 이름표 */
export const columnKey = (model: string, prompt: string) => `${model}:${prompt}`;

export const labCompareRequestSchema = z.object({
    /** JPEG 의 base64. 실제 앱이 보내는 것과 같은 그림이다 */
    image: z.string().min(1).max(GOODS_IMAGE_MAX_CHARS),
    models: z.array(z.string()).max(LAB_MODELS.length).optional(),
    prompts: z.array(z.string()).max(LAB_PROMPTS.length).optional(),
});

/** 모델 하나 × 안내문 하나의 결과. answer 가 null 이면 답을 받지 못한 것이고 error 가 까닭이다 */
export const labResultSchema = z.object({
    model: z.string(),
    /** 어느 안내문으로 물었는가(v1·v2) */
    prompt: z.string(),
    /** 걸린 시간(ms) */
    ms: z.number(),
    /** 그 안내문에 맞는 규칙으로 거른 답. 모르면 빈 객체 */
    answer: goodsRecognitionSchema.nullable(),
    error: z.string().optional(),
});

export const labCompareSchema = z.object({ results: z.array(labResultSchema) });

export type LabResult = z.infer<typeof labResultSchema>;
