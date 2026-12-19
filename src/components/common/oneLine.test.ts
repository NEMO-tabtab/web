import React from "react";
import { describe, expect, it } from "vitest";

import { isPlainText, oneLine } from "./oneLine";

describe("글자만 있는 내용을 알아본다 (#532)", () => {
    it("글자와 숫자, 그 둘이 섞인 것", () => {
        expect(isPlainText("키링")).toBe(true);
        expect(isPlainText(3)).toBe(true);
        expect(isPlainText(["키링 ", 3, "개"])).toBe(true);
    });

    it("부품이 섞이면 아니다", () => {
        expect(isPlainText(React.createElement("svg"))).toBe(false);
        expect(isPlainText([React.createElement("svg", { key: "icon" }), "키링"])).toBe(false);
    });

    it("빈 내용은 아니다", () => {
        expect(isPlainText(null)).toBe(false);
        expect(isPlainText(undefined)).toBe(false);
        expect(isPlainText(false)).toBe(false);
        expect(isPlainText([])).toBe(false);
    });

    it("글자만 있으면 말줄임표로 줄이는 칸에 담고, 부품이 섞이면 그대로 둔다", () => {
        const wrapped = oneLine("초특급울트라슈퍼롱네임시리즈") as React.ReactElement<{ className: string }>;
        expect(wrapped.type).toBe("span");
        expect(wrapped.props.className).toContain("truncate");

        const icon = React.createElement("svg");
        expect(oneLine(icon)).toBe(icon);
    });
});
