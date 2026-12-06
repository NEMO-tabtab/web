import { describe, expect, it } from "vitest";

import { PICTURE_MIXES, VARIANT_COUNTS, sampleShop, sampleVariants } from "./sample";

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

    it("가게 예시의 기기는 시리즈마다 가진 종류와 못 가진 종류가 있다", () => {
        const machines = sampleShop("mixed");
        const series = machines.flatMap((machine) => machine.tiers);
        expect(machines.length).toBeGreaterThanOrEqual(3);
        // 가진 종류가 그림을 갖고, 못 가진 종류는 그림이 없다(캐릭터 시안이 채운다)
        for (const each of series) {
            for (const variant of each.variants) {
                if (!variant.owned) expect(variant.picture).toBeNull();
            }
        }
        expect(series.some((each) => each.variants.every((variant) => !variant.owned))).toBe(true);
        expect(series.some((each) => each.variants.every((variant) => variant.owned))).toBe(true);
        expect(
            series.some(
                (each) =>
                    each.variants.some((variant) => variant.owned) && each.variants.some((variant) => !variant.owned),
            ),
        ).toBe(true);
    });

    it("가게 예시의 종류 열쇠가 겹치지 않는다", () => {
        const keys = sampleShop("mixed").flatMap((machine) =>
            machine.tiers.flatMap((tier) => tier.variants.map((v) => v.key)),
        );
        // 같은 시리즈가 두 기기에 들어 있을 수 있어 같은 열쇠가 다시 나올 수 있다 — 시리즈 안에서는 겹치지 않는다
        for (const machine of sampleShop("mixed")) {
            for (const tier of machine.tiers) {
                expect(new Set(tier.variants.map((variant) => variant.key)).size).toBe(tier.variants.length);
            }
        }
        expect(keys.length).toBeGreaterThan(0);
    });
});
