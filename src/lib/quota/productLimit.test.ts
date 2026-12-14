import { describe, expect, it } from "vitest";

import {
    ANONYMOUS_PRODUCT_LIMIT,
    EXTENDED_PRODUCT_LIMIT,
    ProductLimitError,
    isProductLimitError,
    productLimitFor,
    productRoom,
} from "./productLimit";

describe("로그인하지 않았을 때 담을 수 있는 수", () => {
    it("로그인하지 않으면 10개, 로그인하면 끝이 없다", () => {
        expect(ANONYMOUS_PRODUCT_LIMIT).toBe(10);
        expect(productLimitFor(false)).toBe(10);
        expect(productLimitFor(true)).toBe(Infinity);
    });

    it("10개에 닿아 한 번 늘려 받았으면 30개, 로그인하면 늘려 받았는지와 상관없이 끝이 없다", () => {
        expect(EXTENDED_PRODUCT_LIMIT).toBe(30);
        expect(productLimitFor(false, true)).toBe(30);
        expect(productLimitFor(false, false)).toBe(10);
        expect(productLimitFor(true, true)).toBe(Infinity);
    });

    it("더 담을 수 있는 수는 한도에서 담은 수를 뺀 값이고, 넘었으면 0이다", () => {
        expect(productRoom(0, 10)).toBe(10);
        expect(productRoom(7, 10)).toBe(3);
        expect(productRoom(10, 10)).toBe(0);
        // 백업을 가져와 10개를 넘은 기기 — 음수가 되지 않는다
        expect(productRoom(25, 10)).toBe(0);
        expect(productRoom(25, Infinity)).toBe(Infinity);
    });

    it("한도 오류는 알아볼 수 있고, 한도를 담고 있다", () => {
        const error = new ProductLimitError(10);
        expect(isProductLimitError(error)).toBe(true);
        expect(isProductLimitError(new Error("다른 오류"))).toBe(false);
        expect(error.limit).toBe(10);
        expect(error.message).toContain("10개");
    });

    it("10개에서 막힌 오류만 늘려 줄 수 있고, 30개에서 막힌 오류는 로그인을 권한다", () => {
        expect(new ProductLimitError(10).extendable).toBe(true);
        expect(new ProductLimitError(30).extendable).toBe(false);
    });
});
