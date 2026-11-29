/**
 * AI 서버 함수의 응답과 문지기(#275).
 *
 * 응답은 백엔드(nemo-api)와 같은 봉투 `{ success, message, code, data | error }` 다.
 * 앱의 `apiFetch` 가 그대로 읽고, 나중에 백엔드로 옮겨도 앱은 주소만 바꾸면 된다.
 */

/** 서비스 워커·브라우저·CDN 어디에도 남기지 않는다 */
const HEADERS = { "Cache-Control": "no-store" };

export function ok(data: unknown): Response {
    return Response.json({ success: true, message: "OK", code: 200, data }, { status: 200, headers: HEADERS });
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
