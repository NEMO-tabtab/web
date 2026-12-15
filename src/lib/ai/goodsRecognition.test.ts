import { describe, expect, it } from "vitest";

import {
    EXTRA_CATEGORIES,
    GACHA_CATEGORIES,
    GOODS_CATEGORIES,
    MAX_ALTERNATIVES,
    MAX_OTHER_KINDS,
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

    it("일본어·한자가 든 이름은 버리지 않고 원문 칸으로 옮긴다 (#501)", () => {
        expect(cleanGoodsRecognition({ title: "ちいかわ", character: "하치와레" })).toEqual({
            titleOriginal: "ちいかわ",
            character: "하치와레",
        });
    });

    it("만든 곳은 한국어·영어만 받는다. 작품·캐릭터를 몰라도 종류와 만든 곳은 받는다 (#501)", () => {
        expect(cleanGoodsRecognition({ character: "하치와레", brand: " 반다이 " })).toEqual({
            character: "하치와레",
            brand: "반다이",
        });
        expect(cleanGoodsRecognition({ character: "하치와레", brand: "バンダイ" })).toEqual({ character: "하치와레" });
        expect(cleanGoodsRecognition({ kind: "피규어", brand: "반다이" })).toEqual({ kind: "피규어", brand: "반다이" });
    });

    it("알아본 것이 하나도 없을 때만 모르는 것이다 — 종류만 알아도 받되 이름은 만들지 않는다 (#501)", () => {
        expect(cleanGoodsRecognition({ kind: "피규어" })).toEqual({ kind: "피규어" });
        expect(cleanGoodsRecognition({})).toBeNull();
        // 한국어가 아닌 종류와 상태만으로는 쓸 것이 없다
        expect(cleanGoodsRecognition({ kind: "ぬいぐるみ", status: "NEW" })).toBeNull();
        expect(cleanGoodsRecognition({ title: "鬼滅の刃", character: "竈門炭治郎", kind: "피규어" })).toEqual({
            titleOriginal: "鬼滅の刃",
            characterOriginal: "竈門炭治郎",
            kind: "피규어",
        });
    });

    it("너무 긴 답은 50자에서 자른다 (이름 칸의 길이)", () => {
        expect(cleanGoodsRecognition({ title: "가".repeat(80) })?.title).toHaveLength(50);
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

    it("작품도 캐릭터도 모르면 종류만으로는 이름이 되지 않는다 (#501)", () => {
        expect(suggestedGoodsName({ kind: "피규어" })).toBe("");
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
    it("겹치지 않고, '기타'는 들어 있지 않다", () => {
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

describe("카테고리의 다른 후보 (#493)", () => {
    const KNOWN = { title: "치이카와", character: "하치와레" };

    it("가챠 목록 안의 말만 받고, 가장 알맞은 것과 같거나 겹치는 것은 빼고, 둘까지 남긴다", () => {
        const cleaned = cleanGoodsRecognition({
            ...KNOWN,
            kind: "키링",
            otherKinds: ["인형", "키링", "인형", "자석", "기타", "피규어", "스티커"],
        });

        expect(cleaned?.otherKinds).toEqual(["인형", "피규어"]);
        expect(MAX_OTHER_KINDS).toBe(2);
    });

    it("가장 알맞은 것이 목록 밖의 말이어도 후보는 목록에서만 받는다", () => {
        expect(cleanGoodsRecognition({ ...KNOWN, kind: "프라모델", otherKinds: ["피규어"] })).toEqual({
            ...KNOWN,
            kind: "프라모델",
            otherKinds: ["피규어"],
        });
    });

    it("쓸 수 있는 후보가 하나도 없으면 칸이 아예 없다", () => {
        const none = [undefined, [], ["", "  "], ["ぬいぐるみ", "기타", "굿즈"], ["키링"]];

        for (const otherKinds of none) {
            expect(cleanGoodsRecognition({ ...KNOWN, kind: "키링", otherKinds })).toEqual({ ...KNOWN, kind: "키링" });
        }
    });

    it("등록 칸에 맞춘다 — 카테고리와 그 다른 후보. 후보가 없으면 칸이 없다", () => {
        expect(goodsRegistration({ ...KNOWN, kind: "키링", otherKinds: ["인형", "피규어"] })).toEqual({
            name: "치이카와 하치와레 키링",
            category: "키링",
            otherCategories: ["인형", "피규어"],
            memoLine: "작품: 치이카와 / 캐릭터: 하치와레",
        });
        expect(goodsRegistration({ ...KNOWN, kind: "키링", otherKinds: [] })).not.toHaveProperty("otherCategories");
    });

    it("AI 가 본 것을 한 줄에 적을 때 후보는 넣지 않는다 — 후보는 카테고리 칸에서 고른다", () => {
        expect(seenLine({ ...KNOWN, kind: "키링", otherKinds: ["인형"] })).toBe("치이카와 · 하치와레 · 키링");
    });
});

describe("양식의 나머지 칸 거르기 (#378)", () => {
    const KNOWN = { title: "치이카와", character: "하치와레" };

    it("모델명은 화면에서 숨겨서 받지 않는다. AI 가 답해도 버린다 (#398)", () => {
        // 타입에는 없는 칸이라 일부러 넓혀서 넘긴다 — 서버가 바뀌어도 앱이 받은 값을 그대로 믿지 않는다
        const withModel = { ...KNOWN, modelName: "NM-001" } as Parameters<typeof cleanGoodsRecognition>[0];

        expect(cleanGoodsRecognition(withModel)).toEqual(KNOWN);
        expect(goodsRegistration(withModel)).not.toHaveProperty("modelName");
        expect(seenLine(withModel)).toBe("치이카와 · 하치와레");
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
        // 틀린 바코드는 버리지만 종류는 받는다. 바코드도 종류도 없으면 모르는 것이다
        expect(cleanGoodsRecognition({ barcode: "4901234567895", kind: "피규어" })).toEqual({ kind: "피규어" });
        expect(cleanGoodsRecognition({ barcode: "4901234567895" })).toBeNull();
        expect(cleanGoodsRecognition({ status: "NEW" })).toBeNull();
    });

    it("등록 칸에 맞춘다 — 바코드·상태가 들어가고, 바코드만 있으면 이름은 비어 있다", () => {
        expect(goodsRegistration({ ...KNOWN, kind: "인형", barcode: "4901234567894", status: "NEW" })).toEqual({
            name: "치이카와 하치와레 인형",
            category: "인형",
            barcode: "4901234567894",
            status: "NEW",
            memoLine: "작품: 치이카와 / 캐릭터: 하치와레",
        });
        expect(goodsRegistration({ barcode: "4901234567894" })).toEqual({ name: "", barcode: "4901234567894" });
    });

    it("AI 가 본 것을 한 줄에 적는다", () => {
        expect(seenLine({ title: "치이카와", kind: "인형", barcode: "4901234567894", status: "NEW" })).toBe(
            "치이카와 · 인형 · 바코드 4901234567894 · 미개봉",
        );
        expect(seenLine({ barcode: "4901234567894" })).toBe("바코드 4901234567894");
    });
});

describe("한국어로 옮기고 원문은 따로 (#501)", () => {
    it("한국어 이름과 원문을 함께 받는다. 원문이 이름과 같으면 따로 두지 않는다", () => {
        expect(
            cleanGoodsRecognition({
                title: "치이카와",
                titleOriginal: "ちいかわ",
                character: "하치와레",
                characterOriginal: "ハチワレ",
            }),
        ).toEqual({
            title: "치이카와",
            titleOriginal: "ちいかわ",
            character: "하치와레",
            characterOriginal: "ハチワレ",
        });
        expect(cleanGoodsRecognition({ title: "Smiski", titleOriginal: "Smiski" })).toEqual({ title: "Smiski" });
    });

    it("한국어 칸에 일본어가 들어 왔고 원문 칸도 있으면 원문 칸의 것을 쓴다", () => {
        expect(
            cleanGoodsRecognition({ title: "ちいかわ", titleOriginal: "ちいかわ®", character: "하치와레" }),
        ).toEqual({
            titleOriginal: "ちいかわ®",
            character: "하치와레",
        });
    });

    it("영어 이름은 한국어 이름 칸에 받는다 — 한국어를 지어내지 않고 공식 영어 표기를 쓰게 한 안내와 같다", () => {
        expect(cleanGoodsRecognition({ title: "Houshou Marine", titleOriginal: "宝鐘マリン" })).toEqual({
            title: "Houshou Marine",
            titleOriginal: "宝鐘マリン",
        });
    });

    it("원문은 어느 나라 글자든 받고 50자에서 자른다", () => {
        expect(cleanGoodsRecognition({ title: "라부부", titleOriginal: "拉布布" })?.titleOriginal).toBe("拉布布");
        expect(cleanGoodsRecognition({ titleOriginal: "あ".repeat(80) })?.titleOriginal).toHaveLength(50);
    });

    it("메모에는 한국어 이름 줄과 원문 줄을 줄을 바꿔 적는다", () => {
        const fill = goodsRegistration({
            title: "치이카와",
            titleOriginal: "ちいかわ",
            character: "하치와레",
            characterOriginal: "ハチワレ",
            kind: "인형",
        });

        expect(fill.name).toBe("치이카와 하치와레 인형");
        expect(fill.memoLine).toBe("작품: 치이카와 / 캐릭터: 하치와레\n원문: ちいかわ / ハチワレ");
    });

    it("한국어로 옮기지 못하고 원문만 읽었으면 이름은 비워 두고 원문을 메모에 적는다", () => {
        const found = cleanGoodsRecognition({ titleOriginal: "ぼっち・ざ・ろっく！", kind: "아크릴 스탠드" });

        expect(found).toEqual({ titleOriginal: "ぼっち・ざ・ろっく！", kind: "아크릴 스탠드" });
        expect(goodsRegistration(found!)).toEqual({
            name: "",
            category: "아크릴 스탠드",
            memoLine: "원문: ぼっち・ざ・ろっく！",
        });
        expect(seenLine(found!)).toBe("ぼっち・ざ・ろっく！ · 아크릴 스탠드");
    });
});

describe("닮은 후보 (#501)", () => {
    const SMISKI = { title: "스미스키", character: "요가" };

    it("가장 알맞은 것과 같거나 서로 겹치는 후보, 이름으로 쓸 수 없는 후보는 빼고 둘까지 남긴다", () => {
        const cleaned = cleanGoodsRecognition({
            ...SMISKI,
            alternatives: [
                { title: "스미스키", character: "요가" },
                { title: "미스터 두낫띵" },
                { title: "미스터 두낫띵" },
                { title: "ミスター" },
                { brand: "드림즈" },
                { title: "소니엔젤", brand: "드림즈" },
                { title: "라부부" },
            ],
        });

        expect(cleaned?.alternatives).toEqual([{ title: "미스터 두낫띵" }, { title: "소니엔젤", brand: "드림즈" }]);
        expect(MAX_ALTERNATIVES).toBe(2);
    });

    it("후보가 쓸 만하지 않거나 모양이 틀려도 알아본 나머지는 잃지 않는다", () => {
        expect(cleanGoodsRecognition({ ...SMISKI, alternatives: [] })).toEqual(SMISKI);
        expect(cleanGoodsRecognition({ ...SMISKI, alternatives: [{ title: "" }, { character: "ぬ" }] })).toEqual(
            SMISKI,
        );
    });

    it("등록 칸에 맞춘다 — 가장 알맞은 것이 후보 맨 앞이고, 눌러 바꿀 이름·메모·브랜드가 들어 있다", () => {
        const fill = goodsRegistration({
            ...SMISKI,
            kind: "피규어",
            brand: "드림즈",
            alternatives: [{ title: "미스터 두낫띵", brand: "두낫띵" }],
        });

        expect(fill.name).toBe("스미스키 요가 피규어");
        expect(fill.candidates).toEqual([
            {
                label: "스미스키 · 요가",
                name: "스미스키 요가 피규어",
                memoLine: "작품: 스미스키 / 캐릭터: 요가",
                brandName: "드림즈",
            },
            {
                label: "미스터 두낫띵",
                name: "미스터 두낫띵 피규어",
                memoLine: "작품: 미스터 두낫띵",
                brandName: "두낫띵",
            },
        ]);
    });

    it("캐릭터만 다른 후보는 같은 작품으로 본다", () => {
        const fill = goodsRegistration({
            title: "치이카와",
            character: "하치와레",
            kind: "인형",
            alternatives: [{ character: "우사기" }],
        });

        expect(fill.candidates?.[1]).toEqual({
            label: "치이카와 · 우사기",
            name: "치이카와 우사기 인형",
            memoLine: "작품: 치이카와 / 캐릭터: 우사기",
        });
    });

    it("가장 알맞은 이름을 만들지 못했어도 후보는 그대로 보인다. 후보가 없으면 칸이 없다", () => {
        const none = goodsRegistration({ title: "치이카와", character: "하치와레" });
        const onlyAlternatives = goodsRegistration({ kind: "피규어", alternatives: [{ title: "스미스키" }] });

        expect(none).not.toHaveProperty("candidates");
        expect(onlyAlternatives.name).toBe("");
        expect(onlyAlternatives.candidates).toEqual([
            { label: "스미스키", name: "스미스키 피규어", memoLine: "작품: 스미스키" },
        ]);
    });

    it("이름이 같은 후보는 한 번만 나온다", () => {
        const fill = goodsRegistration({
            title: "스미스키",
            kind: "피규어",
            alternatives: [{ title: "스미스키" }, { title: "미스터 두낫띵" }],
        });

        expect(fill.candidates?.map((each) => each.label)).toEqual(["스미스키", "미스터 두낫띵"]);
    });
});

describe("확신 정도 (#501)", () => {
    it("high·medium·low 만 받고, 대소문자와 공백은 다듬는다", () => {
        const level = (value: string) => cleanGoodsRecognition({ title: "치이카와", confidence: value })?.confidence;

        expect(level("high")).toBe("high");
        expect(level(" MEDIUM ")).toBe("medium");
        expect(level("low")).toBe("low");
        expect(level("확실")).toBeUndefined();
        expect(level("")).toBeUndefined();
    });

    it("이름을 알아보지 못했으면 확신 정도도 받지 않는다", () => {
        expect(cleanGoodsRecognition({ kind: "피규어", confidence: "high" })).toEqual({ kind: "피규어" });
    });

    it("등록 칸에 맞출 때 그대로 싣는다", () => {
        expect(goodsRegistration({ title: "치이카와", confidence: "low" }).confidence).toBe("low");
        expect(goodsRegistration({ title: "치이카와", confidence: "아마도" }).confidence).toBeUndefined();
    });
});

describe("굿즈 종류 목록 (#501)", () => {
    it("가챠 종류 뒤에 아이돌·영상·생활 굿즈를 더했고, 겹치지 않고 '기타'는 없다", () => {
        expect(GOODS_CATEGORIES.slice(0, GACHA_CATEGORIES.length)).toEqual([...GACHA_CATEGORIES]);
        expect(GOODS_CATEGORIES.slice(GACHA_CATEGORIES.length)).toEqual([...EXTRA_CATEGORIES]);
        expect(new Set(GOODS_CATEGORIES).size).toBe(GOODS_CATEGORIES.length);
        expect(GOODS_CATEGORIES).not.toContain("기타");
        expect(EXTRA_CATEGORIES).toEqual(
            expect.arrayContaining(["포토카드", "앨범", "응원봉", "슬로건", "포스터", "책", "쿠션", "의류", "컵"]),
        );
    });

    it("다른 후보는 더한 종류도 받는다", () => {
        const cleaned = cleanGoodsRecognition({ title: "뉴진스", kind: "앨범", otherKinds: ["포토카드", "프라모델"] });

        expect(cleaned?.otherKinds).toEqual(["포토카드"]);
    });
});
