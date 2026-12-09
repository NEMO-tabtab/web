import type { FaceRule } from "./measure";

/*
 * 브라우저에 올라온 글꼴 규칙(@font-face)과 조각 파일의 크기를 읽는다(#389).
 * 화면에서만 쓰는 도구라 서버에서는 부르지 않는다.
 */

const stripQuotes = (value: string) => value.replace(/["']/g, "").trim();

/** 화면에 올라온 @font-face 규칙을 모은다. 읽을 수 없는 스타일시트(다른 출처)는 건너뛴다 */
export function readFaceRules(): FaceRule[] {
    const rules: FaceRule[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
        let list: CSSRuleList;
        try {
            list = sheet.cssRules;
        } catch {
            continue;
        }
        for (const rule of Array.from(list)) {
            if (!(rule instanceof CSSFontFaceRule)) continue;
            const style = rule.style;
            const urls = [...style.getPropertyValue("src").matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(
                (match) => match[1],
            );
            rules.push({
                family: stripQuotes(style.getPropertyValue("font-family")),
                weight: style.getPropertyValue("font-weight").trim(),
                unicodeRange: style.getPropertyValue("unicode-range").trim(),
                urls,
            });
        }
    }
    return rules;
}

/** 글꼴 목록에서 첫 글꼴 이름 — 화면이 실제로 쓰는 글꼴을 규칙의 이름과 맞춰 볼 때 쓴다 */
export const firstFamily = (fontFamily: string): string => stripQuotes(fontFamily.split(",")[0] ?? "");

const sizes = new Map<string, number>();

/** 조각 파일 하나의 크기(바이트). 응답 머리글로 재고, 없으면 내려받아 센다 */
export async function sizeOfFile(url: string): Promise<number> {
    const known = sizes.get(url);
    if (known !== undefined) return known;
    let size = 0;
    try {
        const head = await fetch(url, { method: "HEAD" });
        size = Number(head.headers.get("content-length")) || 0;
        if (!size) size = (await (await fetch(url)).blob()).size;
    } catch {
        size = 0;
    }
    sizes.set(url, size);
    return size;
}
