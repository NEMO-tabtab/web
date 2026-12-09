import { describe, expect, it } from "vitest";

import {
    EVEN_LIMIT_PERCENT,
    cellEm,
    coversCode,
    fontFileStat,
    formatKb,
    isEvenWidth,
    neededFaces,
    parseUnicodeRange,
    weightMatches,
    widthSpread,
    type FaceRule,
} from "./measure";
import { BARCODES, CONFUSING_PAIRS, DIGITS, SENTENCES, STACKED_AMOUNTS, VARIANTS } from "./variants";

describe("숫자 폭 재기 (#389)", () => {
    it("폭이 모두 같으면 차이가 0이고 줄이 맞는다", () => {
        const spread = widthSpread([22, 22, 22]);
        expect(spread).toEqual({ min: 22, max: 22, spreadPercent: 0 });
        expect(isEvenWidth(spread)).toBe(true);
    });

    it("가장 넓은 폭을 기준으로 차이를 백분율로 센다", () => {
        const spread = widthSpread([12, 20, 16]);
        expect(spread?.spreadPercent).toBe(40);
        expect(isEvenWidth(spread)).toBe(false);
    });

    it("기준 바로 위·아래에서 갈린다", () => {
        expect(isEvenWidth(widthSpread([100, 100 - EVEN_LIMIT_PERCENT]))).toBe(true);
        expect(isEvenWidth(widthSpread([100, 100 - EVEN_LIMIT_PERCENT - 1]))).toBe(false);
    });

    it("잴 수 없는 값은 건너뛰고, 쓸 값이 없으면 null 이다", () => {
        expect(widthSpread([])).toBeNull();
        expect(widthSpread([0, Number.NaN])).toBeNull();
        expect(isEvenWidth(null)).toBeNull();
        expect(widthSpread([0, 20, 20])?.spreadPercent).toBe(0);
    });
});

describe("글꼴 파일 세기 (#389)", () => {
    const entry = (name: string, size: number) => ({ name, encodedBodySize: size, transferSize: size + 300 });

    it("글꼴 파일만 세고, 같은 주소는 한 번만 센다", () => {
        const stat = fontFileStat([
            entry("https://example.test/_next/static/media/aaa.p.woff2", 20_480),
            entry("https://example.test/_next/static/media/aaa.p.woff2", 20_480),
            entry("https://example.test/_next/static/media/bbb.woff2", 10_240),
            entry("https://example.test/_next/static/chunks/app.js", 99_999),
            entry("https://example.test/photo.woff2", 5_000),
        ]);
        expect(stat).toEqual({ count: 2, bytes: 30_720 });
    });

    it("본문 크기를 알 수 없으면 전송 크기를 쓴다", () => {
        const stat = fontFileStat([
            { name: "https://example.test/_next/static/media/c.woff2", encodedBodySize: 0, transferSize: 4_096 },
        ]);
        expect(stat.bytes).toBe(4_096);
    });

    it("킬로바이트로 보여 준다", () => {
        expect(formatKb(0)).toBe("0KB");
        expect(formatKb(20_480)).toBe("20KB");
        expect(formatKb(1_536)).toBe("1.5KB");
    });
});

describe("숫자 칸 (#389)", () => {
    it("가장 넓은 폭을 글자 크기로 나눠 칸 폭(em)을 정한다", () => {
        expect(cellEm({ min: 17, max: 24, spreadPercent: 29.2 }, 40)).toBe(0.6);
        expect(cellEm(null, 40)).toBe(0.62);
        expect(cellEm(undefined, 40, 0.7)).toBe(0.7);
    });
});

describe("글꼴 조각 가리기 (#389)", () => {
    it("글자 범위를 숫자 쌍으로 읽는다", () => {
        expect(parseUnicodeRange("U+AC00-AD7F, U+B000, U+B1??")).toEqual([
            [0xac00, 0xad7f],
            [0xb000, 0xb000],
            [0xb100, 0xb1ff],
        ]);
        expect(parseUnicodeRange("")).toEqual([]);
        expect(parseUnicodeRange("not a range")).toEqual([]);
    });

    it("범위 안의 글자만 담는다", () => {
        const ranges = parseUnicodeRange("U+AC00-AD7F");
        expect(coversCode(ranges, "가".codePointAt(0) ?? 0)).toBe(true);
        expect(coversCode(ranges, "힣".codePointAt(0) ?? 0)).toBe(false);
        expect(coversCode(ranges, 0x41)).toBe(false);
    });

    it("굵기는 같거나 범위 안이면 맞다", () => {
        expect(weightMatches("400", 400)).toBe(true);
        expect(weightMatches("400", 700)).toBe(false);
        expect(weightMatches("100 900", 500)).toBe(true);
        expect(weightMatches("100 900", 950)).toBe(false);
        expect(weightMatches("", 400)).toBe(false);
    });

    const rules: FaceRule[] = [
        { family: "Hand", weight: "400", unicodeRange: "U+AC00-B3FF", urls: ["/a.woff2"] },
        { family: "Hand", weight: "400", unicodeRange: "U+B400-C3FF", urls: ["/b.woff2"] },
        { family: "Hand", weight: "700", unicodeRange: "U+AC00-B3FF", urls: ["/c.woff2"] },
        { family: "Other", weight: "400", unicodeRange: "U+AC00-B3FF", urls: ["/d.woff2"] },
        { family: "Hand", weight: "400", unicodeRange: "", urls: ["/all.woff2"] },
    ];

    it("글자가 걸치는 조각만, 같은 글꼴·굵기에서만 고른다", () => {
        const picked = neededFaces(rules, "Hand", 400, "가나 12");
        expect(picked.map((rule) => rule.urls[0])).toEqual(["/a.woff2", "/all.woff2"]);
    });

    it("공백만 있으면 범위가 있는 조각은 필요 없다", () => {
        const picked = neededFaces(rules, "Hand", 400, "   ");
        expect(picked.map((rule) => rule.urls[0])).toEqual(["/all.woff2"]);
    });
});

describe("시험 자료 (#389)", () => {
    it("글꼴 후보의 이름이 겹치지 않고, 지금의 모습이 첫째다", () => {
        const ids = VARIANTS.map((variant) => variant.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids[0]).toBe("now");
    });

    it("문장 자료가 있다", () => {
        expect(SENTENCES.length).toBeGreaterThan(0);
    });

    it("숫자 자료는 숫자만 담는다", () => {
        expect(DIGITS).toBe("0123456789");
        for (const [a, b] of CONFUSING_PAIRS) expect(`${a}${b}`).toMatch(/^\d\d$/);
        for (const code of BARCODES) expect(code).toMatch(/^\d{13}$/);
        expect(STACKED_AMOUNTS.every((value) => Number.isInteger(value) && value > 0)).toBe(true);
    });
});
