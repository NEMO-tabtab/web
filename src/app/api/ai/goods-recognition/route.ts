import { handleGoodsRecognition } from "./handler";

// 키를 읽고 밖의 서버를 부른다 — 빌드 때 미리 만들지 않고, Node 런타임에서 요청마다 돈다
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** 두 모델을 기다리는 시간을 합친 22초(`prompt.ts` 의 BUDGET_MS)에 여유를 둔 값(초). Hobby 요금제의 한도 안이다 */
export const maxDuration = 25;

export function POST(request: Request) {
    return handleGoodsRecognition(request, { apiKey: process.env.GEMINI_API_KEY });
}
