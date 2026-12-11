/*
 * 찜의 참고 링크(#216). 화면에서 그대로 눌러 여는 주소라 http·https 만 받는다.
 */

/** 붙여 넣은 글에서 주소를 찾는다. 공유한 글 전체("이거 귀엽다 https://…")를 넣는 일이 많다 */
const INSIDE_TEXT = /https?:\/\/[^\s<>"']+/i;
/** 앞의 https:// 없이 적은 주소("www.example.com/item/1") */
const BARE_HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(:\d+)?([/?#]\S*)?$/i;

/** 열 수 있는 주소로 정리한다. 주소가 아니면(비었거나, javascript: 같은 것이면) 빈 문자열 */
export function normalizeLink(raw: string): string {
    const text = raw.trim();
    if (!text) return "";
    const candidate = text.match(INSIDE_TEXT)?.[0] ?? (BARE_HOST.test(text) ? `https://${text}` : null);
    if (!candidate) return "";
    try {
        const url = new URL(candidate);
        return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
    } catch {
        return "";
    }
}

/** 적은 것이 있는데 주소로 읽을 수 없는가 — 화면이 저장 전에 알려 준다 */
export const isBadLink = (raw: string): boolean => raw.trim() !== "" && normalizeLink(raw) === "";
