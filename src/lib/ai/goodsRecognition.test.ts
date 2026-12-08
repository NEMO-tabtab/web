import { describe, expect, it } from "vitest";

import {
    GACHA_CATEGORIES,
    cleanGoodsRecognition,
    goodsRegistration,
    isJpegBase64,
    seenLine,
    suggestedGoodsName,
} from "./goodsRecognition";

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

describe("가챠 카테고리 목록 (#378)", () => {
    it("겹치지 않고, 등록 화면의 기본 선택지(전자기기·가구…)와 '기타'는 들어 있지 않다", () => {
        expect(new Set(GACHA_CATEGORIES).size).toBe(GACHA_CATEGORIES.length);
        expect(GACHA_CATEGORIES).not.toContain("기타");
        // 한국에서 종류 이름으로 잘 쓰지 않는다 — 고리가 달린 작은 인형은 키링이다
        expect(GACHA_CATEGORIES).not.toContain("마스코트");
        // 키링은 소재로 나누지 않는다 — 아크릴만 특이해서 따로 부른다
        expect(GACHA_CATEGORIES).toEqual(expect.arrayContaining(["피규어", "인형", "키링", "아크릴 키링", "키캡"]));
        for (const name of ["인형 키링", "러버 키링", "피규어 키링", "메탈 키링"]) {
            expect(GACHA_CATEGORIES).not.toContain(name);
        }
    });
});

describe("양식의 나머지 칸 거르기 (#378)", () => {
    const KNOWN = { title: "치이카와", character: "하치와레" };

    it("모델명은 영문·숫자·기호 몇 개로 된 코드만 받는다. 숫자가 없거나 한글·일본어가 섞이면 버린다", () => {
        const model = (modelName: string) => cleanGoodsRecognition({ ...KNOWN, modelName })?.modelName;

        expect(model(" NM-001 ")).toBe("NM-001");
        expect(model("BC-2024/05")).toBe("BC-2024/05");
        expect(model("반다이")).toBeUndefined();
        expect(model("ちいかわ 01")).toBeUndefined();
        expect(model("MODEL")).toBeUndefined(); // 숫자가 없다 — 이름이나 설명이 들어온 것
        expect(model("A".repeat(40) + "1")).toBeUndefined();
        expect(model("")).toBeUndefined();
    });

    it("바코드는 길이와 검증 숫자가 맞을 때만 받는다. 한 자리를 잘못 읽은 값은 버린다", () => {
        const barcode = (value: string) => cleanGoodsRecognition({ ...KNOWN, barcode: value })?.barcode;

        expect(barcode("4901234567894")).toBe("4901234567894");
        expect(barcode("4901 2345 67894")).toBe("4901234567894"); // 공백·하이픈은 걷어 낸다
        expect(barcode("4901-2345-67894")).toBe("4901234567894");
        expect(barcode("4901234567895")).toBeUndefined(); // 검증 숫자가 틀리다
        expect(barcode("490123456789")).toBeUndefined(); // 12자리인데 검증 숫자가 틀리다
        expect(barcode("12345")).toBeUndefined();
        expect(barcode("49012345678AB")).toBeUndefined();
    });

    it("상태는 미개봉 하나만 받는다", () => {
        const status = (value: string) => cleanGoodsRecognition({ ...KNOWN, status: value })?.status;

        expect(status("NEW")).toBe("NEW");
        expect(status(" new ")).toBe("NEW");
        expect(status("GOOD")).toBeUndefined();
        expect(status("미개봉")).toBeUndefined();
        expect(status("")).toBeUndefined();
    });

    it("이름을 몰라도 검증 숫자가 맞는 바코드는 쓸모가 있다. 틀린 바코드만 있으면 모르는 것이다", () => {
        expect(cleanGoodsRecognition({ barcode: "4901234567894", kind: "피규어" })).toEqual({
            kind: "피규어",
            barcode: "4901234567894",
        });
        expect(cleanGoodsRecognition({ barcode: "4901234567895", kind: "피규어" })).toBeNull();
        expect(cleanGoodsRecognition({ modelName: "NM-001", status: "NEW" })).toBeNull();
    });

    it("등록 칸에 맞춘다 — 모델명·바코드·상태가 들어가고, 바코드만 있으면 이름은 비어 있다", () => {
        expect(
            goodsRegistration({ ...KNOWN, kind: "인형", modelName: "NM-001", barcode: "4901234567894", status: "NEW" }),
        ).toEqual({
            name: "치이카와 하치와레 인형",
            category: "인형",
            modelName: "NM-001",
            barcode: "4901234567894",
            status: "NEW",
            memoLine: "작품: 치이카와 / 캐릭터: 하치와레",
        });
        expect(goodsRegistration({ barcode: "4901234567894" })).toEqual({ name: "", barcode: "4901234567894" });
    });

    it("AI 가 본 것을 한 줄에 적는다", () => {
        expect(
            seenLine({ title: "치이카와", kind: "인형", modelName: "NM-001", barcode: "4901234567894", status: "NEW" }),
        ).toBe("치이카와 · 인형 · NM-001 · 바코드 4901234567894 · 미개봉");
        expect(seenLine({ barcode: "4901234567894" })).toBe("바코드 4901234567894");
    });
});
