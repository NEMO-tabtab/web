import { describe, expect, it } from "vitest";

import { productEditHref, wantsNameFill } from "./productHref";

describe("productEditHref", () => {
    it("그냥 카드를 누르면 이름 채우기 표시가 없다", () => {
        expect(productEditHref("abc")).toBe("/product/edit?id=abc");
        expect(productEditHref("abc", { fillName: false })).toBe("/product/edit?id=abc");
    });

    it("이름 채우기로 열 때만 표시를 붙인다", () => {
        expect(productEditHref("abc", { fillName: true })).toBe("/product/edit?id=abc&fill=name");
    });

    it("id 는 주소에 안전하게 넣는다", () => {
        expect(productEditHref("a b&c", { fillName: true })).toBe("/product/edit?id=a%20b%26c&fill=name");
    });
});

describe("wantsNameFill", () => {
    it("주소에서 읽은 값이 name 일 때만 이름 칸을 먼저 누른다", () => {
        const fill = new URL(`https://x${productEditHref("abc", { fillName: true })}`).searchParams.get("fill");
        expect(wantsNameFill(fill)).toBe(true);
        expect(wantsNameFill(new URL(`https://x${productEditHref("abc")}`).searchParams.get("fill"))).toBe(false);
        expect(wantsNameFill(null)).toBe(false);
        expect(wantsNameFill(undefined)).toBe(false);
        expect(wantsNameFill("memo")).toBe(false);
    });
});
