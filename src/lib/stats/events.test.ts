import { describe, expect, it } from "vitest";

import { COUNT_BUCKETS, STATS_EVENTS, bucketOf, sanitizeEvent } from "./events";

describe("개수 구간", () => {
    it("정확한 개수 대신 구간만 낸다", () => {
        expect([0, 1, 4, 5, 19, 20, 99, 100, 5000].map(bucketOf)).toEqual([
            "0",
            "1-4",
            "1-4",
            "5-19",
            "5-19",
            "20-99",
            "20-99",
            "100+",
            "100+",
        ]);
    });

    it("이상한 숫자는 0 구간이다", () => {
        expect(bucketOf(Number.NaN)).toBe("0");
        expect(bucketOf(-3)).toBe("0");
        expect(bucketOf(Number.POSITIVE_INFINITY)).toBe("0");
    });

    it("구간 목록은 서버 명세(docs/stats-api.md)와 같다", () => {
        expect([...COUNT_BUCKETS]).toEqual(["0", "1-4", "5-19", "20-99", "100+"]);
    });
});

describe("항목 걸러내기", () => {
    it("목록에 맞는 항목은 그대로 통과한다", () => {
        expect(sanitizeEvent("listing_set", { kind: "sell", priced: true })).toEqual({
            name: "listing_set",
            props: { kind: "sell", priced: true },
        });
        expect(sanitizeEvent("listing_cleared", {})).toEqual({ name: "listing_cleared", props: {} });
        expect(sanitizeEvent("app_open", { display: "twa", version: "0.3.1" })).not.toBeNull();
    });

    it("목록에 없는 이름은 버린다", () => {
        expect(sanitizeEvent("product_name_typed", { name: "맥북" })).toBeNull();
        expect(sanitizeEvent("toString", {})).toBeNull();
        expect(sanitizeEvent("constructor", {})).toBeNull();
        expect(sanitizeEvent(undefined, {})).toBeNull();
    });

    it("선택지가 아닌 값이나 모양이 다른 값이 있으면 항목 전체를 버린다", () => {
        expect(sanitizeEvent("listing_set", { kind: "auction", priced: true })).toBeNull();
        expect(sanitizeEvent("listing_set", { kind: "sell", priced: "yes" })).toBeNull();
        expect(sanitizeEvent("snapshot", { products: "37", listed: "0" })).toBeNull();
        expect(sanitizeEvent("app_open", { display: "twa", version: "" })).toBeNull();
        expect(sanitizeEvent("app_open", { display: "twa", version: "0.3.1.0.0.0.0.0.0" })).toBeNull();
    });

    it("필요한 값이 빠지면 버린다", () => {
        expect(sanitizeEvent("listing_set", { kind: "sell" })).toBeNull();
        expect(sanitizeEvent("card_shared", {})).toBeNull();
        expect(sanitizeEvent("card_shared", null)).toBeNull();
    });

    it("목록에 없는 칸은 조용히 빼서, 기록의 내용이 섞여도 나가지 않는다", () => {
        const result = sanitizeEvent("product_saved", {
            source: "add",
            photo: true,
            series: false,
            name: "하치와레 마스코트",
            price: 4500,
            memo: "미개봉",
            barcode: "8801234567890",
        });
        expect(result).toEqual({ name: "product_saved", props: { source: "add", photo: true, series: false } });
        expect(JSON.stringify(result)).not.toContain("하치와레");
        expect(JSON.stringify(result)).not.toContain("4500");
    });

    it("값은 글이 아니라 선택지·참거짓·구간·짧은 버전뿐이다(기록의 내용을 받을 칸이 없다)", () => {
        for (const specs of Object.values(STATS_EVENTS)) {
            for (const spec of Object.values(specs) as { kind: string; max?: number }[]) {
                expect(["enum", "bool", "text"]).toContain(spec.kind);
                if (spec.kind === "text") expect(spec.max).toBeLessThanOrEqual(12);
            }
        }
    });
});
