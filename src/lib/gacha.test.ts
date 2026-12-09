import { describe, expect, it } from "vitest";

import type { ProductCatalog, ProductOrigin } from "@/lib/db";

import { isGacha } from "./gacha";

const ORIGIN: ProductOrigin = {
    shopId: "shop-1",
    shopName: "가게",
    layoutVersion: 1,
    floorId: "f1",
    floorLabel: "1층",
    slotId: "s1",
    machineNumber: 3,
    tier: 0,
    seriesId: null,
    seriesName: null,
};

const CATALOG: ProductCatalog = {
    seriesId: null,
    seriesName: "내 시리즈",
    variantId: null,
    variantName: null,
};

describe("가챠로 뽑았다고 기록된 물건 (#400)", () => {
    it("뽑은 곳을 골랐으면 가챠다", () => {
        expect(isGacha({ origin: ORIGIN })).toBe(true);
        expect(isGacha({ origin: ORIGIN, catalog: null })).toBe(true);
    });

    it("시리즈를 적었으면 가챠다 — '방금 뽑았어요'로 만든 기록도 여기에 든다", () => {
        expect(isGacha({ catalog: CATALOG })).toBe(true);
        expect(isGacha({ origin: null, catalog: CATALOG })).toBe(true);
    });

    it("둘 다 없으면 가챠로 알 수 없다 — 칸이 생기기 전(2026-11)의 옛 기록도 같다", () => {
        expect(isGacha({})).toBe(false);
        expect(isGacha({ origin: null, catalog: null })).toBe(false);
        expect(isGacha({ origin: undefined, catalog: undefined })).toBe(false);
    });
});
