/**
 * AI 서버 함수의 응답과 문지기(#275).
 *
 * 응답은 백엔드(nemo-api)와 같은 봉투 `{ success, message, code, data | error }` 다.
 * 앱의 `apiFetch` 가 그대로 읽고, 나중에 백엔드로 옮겨도 앱은 주소만 바꾸면 된다.
 */

import { GeminiError, type GeminiFailure } from "./gemini";

/** 서비스 워커·브라우저·CDN 어디에도 남기지 않는다 */
const HEADERS = { "Cache-Control": "no-store" };

/** `headers` 는 응답 본문과 따로 알릴 것(예: 어느 모델이 답했는가) — 앱의 응답 모양을 바꾸지 않는다 */
export function ok(data: unknown, headers: Record<string, string> = {}): Response {
    return Response.json(
        { success: true, message: "OK", code: 200, data },
        { status: 200, headers: { ...HEADERS, ...headers } },
    );
}

/** `error` 는 화면에 내지 않는 짧은 이름표다. 내부 사정(키, Gemini 의 응답)은 넣지 않는다 */
export function fail(status: number, error: string, message: string): Response {
    return Response.json({ success: false, message, code: status, error }, { status, headers: HEADERS });
}

/**
 * 우리 앱 화면에서 온 요청인가 — 브라우저가 붙이는 Origin 이 이 서버의 주소와 같은지 본다.
 *
 * 다른 사이트가 사용자의 브라우저로 이 함수를 불러 우리 한도를 쓰는 것을 막는다.
 * 브라우저 밖(curl 등)에서는 Origin 을 꾸밀 수 있어 완전한 막이 아니다 — 로그인과 횟수 제한은
 * 백엔드로 옮길 때 붙인다(#275).
 */
export function isSameOrigin(request: Request): boolean {
    const origin = request.headers.get("origin");
    if (!origin) return false;
    try {
        return new URL(origin).host === (request.headers.get("host") ?? new URL(request.url).host);
    } catch {
        return false;
    }
}

/** 요청 본문을 JSON 으로 읽는다. `maxChars` 를 넘거나 JSON 이 아니면 400 응답을 돌려준다 */
export async function readJson(
    request: Request,
    maxChars: number,
): Promise<{ json: unknown } | { response: Response }> {
    try {
        const text = await request.text();
        if (text.length > maxChars) return { response: fail(400, "BAD_REQUEST", "입력이 너무 길어요.") };
        return { json: JSON.parse(text) };
    } catch {
        return { response: fail(400, "BAD_REQUEST", "입력을 읽지 못했어요.") };
    }
}

const GEMINI_FAILURES: Record<GeminiFailure, [status: number, error: string, message: string]> = {
    quota: [429, "AI_QUOTA", "오늘 쓸 수 있는 횟수를 다 썼어요."],
    timeout: [504, "AI_TIMEOUT", "답을 받는 데 너무 오래 걸렸어요."],
    blocked: [502, "AI_NO_ANSWER", "답을 받지 못했어요."],
    upstream: [502, "AI_FAILED", "답을 받지 못했어요."],
};

/** Gemini 가 쓸 만한 답을 주지 않았을 때 */
export function noAnswer(): Response {
    return fail(...GEMINI_FAILURES.blocked);
}

/**
 * Gemini 호출이 던진 오류를 응답으로 바꾼다. 로그에는 무엇이 깨졌는지만 남긴다 —
 * 사용자가 보낸 글자·그림과 Gemini 의 답은 남기지 않는다(R4).
 */
export function failFromGemini(error: unknown, tag: string): Response {
    const kind: GeminiFailure = error instanceof GeminiError ? error.kind : "upstream";
    console.error(`[ai/${tag}]`, kind, error instanceof GeminiError ? (error.status ?? "") : "");
    return fail(...GEMINI_FAILURES[kind]);
}
