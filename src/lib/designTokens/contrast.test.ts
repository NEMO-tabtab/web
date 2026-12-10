import { describe, expect, it } from "vitest";

import { contrastRatio, meets, mixOver, parseHex, relativeLuminance, showRatio } from "./contrast";

describe("글자 대비 계산 (#390)", () => {
    it("색을 읽는다", () => {
        expect(parseHex("#ffffff")).toEqual([255, 255, 255]);
        expect(parseHex("1c1b19")).toEqual([28, 27, 25]);
        expect(parseHex("#fa0")).toEqual([255, 170, 0]);
        expect(parseHex("#12")).toBeNull();
        expect(parseHex("not a color")).toBeNull();
    });

    it("검정과 흰색은 21:1, 같은 색은 1:1이다", () => {
        expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
        expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
        expect(contrastRatio("#8b8680", "#8b8680")).toBeCloseTo(1, 5);
    });

    it("잘 알려진 값과 맞는다 — #767676 은 흰 바탕에서 4.54:1(통과), #777777 은 4.48:1(미달)", () => {
        expect(contrastRatio("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
        expect(meets(contrastRatio("#767676", "#ffffff"), 4.5)).toBe(true);
        expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
        expect(meets(contrastRatio("#777777", "#ffffff"), 4.5)).toBe(false);
    });

    it("휘도는 흰색이 1, 검정이 0이고 읽을 수 없는 색은 NaN 이다", () => {
        expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 5);
        expect(relativeLuminance("#000")).toBe(0);
        expect(Number.isNaN(relativeLuminance("nope"))).toBe(true);
        expect(meets(contrastRatio("nope", "#fff"), 4.5)).toBe(false);
    });

    it("투명도를 얹은 색을 섞는다", () => {
        expect(mixOver("#ffffff", "#000000", 0.5)).toBe("#808080");
        expect(mixOver("#ffffff", "#000000", 1)).toBe("#ffffff");
        expect(mixOver("#ffffff", "#000000", 0)).toBe("#000000");
        expect(mixOver("nope", "#123456", 0.5)).toBe("#123456");
    });

    it("보이는 비율은 둘째 자리에서 버려 4.499 가 4.5 로 보이지 않는다", () => {
        expect(showRatio(4.499)).toBe("4.49");
        expect(showRatio(4.5)).toBe("4.50");
        expect(showRatio(21)).toBe("21.00");
        expect(showRatio(Number.NaN)).toBe("—");
    });
});
