import { describe, expect, it } from "vitest";

import { truthFromRgba } from "./truth";

describe("truthFromRgba", () => {
    it("투명한 곳이 있으면 투명도를 모양으로 읽는다(앱이 저장하는 흰색 + 투명도 PNG)", () => {
        // 두 화소: 불투명한 흰색(물건), 완전히 투명한 흰색(배경)
        const rgba = Uint8ClampedArray.from([255, 255, 255, 255, 255, 255, 255, 0]);
        expect(Array.from(truthFromRgba(rgba, 2, 1).data)).toEqual([1, 0]);
    });

    it("투명한 곳이 없으면 밝기를 모양으로 읽는다(다른 도구로 만든 흑백 그림)", () => {
        const rgba = Uint8ClampedArray.from([255, 255, 255, 255, 0, 0, 0, 255]);
        expect(Array.from(truthFromRgba(rgba, 2, 1).data)).toEqual([1, 0]);
    });

    it("반투명한 가장자리는 0~1 사이 값으로 읽는다", () => {
        const rgba = Uint8ClampedArray.from([255, 255, 255, 128, 255, 255, 255, 255]);
        const mask = truthFromRgba(rgba, 2, 1);
        expect(mask.data[0]).toBeCloseTo(128 / 255);
        expect(mask.data[1]).toBe(1);
    });
});
