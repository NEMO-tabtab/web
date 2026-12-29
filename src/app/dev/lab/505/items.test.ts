import { describe, expect, it } from "vitest";

import { oddsOf } from "@/lib/handleTurn/pull";

import { ITEMS, ITEM_IDS, itemOf, itemTitle } from "./items";
import { labelFontSize, labelLines } from "./keyringText";

describe("네모 도감 시험용 내용 — 시·도 이름 키링", () => {
    it("열여섯 가지이고 이름이 겹치지 않는다", () => {
        expect(ITEMS).toHaveLength(16);
        expect(new Set(ITEM_IDS).size).toBe(16);
        expect(new Set(ITEMS.map((item) => item.region)).size).toBe(16);
        expect(new Set(ITEMS.map((item) => item.short)).size).toBe(16);
    });

    it("광주광역시와 전라남도는 2026-07-01에 합쳐져 전남광주통합특별시 하나로 들어 있다", () => {
        const regions = ITEMS.map((item) => item.region);
        expect(regions).toContain("전남광주통합특별시");
        expect(regions).not.toContain("광주광역시");
        expect(regions).not.toContain("전라남도");
    });

    it("특별시·광역시는 둥근 네모, 세종은 원, 도는 방패 판이다", () => {
        for (const item of ITEMS) {
            const expected = item.region.endsWith("특별자치시")
                ? "circle"
                : item.region.endsWith("도")
                  ? "shield"
                  : "city";
            expect(item.plate, item.region).toBe(expected);
        }
    });

    it("짧은 이름은 두 글자(전남광주만 네 글자)다", () => {
        for (const item of ITEMS) {
            expect([...item.short].length, item.region).toBe(item.id === "jeonnam-gwangju" ? 4 : 2);
        }
    });

    it("모두 같은 확률이다 — 각각 6.25%이고 합이 100이다", () => {
        expect(new Set(ITEMS.map((item) => item.weight)).size).toBe(1);
        const odds = oddsOf(ITEMS);
        expect(odds.map((entry) => entry.percent)).toEqual(Array(16).fill(6.25));
        expect(odds.reduce((sum, entry) => sum + entry.percent, 0)).toBe(100);
    });

    it("희귀한 것을 따로 두지 않는다(이름표가 없다)", () => {
        for (const item of ITEMS) expect(Object.keys(item), item.id).not.toContain("rarity");
    });

    it("이름으로 찾는다", () => {
        expect(itemOf("jeju")?.region).toBe("제주특별자치도");
        expect(itemTitle(itemOf("seoul")!)).toBe("서울특별시 키링");
        expect(itemOf("없는 것")).toBeUndefined();
    });
});

describe("키링에 새기는 글", () => {
    it("세 글자까지는 한 줄, 네 글자부터는 두 줄로 나눈다", () => {
        expect(labelLines("서울")).toEqual(["서울"]);
        expect(labelLines("세종시")).toEqual(["세종시"]);
        expect(labelLines("전남광주")).toEqual(["전남", "광주"]);
        expect(labelLines("전남광주통합")).toEqual(["전남광", "주통합"]);
    });

    it("글이 길수록 글자가 작아진다", () => {
        expect(labelFontSize(labelLines("서울"))).toBeGreaterThan(labelFontSize(labelLines("세종시")));
        expect(labelFontSize(labelLines("서울"))).toBeGreaterThan(labelFontSize(labelLines("전남광주")) - 1);
        expect(labelFontSize(labelLines("전남광주"))).toBeGreaterThanOrEqual(17);
    });
});
