/**
 * AI 모델 비교 시험(#325)의 앱 쪽 입구. 시험 화면만 쓴다. 시험이 끝나면 함께 지운다.
 * 시험용 배포에서만 서버가 답한다 — 운영에서는 404 라 null 을 돌려준다.
 */

import { apiFetch } from "@/lib/api/client";

import { GOODS_IMAGE_MAX_CHARS } from "./goodsRecognition";
import { LAB_COMPARE_PATH, labCompareSchema, type LabResult } from "./labCompare";

/** 서버가 모델×안내문을 동시에 부르고 가장 늦은 하나를 20초까지 기다리므로 그보다 조금 길게 */
const TIMEOUT_MS = 28_000;

async function toBase64(blob: Blob): Promise<string> {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
}

export interface CompareOptions {
    /** 비교할 모델. 없으면 서버가 목록의 모두를 쓴다 */
    models?: readonly string[];
    /** 비교할 안내문. 없으면 서버가 앱이 지금 쓰는 안내문 하나를 쓴다 */
    prompts?: readonly string[];
}

/** 같은 그림을 고른 모델·안내문에 보내 답을 나란히 받는다. 받지 못하면 null */
export async function compareModels(image: Blob, options: CompareOptions = {}): Promise<LabResult[] | null> {
    try {
        const data = await toBase64(image);
        if (data.length > GOODS_IMAGE_MAX_CHARS) return null;
        const { results } = await apiFetch(
            {
                method: "POST",
                path: LAB_COMPARE_PATH,
                json: {
                    image: data,
                    ...(options.models && { models: options.models }),
                    ...(options.prompts && { prompts: options.prompts }),
                },
                baseUrl: window.location.origin,
                timeoutMs: TIMEOUT_MS,
            },
            labCompareSchema,
        );
        return results;
    } catch {
        return null;
    }
}
