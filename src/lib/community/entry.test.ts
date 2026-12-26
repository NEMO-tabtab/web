import { describe, expect, it } from "vitest";

import {
    EMPTY_FIELDS,
    LINE_SEPARATOR,
    FIELD_DEFS,
    LIST_LIMIT,
    cleanFields,
    diffKeys,
    fieldText,
    findSimilar,
    listText,
    normalizeKey,
    parseList,
    sameFields,
    validateFields,
    type EntryFields,
} from "./entry";

const fields = (change: Partial<EntryFields> = {}): EntryFields =>
    cleanFields({ ...EMPTY_FIELDS, name: "스미스키", ...change });

describe("목록 글", () => {
    it("쉼표·줄바꿈·가운뎃점으로 나누고, 빈 것과 같은 것은 뺀다", () => {
        expect(parseList("Smiski, スミスキ\nsmiski , , 스미스키、Dreams")).toEqual([
            "Smiski",
            "スミスキ",
            "스미스키",
            "Dreams",
        ]);
        expect(listText(["a", "b"])).toBe("a, b");
    });

    it("줄바꿈으로만 나누면 쉼표가 들어 있는 항목도 한 항목이다", () => {
        expect(parseList("공식 페이지, 2026-12-15 확인\nhttps://example.com/a?x=1,2", 120, LINE_SEPARATOR)).toEqual([
            "공식 페이지, 2026-12-15 확인",
            "https://example.com/a?x=1,2",
        ]);
    });

    it("항목은 열두 개까지, 한 항목은 글자 수 위까지만 둔다", () => {
        const many = Array.from({ length: 30 }, (_, index) => `이름${index}`).join(",");

        expect(parseList(many)).toHaveLength(LIST_LIMIT);
        expect(parseList("가".repeat(100), 10)[0]).toHaveLength(10);
    });
});

describe("cleanFields", () => {
    it("공백을 다듬고 글자 수 위로 자른다", () => {
        const cleaned = cleanFields({ name: "  미스터   두낫띵 ", look: "가".repeat(500), note: "줄\n바꿈\t탭" });

        expect(cleaned.name).toBe("미스터 두낫띵");
        expect(cleaned.look).toHaveLength(200);
        expect(cleaned.note).toBe("줄 바꿈 탭");
    });

    it("모르는 종류·나라는 기본값과 빈 칸으로 둔다", () => {
        const cleaned = cleanFields({ name: "x", type: "아무거나" as never, origin: "화성" });

        expect(cleaned.type).toBe("시리즈");
        expect(cleaned.origin).toBe("");
        expect(cleanFields({ name: "x", type: "캐릭터", origin: "일본" })).toMatchObject({
            type: "캐릭터",
            origin: "일본",
        });
    });

    it("목록은 띄어쓰기·대소문자·문장부호만 다른 것을 하나로 본다", () => {
        expect(
            cleanFields({ name: "x", aliases: ["Mr. Donothing", "mr donothing", "MR.DONOTHING", "다른 이름"] }).aliases,
        ).toEqual(["Mr. Donothing", "다른 이름"]);
    });

    it("글자가 아닌 값이 들어 와도 깨지지 않는다", () => {
        const cleaned = cleanFields({ name: 12 as never, aliases: "x" as never, lineup: [1, null, "ok"] as never });

        expect(cleaned.name).toBe("");
        expect(cleaned.aliases).toEqual([]);
        expect(cleaned.lineup).toEqual(["ok"]);
    });

    it("칸의 차례를 정의에서 가져온다 — 정의에 있는 칸만 결과에 있다", () => {
        expect(Object.keys(cleanFields({ name: "x" })).sort()).toEqual(FIELD_DEFS.map((def) => def.key).sort());
    });
});

describe("validateFields", () => {
    it("이름이 없으면 등록할 수 없다", () => {
        expect(validateFields(cleanFields({}))).toEqual(["이름을 적어 주세요."]);
        expect(validateFields(fields())).toEqual([]);
    });
});

describe("diffKeys", () => {
    it("다른 칸의 이름을 칸 차례대로 돌려준다", () => {
        const a = fields({ look: "하얀 콩", origin: "한국" });
        const b = fields({ look: "하얗고 긴 콩", origin: "일본", note: "메모" });

        expect(diffKeys(a, b)).toEqual(["origin", "look", "note"]);
    });

    it("띄어쓰기·대소문자·문장부호·목록의 차례만 다르면 같은 것이다", () => {
        const a = fields({ name: "Mr. Donothing", aliases: ["가", "나"], look: "하얀 콩" });
        const b = fields({ name: "mr donothing", aliases: ["나", "가"], look: "하얀  콩!" });

        expect(sameFields(a, b)).toBe(true);
    });

    it("종류와 나라는 글자 그대로 견준다", () => {
        expect(diffKeys(fields({ type: "시리즈" }), fields({ type: "캐릭터" }))).toEqual(["type"]);
    });

    it("목록에 항목이 더해지거나 빠지면 다르다", () => {
        expect(diffKeys(fields({ lineup: ["a"] }), fields({ lineup: ["a", "b"] }))).toEqual(["lineup"]);
        expect(diffKeys(fields({ lineup: ["a"] }), fields({ lineup: [] }))).toEqual(["lineup"]);
    });
});

describe("fieldText", () => {
    it("목록은 가운뎃점으로 잇고 빈 칸은 빈 문자열이다", () => {
        expect(fieldText("aliases", fields({ aliases: ["a", "b"] }))).toBe("a · b");
        expect(fieldText("maker", fields())).toBe("");
        expect(fieldText("name", fields())).toBe("스미스키");
    });
});

describe("findSimilar", () => {
    const entries = [
        { id: "1", fields: fields({ name: "스미스키", aliases: ["Smiski", "スミスキ"] }) },
        { id: "2", fields: fields({ name: "스미스키 욕실" }) },
        { id: "3", fields: fields({ name: "미스터 두낫띵", aliases: ["Mr. Donothing"] }) },
        { id: "4", fields: fields({ name: "라이언" }) },
    ];

    it("이름이 같으면 가장 닮은 것으로, 다른 이름이 같아도 찾는다", () => {
        expect(findSimilar(entries, { name: "스미스키", aliases: [] }).map((each) => each.id)[0]).toBe("1");
        expect(findSimilar(entries, { name: "새 이름", aliases: ["smiski"] }).map((each) => each.id)).toEqual(["1"]);
    });

    it("세 글자 이상이 서로 들어 있으면 그다음으로 닮은 것이다", () => {
        expect(findSimilar(entries, { name: "스미스키", aliases: [] }).map((each) => each.id)).toEqual(["1", "2"]);
    });

    it("짧은 이름끼리 우연히 겹치는 것은 닮았다고 하지 않는다", () => {
        expect(findSimilar(entries, { name: "이언", aliases: [] })).toEqual([]);
    });

    it("이름이 비었거나 닮은 것이 없으면 빈 목록이고, 개수 위를 지킨다", () => {
        expect(findSimilar(entries, { name: "", aliases: [] })).toEqual([]);
        expect(findSimilar(entries, { name: "전혀 다른 것", aliases: [] })).toEqual([]);
        expect(findSimilar(entries, { name: "스미스키", aliases: [] }, 1)).toHaveLength(1);
    });
});

describe("normalizeKey", () => {
    it("전각·문장부호·대소문자·띄어쓰기를 없앤다", () => {
        expect(normalizeKey(" Mr. Donothing! ")).toBe("mrdonothing");
        expect(normalizeKey("ＡＢＣ １２３")).toBe("abc123");
    });
});
