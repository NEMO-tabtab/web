import { describe, expect, it } from "vitest";

import { oddsOf } from "@/lib/handleTurn/pull";
import { CAPSULE_EXPRESSIONS } from "@/lib/nemo/capsule";
import { EXPRESSIONS } from "@/lib/nemo/expressions";
import { POSES } from "@/lib/nemo/poses";

import { ITEMS, ITEM_IDS, itemOf } from "./items";

describe("시험용 보상 예시", () => {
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

    it("가중치의 합이 1000이라 확률이 소수 첫째 자리에서 딱 떨어진다", () => {
        expect(ITEMS.reduce((sum, item) => sum + item.weight, 0)).toBe(1000);
        expect(oddsOf(ITEMS).map((entry) => entry.percent)).toEqual([17.5, 17.5, 17.5, 17.5, 8, 8, 8, 6]);
    });

    it("드문 것일수록 가능성이 낮다", () => {
        const weight = (rarity: string) => ITEMS.find((item) => item.rarity === rarity)!.weight;
        expect(weight("common")).toBeGreaterThan(weight("rare"));
        expect(weight("rare")).toBeGreaterThan(weight("epic"));
    });

    it("이름으로 찾는다", () => {
        expect(itemOf("cheer")?.title).toBe("만세 네모");
        expect(itemOf("없는 것")).toBeUndefined();
    });
});
