import { describe, expect, it } from "vitest";

import { cleanGoodsRecognition, goodsRegistration, isJpegBase64, suggestedGoodsName } from "./goodsRecognition";

describe("isJpegBase64", () => {
    it("JPEG 의 첫 바이트로 시작하는 base64 만 받는다", () => {
        expect(isJpegBase64("/9j/4AAQSkZJRg==")).toBe(true);
        expect(isJpegBase64("iVBORw0KGgo=")).toBe(false); // PNG
        expect(isJpegBase64("data:image/jpeg;base64,/9j/4AAQ")).toBe(false);
        expect(isJpegBase64("/9j/4AAQ\n<svg>")).toBe(false);
        expect(isJpegBase64("")).toBe(false);
    });
});

describe("cleanGoodsRecognition", () => {
    it("공백을 다듬고 빈 칸은 뺀다", () => {
        expect(cleanGoodsRecognition({ title: "  치이카와 ", character: "", kind: "인형" })).toEqual({
            title: "치이카와",
            kind: "인형",
        });
    });

    it("일본어·한자가 섞인 칸은 버린다", () => {
        expect(cleanGoodsRecognition({ title: "ちいかわ", character: "하치와레" })).toEqual({ character: "하치와레" });
    });

    it("만든 곳도 같은 규칙으로 거른다 — 한국어·영어만, 작품·캐릭터를 모르면 버린다", () => {
        expect(cleanGoodsRecognition({ character: "하치와레", brand: " 반다이 " })).toEqual({
            character: "하치와레",
            brand: "반다이",
        });
        expect(cleanGoodsRecognition({ character: "하치와레", brand: "バンダイ" })).toEqual({ character: "하치와레" });
        expect(cleanGoodsRecognition({ kind: "피규어", brand: "반다이" })).toBeNull();
    });

    it("작품도 캐릭터도 모르면 모르는 것이다 — 종류만으로는 이름이 되지 않는다", () => {
        expect(cleanGoodsRecognition({ kind: "피규어" })).toBeNull();
        expect(cleanGoodsRecognition({})).toBeNull();
        expect(cleanGoodsRecognition({ title: "鬼滅の刃", character: "竈門炭治郎", kind: "피규어" })).toBeNull();
    });

    it("너무 긴 답은 30자에서 자른다", () => {
        expect(cleanGoodsRecognition({ title: "가".repeat(80) })?.title).toHaveLength(30);
    });
});

describe("suggestedGoodsName", () => {
    it("작품 · 캐릭터 · 종류를 한 줄로", () => {
        expect(suggestedGoodsName({ title: "치이카와", character: "하치와레", kind: "인형" })).toBe(
            "치이카와 하치와레 인형",
        );
        expect(suggestedGoodsName({ character: "하치와레", kind: "키링" })).toBe("하치와레 키링");
        expect(suggestedGoodsName({ title: "산리오" })).toBe("산리오");
    });

    it("앞에 이미 들어 있는 말은 다시 붙이지 않는다", () => {
        expect(suggestedGoodsName({ title: "별의 커비", character: "커비", kind: "피규어" })).toBe("별의 커비 피규어");
        expect(suggestedGoodsName({ title: "헬로키티", character: "헬로키티", kind: "인형" })).toBe("헬로키티 인형");
    });

    it("물건 이름 칸의 길이(50자)를 넘지 않는다", () => {
        const name = suggestedGoodsName({ title: "가".repeat(30), character: "나".repeat(30), kind: "피규어" });
        expect(name.length).toBeLessThanOrEqual(50);
    });
});

describe("goodsRegistration", () => {
    it("등록 칸에 맞춘다 — 이름, 카테고리(종류), 메모 한 줄(작품·캐릭터)", () => {
        expect(goodsRegistration({ title: "치이카와", character: "하치와레", kind: "인형" })).toEqual({
            name: "치이카와 하치와레 인형",
            category: "인형",
            memoLine: "작품: 치이카와 / 캐릭터: 하치와레",
        });
    });

    it("만든 곳을 알면 브랜드 칸에 맞춘다", () => {
        expect(goodsRegistration({ character: "라부부", kind: "피규어", brand: "팝마트" })).toEqual({
            name: "라부부 피규어",
            category: "피규어",
            brandName: "팝마트",
            memoLine: "캐릭터: 라부부",
        });
    });

    it("모르는 것은 채우지 않는다", () => {
        expect(goodsRegistration({ character: "하치와레" })).toEqual({
            name: "하치와레",
            memoLine: "캐릭터: 하치와레",
        });
        expect(goodsRegistration({ title: "산리오", kind: "키링" })).toEqual({
            name: "산리오 키링",
            category: "키링",
            memoLine: "작품: 산리오",
        });
    });
});
