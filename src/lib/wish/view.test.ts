import { describe, expect, it } from "vitest";

import { filterWishes, memoEdit, oneLineMemo, wishBuyLine, wishTitleLine, wishToProductFields } from "./view";

const wishes = [
    { name: "아직", gotAt: null },
    { name: "얻음", gotAt: 100 },
];
const names = (list: { name: string }[]) => list.map((each) => each.name);

describe("찜 목록 (#218)", () => {
    it("아직 / 손에 넣음 / 전체로 골라 본다", () => {
        expect(names(filterWishes(wishes, "wanted"))).toEqual(["아직"]);
        expect(names(filterWishes(wishes, "got"))).toEqual(["얻음"]);
        expect(names(filterWishes(wishes, "all"))).toEqual(["아직", "얻음"]);
    });

    it("카드의 글은 적은 것만 잇는다", () => {
        const catalog = { seriesId: null, seriesName: "말랑 마스코트 3", variantId: null, variantName: "하치와레" };

        expect(wishTitleLine({ work: "치이카와", catalog })).toBe("치이카와 · 말랑 마스코트 3 · 하치와레");
        expect(wishTitleLine({ work: "", catalog: null })).toBe("");
        expect(wishBuyLine({ expectedPrice: 4000, place: "가챠오션 홍대점" })).toBe("₩4,000 · 가챠오션 홍대점");
        expect(wishBuyLine({ expectedPrice: null, place: "가챠오션 홍대점" })).toBe("가챠오션 홍대점");
        expect(wishBuyLine({ expectedPrice: null, place: "" })).toBe("");
    });

    it("손에 넣으면 적어 둔 것이 등록 칸으로 옮겨지고, 비어 있던 것은 빈 칸이다", () => {
        expect(
            wishToProductFields({
                name: "하치와레",
                catalog: { seriesId: "s1", seriesName: "말랑 마스코트 3", variantId: null, variantName: null },
                expectedPrice: 4000,
                place: "가챠오션 홍대점",
                memo: "12월 발매",
            }),
        ).toEqual({
            name: "하치와레",
            seriesName: "말랑 마스코트 3",
            variantName: "",
            price: "4000",
            purchasePlace: "가챠오션 홍대점",
            memo: "12월 발매",
        });
        expect(
            wishToProductFields({ name: "이름만", catalog: null, expectedPrice: null, place: "", memo: "" }),
        ).toMatchObject({ seriesName: "", price: "" });
    });
});

describe("목록의 한 줄 메모 (#564)", () => {
    const wish = {
        name: "하치와레",
        work: "치이카와",
        catalog: null,
        expectedPrice: 4000,
        link: "https://example.com/item",
        place: "가챠오션 홍대점",
        memo: "",
    };

    it("여러 줄로 적은 메모는 한 줄로 이어 보인다", () => {
        expect(oneLineMemo("12월 발매\n  재입고 기다림 \r\n")).toBe("12월 발매 재입고 기다림");
        expect(oneLineMemo("   ")).toBe("");
    });

    it("메모만 바꾸고 다른 칸은 그대로 넘긴다", () => {
        expect(memoEdit(wish, "  다음 주 재입고 ")).toEqual({ ...wish, memo: "다음 주 재입고" });
    });

    it("다 지우면 메모가 빈 칸이 된다", () => {
        expect(memoEdit({ ...wish, memo: "12월 발매" }, "")).toEqual({ ...wish, memo: "" });
    });

    it("바뀐 것이 없으면 저장하지 않는다 — 여러 줄 메모를 열어 보기만 해도 줄바꿈이 남는다", () => {
        expect(memoEdit({ ...wish, memo: "12월 발매" }, "12월 발매 ")).toBeNull();
        expect(memoEdit({ ...wish, memo: "12월 발매\n재입고" }, "12월 발매 재입고")).toBeNull();
        expect(memoEdit(wish, "   ")).toBeNull();
    });
});
