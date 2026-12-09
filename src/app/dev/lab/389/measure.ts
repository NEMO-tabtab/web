/*
 * 숫자 폭 재기(#389). 숫자마다 폭이 다르면 세로로 쌓은 금액의 자릿수 줄이 맞지 않는다.
 * 화면은 숫자 0~9 를 같은 크기로 그려 폭을 재고, 이 함수들이 차이를 가린다.
 */

export interface WidthSpread {
    min: number;
    max: number;
    /** (가장 넓은 폭 − 가장 좁은 폭) ÷ 가장 넓은 폭, 백분율 */
    spreadPercent: number;
}

export function widthSpread(widths: readonly number[]): WidthSpread | null {
    const usable = widths.filter((width) => Number.isFinite(width) && width > 0);
    if (usable.length === 0) return null;
    const min = Math.min(...usable);
    const max = Math.max(...usable);
    return { min, max, spreadPercent: Math.round(((max - min) / max) * 1000) / 10 };
}

/** 줄이 맞는다고 볼 차이(%). 폭이 2% 넘게 다르면 쌓았을 때 눈에 띈다고 본다 — 내 기준이고 정해진 값은 아니다 */
export const EVEN_LIMIT_PERCENT = 2;

export const isEvenWidth = (spread: WidthSpread | null): boolean | null =>
    spread === null ? null : spread.spreadPercent <= EVEN_LIMIT_PERCENT;

/** 숫자 칸(한 자리가 차지하는 폭, em). 잰 가장 넓은 폭을 글자 크기로 나눈다. 못 쟀으면 기본값 */
export const cellEm = (spread: WidthSpread | null | undefined, fontSize: number, fallback = 0.62): number =>
    spread ? Math.round((spread.max / fontSize) * 100) / 100 : fallback;

/*
 * 글꼴 조각 세기 — 한글 글꼴은 글자 범위(unicode-range)로 잘려 있어서 화면에 쓰인 글자의 조각만 받는다.
 * 어떤 조각이 필요한지를 브라우저와 같은 방식으로 가린다.
 */
export type CodeRange = readonly [number, number];

/** `U+AC00-AD7F, U+B000, U+B1??` 같은 글자 범위를 숫자 쌍으로 */
export function parseUnicodeRange(text: string): CodeRange[] {
    const ranges: CodeRange[] = [];
    for (const part of text.split(",")) {
        const match = /^\s*U\+([0-9a-fA-F?]+)(?:-([0-9a-fA-F]+))?\s*$/.exec(part);
        if (!match) continue;
        const [, from, to] = match;
        if (from.includes("?")) {
            ranges.push([parseInt(from.replace(/\?/g, "0"), 16), parseInt(from.replace(/\?/g, "f"), 16)]);
        } else {
            const start = parseInt(from, 16);
            ranges.push([start, to ? parseInt(to, 16) : start]);
        }
    }
    return ranges;
}

export const coversCode = (ranges: readonly CodeRange[], code: number): boolean =>
    ranges.some(([from, to]) => code >= from && code <= to);

export interface FaceRule {
    family: string;
    /** `font-weight` 값. `400` 이나 `100 900` */
    weight: string;
    unicodeRange: string;
    urls: readonly string[];
}

/** 규칙의 굵기가 이 굵기를 담는가 */
export function weightMatches(ruleWeight: string, weight: number): boolean {
    const numbers = ruleWeight.split(/\s+/).map(Number).filter(Number.isFinite);
    if (numbers.length === 0) return false;
    if (numbers.length === 1) return numbers[0] === weight;
    return weight >= Math.min(...numbers) && weight <= Math.max(...numbers);
}

/** 글자를 그리는 데 필요한 조각 — 글자 범위가 없는 규칙은 모든 글자를 담는 것으로 본다 */
export function neededFaces(rules: readonly FaceRule[], family: string, weight: number, text: string): FaceRule[] {
    const codes = [...new Set([...text].map((char) => char.codePointAt(0) ?? 0))].filter((code) => code > 32);
    return rules.filter((rule) => {
        if (rule.family !== family || !weightMatches(rule.weight, weight)) return false;
        if (!rule.unicodeRange) return true;
        const ranges = parseUnicodeRange(rule.unicodeRange);
        return codes.some((code) => coversCode(ranges, code));
    });
}

export interface FontFileStat {
    count: number;
    bytes: number;
}

/** 글꼴 파일(woff2)만 골라 개수와 크기를 센다. 같은 주소는 한 번만 센다 */
export function fontFileStat(
    entries: readonly { name: string; encodedBodySize: number; transferSize: number }[],
): FontFileStat {
    const seen = new Map<string, number>();
    for (const entry of entries) {
        if (!/\/_next\/static\/media\/[^?]+\.woff2?(\?|$)/.test(entry.name)) continue;
        seen.set(entry.name, entry.encodedBodySize || entry.transferSize || 0);
    }
    return { count: seen.size, bytes: [...seen.values()].reduce((sum, size) => sum + size, 0) };
}

export const formatKb = (bytes: number): string => `${Math.round(bytes / 102.4) / 10}KB`;
