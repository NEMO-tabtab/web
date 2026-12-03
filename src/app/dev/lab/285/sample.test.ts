import { describe, expect, it } from "vitest";

import { PICTURE_MIXES, VARIANT_COUNTS, sampleVariants } from "./sample";

describe("종류별 스티커 칸 시험의 예시 데이터(#285)", () => {
    it("요청한 수만큼 만들고, 열쇠와 이름이 겹치지 않는다", () => {
        for (const total of VARIANT_COUNTS) {
            const variants = sampleVariants(total, "mixed");
            expect(variants).toHaveLength(total);
            expect(new Set(variants.map((variant) => variant.key)).size).toBe(total);
            expect(new Set(variants.map((variant) => variant.name)).size).toBe(total);
        }
    });

    it("그림 섞기 선택마다 모양이 맞게 나온다", () => {
        const kinds = (mix: (typeof PICTURE_MIXES)[number]["id"]) =>
            new Set(
                sampleVariants(12, mix).map((variant) =>
                    variant.picture ? (variant.picture.sticker ? "sticker" : "photo") : "none",
                ),
            );
        expect(kinds("mixed")).toEqual(new Set(["sticker", "photo", "none"]));
        expect(kinds("sticker")).toEqual(new Set(["sticker"]));
        expect(kinds("photo")).toEqual(new Set(["photo"]));
        expect(kinds("none")).toEqual(new Set(["none"]));
    });

    it("여러 개 가진 종류와 하나만 가진 종류가 함께 있다", () => {
        const counts = new Set(sampleVariants(20, "mixed").map((variant) => variant.count));
        expect(counts).toEqual(new Set([1, 2, 3]));
    });
});
