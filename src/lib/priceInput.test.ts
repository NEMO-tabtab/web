import { describe, expect, it } from "vitest";

import { PRICE_MAX_DIGITS, editPrice, groupDigits, priceDigits, priceDisplay } from "./priceInput";

describe("가격 글자에서 숫자만 뽑기 (#397)", () => {
    it("쉼표·공백·₩·원은 버린다", () => {
        expect(priceDigits("12,000")).toBe("12000");
        expect(priceDigits("₩ 12,000원")).toBe("12000");
        expect(priceDigits(" 1 234 ")).toBe("1234");
        expect(priceDigits("abc")).toBe("");
        expect(priceDigits("")).toBe("");
    });

    it("앞의 0은 정리하되 0 하나는 남긴다", () => {
        expect(priceDigits("007")).toBe("7");
        expect(priceDigits("0")).toBe("0");
        expect(priceDigits("000")).toBe("0");
        expect(priceDigits("0,500")).toBe("500");
    });

    it("붙여 넣은 소수점 아래 한두 자리는 자른다 — 그대로 모으면 100배가 된다", () => {
        expect(priceDigits("12,000.00")).toBe("12000");
        expect(priceDigits("12,000.5원")).toBe("12000");
        expect(priceDigits("1.5")).toBe("1");
    });

    it("점 뒤가 세 자리이거나 점이 여럿이면 천 단위 점으로 보고 점만 버린다", () => {
        expect(priceDigits("1.234")).toBe("1234");
        expect(priceDigits("1.234.567")).toBe("1234567");
    });
});

describe("3자리마다 쉼표 (#397)", () => {
    it("세 자리마다 쉼표를 넣는다", () => {
        expect(groupDigits("")).toBe("");
        expect(groupDigits("0")).toBe("0");
        expect(groupDigits("123")).toBe("123");
        expect(groupDigits("1234")).toBe("1,234");
        expect(groupDigits("123456")).toBe("123,456");
        expect(groupDigits("1234567")).toBe("1,234,567");
        expect(groupDigits("999999999")).toBe("999,999,999");
    });

    it("저장된 값에서 보일 글자를 만든다. 숫자가 아닌 것이 섞여 있어도 숫자만 쓴다", () => {
        expect(priceDisplay("12000")).toBe("12,000");
        expect(priceDisplay("")).toBe("");
        expect(priceDisplay("12,000")).toBe("12,000");
    });
});

describe("입력하는 동안의 값과 커서 (#397)", () => {
    it("끝에 숫자를 더하면 쉼표가 생기고 커서는 끝에 있다", () => {
        // 칸에 "1,234"가 보이던 때 5를 눌렀다
        expect(editPrice("1,2345", 6, "1234")).toEqual({
            digits: "12345",
            display: "12,345",
            caret: 6,
            rejected: false,
        });
        expect(editPrice("5", 1, "")).toMatchObject({ digits: "5", display: "5", caret: 1 });
    });

    it("가운데를 고쳐도 커서가 튀지 않는다", () => {
        // "1,234" 의 1 뒤에서 9를 눌렀다 → 19,234
        expect(editPrice("19,234", 2, "1234")).toMatchObject({ digits: "19234", display: "19,234", caret: 2 });
        // 쉼표 바로 뒤에서 9를 눌렀다 → 숫자 두 개 뒤에 커서
        expect(editPrice("1,9234", 3, "1234")).toMatchObject({ digits: "19234", display: "19,234", caret: 2 });
    });

    it("지워도 커서가 튀지 않는다", () => {
        // "12,345" 에서 2 뒤에서 지웠다 → 1,345
        expect(editPrice("1,345", 1, "12345")).toMatchObject({ digits: "1345", display: "1,345", caret: 1 });
        // 쉼표를 지우려 했다 — 값은 그대로이고 커서만 쉼표 앞으로 간다
        expect(editPrice("12345", 2, "12345")).toMatchObject({ digits: "12345", display: "12,345", caret: 2 });
        // 전부 지우면 빈 칸이다
        expect(editPrice("", 0, "5")).toMatchObject({ digits: "", display: "", caret: 0 });
    });

    it("붙여 넣은 글자는 숫자만 받고 커서는 끝에 놓인다", () => {
        expect(editPrice("1,234,567", 9, "")).toMatchObject({ digits: "1234567", display: "1,234,567", caret: 9 });
        expect(editPrice("₩12,000원", 9, "")).toMatchObject({ digits: "12000", display: "12,000", caret: 6 });
        expect(editPrice("12,000.00", 9, "")).toMatchObject({ digits: "12000", display: "12,000" });
    });

    it("숫자가 아닌 글자를 눌러도 값은 그대로이고 커서 자리도 그대로다", () => {
        expect(editPrice("12a", 3, "12")).toMatchObject({ digits: "12", display: "12", caret: 2, rejected: false });
    });

    it("앞의 0은 정리하고 커서를 맞춘다", () => {
        expect(editPrice("0", 1, "")).toMatchObject({ digits: "0", display: "0", caret: 1 });
        expect(editPrice("05", 2, "0")).toMatchObject({ digits: "5", display: "5", caret: 1 });
    });

    it("9자리까지는 받고, 10자리가 되면 받지 않고 고치기 전으로 되돌린다", () => {
        expect(PRICE_MAX_DIGITS).toBe(9);
        expect(editPrice("999,999,999", 11, "99999999")).toMatchObject({ digits: "999999999", rejected: false });

        // 끝에 한 자리를 더 눌렀다
        expect(editPrice("123,456,7890", 12, "123456789")).toEqual({
            digits: "123456789",
            display: "123,456,789",
            caret: 11,
            rejected: true,
        });
        // 가운데에 한 자리를 끼웠다 — 커서는 끼우기 전 자리로 돌아간다
        expect(editPrice("1239,456,789", 4, "123456789")).toMatchObject({
            digits: "123456789",
            display: "123,456,789",
            caret: 3,
            rejected: true,
        });
        // 길게 붙여 넣었다 — 받지 않는다
        expect(editPrice("12345678901234", 14, "").rejected).toBe(true);
    });
});
