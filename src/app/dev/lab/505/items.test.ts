import { describe, expect, it } from "vitest";

import { oddsOf } from "@/lib/handleTurn/pull";
import { CAPSULE_EXPRESSIONS } from "@/lib/nemo/capsule";
import { EXPRESSIONS } from "@/lib/nemo/expressions";
import { POSES } from "@/lib/nemo/poses";

import { ITEMS, ITEM_IDS, itemOf } from "./items";

describe("네모 도감 시험용 예시", () => {
    it("여덟 가지이고 이름이 겹치지 않는다", () => {
        expect(ITEMS).toHaveLength(8);
        expect(new Set(ITEM_IDS).size).toBe(8);
        expect(new Set(ITEMS.map((item) => item.title)).size).toBe(8);
    });

    it("모두 앱에 이미 있는 그림이다(새로 그리지 않았다)", () => {
        for (const item of ITEMS) {
            if (item.art.kind === "nemo") {
                expect(Object.keys(POSES), item.id).toContain(item.art.pose);
                expect(Object.keys(EXPRESSIONS), item.id).toContain(item.art.expression);
            } else {
                expect(Object.keys(CAPSULE_EXPRESSIONS), item.id).toContain(item.art.expression);
            }
        }
    });

    it("모두 같은 확률이다 — 각각 12.5%이고 합이 100이다", () => {
        expect(new Set(ITEMS.map((item) => item.weight)).size).toBe(1);
        const odds = oddsOf(ITEMS);
        expect(odds.map((entry) => entry.percent)).toEqual(Array(8).fill(12.5));
        expect(odds.reduce((sum, entry) => sum + entry.percent, 0)).toBe(100);
    });

    it("희귀한 것을 따로 두지 않는다(이름표가 없다)", () => {
        for (const item of ITEMS) expect(Object.keys(item), item.id).not.toContain("rarity");
    });

    it("이름으로 찾는다", () => {
        expect(itemOf("cheer")?.title).toBe("만세 네모");
        expect(itemOf("없는 것")).toBeUndefined();
    });
});
