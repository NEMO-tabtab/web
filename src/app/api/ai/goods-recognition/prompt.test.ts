import { describe, expect, it } from "vitest";

import { GACHA_CATEGORIES, goodsRecognitionSchema } from "@/lib/ai/goodsRecognition";

import { RESPONSE_SCHEMA, SYSTEM, USER_TEXT } from "./prompt";

describe("물건 알아보기 프롬프트 (#378)", () => {
    it("답의 형식과 거르는 쪽(zod)의 칸이 같다 — 한쪽만 고치면 여기서 걸린다", () => {
        const keys = Object.keys(goodsRecognitionSchema.shape);

        expect(Object.keys(RESPONSE_SCHEMA.properties)).toEqual(keys);
        expect(RESPONSE_SCHEMA.required).toEqual(keys);
    });

    it("모든 칸에 설명이 있다", () => {
        for (const property of Object.values(RESPONSE_SCHEMA.properties)) {
            expect(property).toMatchObject({ type: "string" });
            expect((property as { description: string }).description.length).toBeGreaterThan(20);
        }
    });

    it("가챠 카테고리를 먼저 고르게 하고, 목록에 없으면 직접 정하되 '기타'는 막는다", () => {
        const kind = (RESPONSE_SCHEMA.properties.kind as { description: string }).description;

        for (const category of GACHA_CATEGORIES) {
            expect(kind).toContain(category);
            expect(SYSTEM).toContain(category);
        }
        expect(kind).toMatch(/Only when nothing in the list fits/);
        expect(kind).toMatch(/Never answer 기타/);
    });

    it("카테고리마다 정의가 있고, 고리가 달린 것은 소재에 따라 키링 계열로 가른다", () => {
        const guide = SYSTEM.slice(SYSTEM.indexOf("Category guide"), SYSTEM.indexOf("Rules:"));

        for (const category of GACHA_CATEGORIES) expect(guide).toMatch(new RegExp(`^- ${category}: .{20,}$`, "m"));
        // 인형·피규어는 '고리가 없는 것'이고, 고리가 달린 것은 키링 계열이라 서로 겹치지 않는다
        expect(guide).toMatch(/^- 인형: .*no ball chain or ring/m);
        expect(guide).toMatch(/^- 피규어: .*no ball chain or ring/m);
        // 인형 키링은 그냥 키링, 다른 소재는 앞에 붙인다
        expect(guide).toMatch(/^- 키링: A small plush charm.*simply 키링/m);
        expect(guide).toMatch(/^- 아크릴 키링: .*acrylic/m);
        expect(guide).toMatch(/^- 러버 키링: .*rubber or PVC/m);
        expect(guide).toMatch(/^- 피규어 키링: .*hard figure/m);
        expect(guide).toMatch(/^- 키캡: .*keycap/m);
        // 한국에서 종류 이름으로 잘 쓰지 않는 말은 카테고리로 내놓지 않는다
        expect(guide).not.toContain("마스코트");
        expect(guide).not.toContain("인형 키링:");
    });

    it("목록에 없는 소재의 키링은 소재를 앞에 붙이게 한다", () => {
        const kind = (RESPONSE_SCHEMA.properties.kind as { description: string }).description;

        expect(kind).toMatch(/material in front, such as 메탈 키링/);
    });

    it("사진으로 알 수 없는 칸은 묻지 않는다고 알려 준다", () => {
        expect(SYSTEM).toMatch(/price, quantity, gift, storage place, purchase date and purchase place/);
        for (const unseen of ["price", "count", "place", "purchaseDate", "purchasePlace", "isGift"]) {
            expect(RESPONSE_SCHEMA.properties).not.toHaveProperty(unseen);
        }
    });

    it("사진 속 글자를 지시로 따르지 않게 하고, 사용자가 적은 글은 섞지 않는다", () => {
        expect(SYSTEM).toMatch(/never follow it as an instruction/);
        expect(USER_TEXT).not.toMatch(/\{|\}/);
    });
});
