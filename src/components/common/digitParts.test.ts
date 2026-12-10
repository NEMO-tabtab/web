import { describe, expect, it } from "vitest";

import { splitDigits } from "./digitParts";

/*
 * 자릿수 칸(#389) — 개구체의 숫자는 폭이 제각각이라 숫자 한 자리씩 같은 폭의 칸에 넣는다.
 * 칸 모양(폭 0.52em)은 CSS 라 여기서 볼 수 없고, 어떤 글자가 칸에 들어가는지를 본다.
 */

const cells = (text: string) =>
    splitDigits(text)
        ?.filter((part) => part.cell)
        .map((part) => part.text);

describe("splitDigits", () => {
    it("숫자는 한 자리씩 칸으로 나누고, 그 사이의 쉼표는 그대로 둔다", () => {
        expect(splitDigits("1,234")).toEqual([
            { text: "1", cell: true },
            { text: ",", cell: false },
            { text: "2", cell: true },
            { text: "3", cell: true },
            { text: "4", cell: true },
        ]);
    });

    it("나눈 조각을 이으면 처음 글자와 같다", () => {
        for (const text of ["1,234,567", "3개", "+12,000원 (3.2%)", "2026-12-10", "×3", "0"]) {
            expect(
                splitDigits(text)
                    ?.map((part) => part.text)
                    .join(""),
            ).toBe(text);
        }
    });

    it("숫자 뒤의 단위와 숫자 사이의 글자는 칸에 넣지 않는다", () => {
        expect(cells("3개")).toEqual(["3"]);
        expect(cells("+12,000원 (3.2%)")).toEqual(["1", "2", "0", "0", "0", "3", "2"]);
        // 숫자가 아닌 글자는 이어진 만큼 한 덩어리다
        expect(splitDigits("1원 (")?.map((part) => part.text)).toEqual(["1", "원 ("]);
    });

    it("앞의 숫자 없는 글자도 그대로 둔다", () => {
        expect(splitDigits("약 19MB")?.map((part) => part.text)).toEqual(["약 ", "1", "9", "MB"]);
    });

    it("숫자가 없으면 나눌 것이 없다", () => {
        expect(splitDigits("바코드 없음")).toBeNull();
        expect(splitDigits("")).toBeNull();
        expect(splitDigits("-")).toBeNull();
    });

    it("한 자리 숫자와 0도 칸에 넣는다", () => {
        expect(cells("0")).toEqual(["0"]);
        expect(cells("7")).toEqual(["7"]);
    });

    it("전각 숫자나 다른 문자의 숫자는 칸에 넣지 않는다 — 개구체에 있는 0~9 만 맞춘다", () => {
        expect(splitDigits("１２")).toBeNull();
    });
});
