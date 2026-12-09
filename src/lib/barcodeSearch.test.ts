import { describe, expect, it } from "vitest";

import type { Product } from "@/lib/db";

import { barcodeForEmptyResult, barcodeFromQuery, registerWithBarcodeHref, scannedQuery } from "./barcodeSearch";
import { EMPTY_QUERY, queryProducts, type ProductQuery } from "./productSearch";

let seq = 0;
const product = (overrides: Partial<Product> = {}): Product => {
    seq += 1;
    return {
        id: `p${seq}`,
        name: "물건",
        price: 0,
        count: 1,
        isGift: false,
        category: "기타",
        status: "GOOD",
        place: "",
        modelName: "",
        brandName: "",
        barcode: "",
        purchaseDate: "",
        purchasePlace: "",
        memo: "",
        createdAt: seq,
        updatedAt: seq,
        deletedAt: null,
        serverId: null,
        ownerId: null,
        ...overrides,
    };
};

describe("검색칸의 바코드 알아보기 (#442)", () => {
    it("숫자 8~14자리면 바코드로 본다. 앞뒤 공백은 무시한다", () => {
        expect(barcodeFromQuery("4549660123456")).toBe("4549660123456");
        expect(barcodeFromQuery("  4549660123456  ")).toBe("4549660123456");
        expect(barcodeFromQuery("12345678")).toBe("12345678");
        expect(barcodeFromQuery("12345678901234")).toBe("12345678901234");
    });

    it("글자가 섞였거나 짧거나 길면 바코드로 보지 않는다 — 이름 검색을 가로채지 않으려는 것", () => {
        expect(barcodeFromQuery("")).toBeNull();
        expect(barcodeFromQuery("키링")).toBeNull();
        expect(barcodeFromQuery("1234567")).toBeNull();
        expect(barcodeFromQuery("123456789012345")).toBeNull();
        expect(barcodeFromQuery("4549660 123456")).toBeNull();
        expect(barcodeFromQuery("ABC12345678")).toBeNull();
    });
});

describe("바코드를 찍어 찾을 때의 조건 (#442)", () => {
    const filtered: ProductQuery = {
        ...EMPTY_QUERY,
        q: "키링",
        sort: "valueDesc",
        category: "피규어",
        place: "거실",
        unnamed: true,
        series: "key",
        listed: true,
        view: "series",
    };

    it("찍은 번호를 검색어로 넣고, 걸려 있던 필터·시리즈별 보기는 풀며, 정렬은 그대로 둔다", () => {
        expect(scannedQuery(filtered, "4549660123456")).toEqual({
            ...EMPTY_QUERY,
            q: "4549660123456",
            sort: "valueDesc",
        });
    });

    it("그 번호의 굿즈가 필터에 가려져 있어도 찾는다", () => {
        const target = product({ name: "우사기", barcode: "4549660123456", category: "인형", place: "서랍" });
        const other = product({ name: "다른 것", barcode: "4902370536485" });
        const list = [target, other];

        // 필터를 그대로 두고 번호만 넣으면 가려진다
        expect(queryProducts(list, { ...filtered, q: "4549660123456" })).toEqual([]);
        // 찍어서 찾을 때는 필터를 풀어 찾아낸다
        expect(queryProducts(list, scannedQuery(filtered, "4549660123456"))).toEqual([target]);
    });

    it("같은 바코드가 여러 개면 모두 보여 준다", () => {
        const a = product({ name: "하나", barcode: "4549660123456" });
        const b = product({ name: "둘", barcode: "4549660123456" });
        const c = product({ name: "셋", barcode: "4902370536485" });

        expect(queryProducts([a, b, c], scannedQuery(EMPTY_QUERY, "4549660123456"))).toEqual(
            expect.arrayContaining([a, b]),
        );
        expect(queryProducts([a, b, c], scannedQuery(EMPTY_QUERY, "4549660123456"))).toHaveLength(2);
    });

    it("내 굿즈에 없는 바코드는 결과가 비어 있다", () => {
        const list = [product({ barcode: "4902370536485" })];
        expect(queryProducts(list, scannedQuery(EMPTY_QUERY, "4549660123456"))).toEqual([]);
    });
});

describe("결과가 없을 때 알려 줄 바코드 (#442)", () => {
    it("방금 찍은 번호가 그대로 검색칸에 있으면 숫자가 아닌 바코드도 알아본다", () => {
        expect(barcodeForEmptyResult("AB-1234", "AB-1234")).toBe("AB-1234");
        expect(barcodeForEmptyResult(" AB-1234 ", "AB-1234")).toBe("AB-1234");
    });

    it("검색칸을 고쳤으면 찍은 번호로 보지 않는다", () => {
        expect(barcodeForEmptyResult("AB-12345", "AB-1234")).toBeNull();
    });

    it("손으로 넣은 글자는 바코드 모양(숫자 8~14자리)일 때만 바코드로 본다", () => {
        expect(barcodeForEmptyResult("4549660123456", null)).toBe("4549660123456");
        expect(barcodeForEmptyResult("키링", null)).toBeNull();
        expect(barcodeForEmptyResult("figure", null)).toBeNull();
    });
});

describe("이 바코드로 등록하기 주소 (#442)", () => {
    it("자세히 등록을 바코드가 채워진 채 연다", () => {
        expect(registerWithBarcodeHref("4549660123456")).toBe("/product/add?barcode=4549660123456");
    });

    it("주소에 넣을 수 없는 글자는 인코딩한다", () => {
        expect(registerWithBarcodeHref("AB 12&3")).toBe("/product/add?barcode=AB%2012%263");
    });
});
