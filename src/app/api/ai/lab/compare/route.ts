import { handleLabCompare } from "./handler";

// 키를 읽고 밖의 서버를 부른다 — 빌드 때 미리 만들지 않고, Node 런타임에서 요청마다 돈다
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** 모델이 동시에 답하므로 가장 늦은 한 모델의 20초에 여유를 둔 값(초) */
export const maxDuration = 30;

/** 시험 화면(`/dev/lab/325`)과 같은 조건 — 개발 서버이거나 시험용 배포에서 일부러 켰을 때만 */
const ENABLED = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true";

export function POST(request: Request) {
    return handleLabCompare(request, { enabled: ENABLED, apiKey: process.env.GEMINI_API_KEY });
}
