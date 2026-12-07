import { describe, expect, it } from "vitest";

import { listingCardText, wrapLines, type ListingCardInput } from "./listingCard";

const input = (overrides: Partial<ListingCardInput> = {}): ListingCardInput => ({
    name: "하치와레 마스코트",
    catalog: { seriesName: "치이카와 마스코트", variantName: "하치와레" },
    count: 1,
    listing: { kind: "sell", askingPrice: 4500, note: "미개봉" },
    ...overrides,
});

describe("판매 카드에 적을 글", () => {
    it("팔아요는 표지와 가격(원), 시리즈·종류, 메모를 적는다", () => {
        expect(listingCardText(input())).toEqual({
            badge: "팔아요",
            title: "하치와레 마스코트",
            series: "치이카와 마스코트 · 하치와레",
            quantity: null,
            price: "4,500원",
            note: "미개봉",
        });
    });

    it("가격을 적지 않은 팔아요는 '가격은 대화로'라고 적는다", () => {
        expect(listingCardText(input({ listing: { kind: "sell", askingPrice: null, note: "" } })).price).toBe(
            "가격은 대화로",
        );
    });

    it("바꿔요에는 가격 줄이 없다", () => {
        const text = listingCardText(input({ listing: { kind: "swap", askingPrice: null, note: "우사기 구해요" } }));
        expect(text.badge).toBe("바꿔요");
        expect(text.price).toBeNull();
        expect(text.note).toBe("우사기 구해요");
    });

    it("시리즈가 없으면 시리즈 줄이 없고, 종류가 없으면 시리즈만 적는다", () => {
        expect(listingCardText(input({ catalog: null })).series).toBeNull();
        expect(listingCardText(input({ catalog: { seriesName: " ", variantName: null } })).series).toBeNull();
        expect(listingCardText(input({ catalog: { seriesName: "산리오", variantName: null } })).series).toBe("산리오");
    });

    it("수량은 2개 이상일 때만 적고, 메모가 비면 null 이다", () => {
        expect(listingCardText(input({ count: 1 })).quantity).toBeNull();
        expect(listingCardText(input({ count: 3 })).quantity).toBe("3개");
        expect(listingCardText(input({ listing: { kind: "sell", askingPrice: 1000, note: "  " } })).note).toBeNull();
    });

    it("이름이 비면 '이름 없는 물건'이라고 적는다", () => {
        expect(listingCardText(input({ name: "  " })).title).toBe("이름 없는 물건");
    });

    it("카드에는 위치나 연락처로 보이는 자리가 없다 — 적은 글(메모)만 나간다", () => {
        const text = listingCardText(input());
        expect(Object.keys(text).sort()).toEqual(["badge", "note", "price", "quantity", "series", "title"]);
    });
});

/** 한 글자를 10으로 치는 자(글자 폭이 일정한 흉내) */
const measure = (text: string) => Array.from(text).length * 10;

describe("글을 줄로 나누기", () => {
    it("폭 안에 들어가면 한 줄이다", () => {
        expect(wrapLines(measure, "하치와레", 100, 2)).toEqual(["하치와레"]);
    });

    it("폭을 넘으면 다음 줄로 넘어간다", () => {
        expect(wrapLines(measure, "가나다라마바사아자차", 50, 3)).toEqual(["가나다라마", "바사아자차"]);
    });

    it("줄 수가 넘치면 마지막 줄을 …로 닫는다", () => {
        const lines = wrapLines(measure, "가나다라마바사아자차카타파하", 50, 2);
        expect(lines).toHaveLength(2);
        expect(lines[0]).toBe("가나다라마");
        expect(lines[1].endsWith("…")).toBe(true);
        expect(measure(lines[1])).toBeLessThanOrEqual(50);
    });

    it("정확히 꽉 찬 글은 …를 붙이지 않는다", () => {
        expect(wrapLines(measure, "가나다라마바사아자차", 50, 2)).toEqual(["가나다라마", "바사아자차"]);
    });

    it("빈 글이면 줄이 없다", () => {
        expect(wrapLines(measure, "   ", 100, 2)).toEqual([]);
    });

    it("한 글자가 폭보다 커도 멈추지 않는다", () => {
        expect(wrapLines(measure, "가나", 5, 3)).toEqual(["가", "나"]);
    });
});
