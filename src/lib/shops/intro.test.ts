import { describe, expect, it } from "vitest";

import { formatCheckedOn, kindBadges, sellsKuji, shopFacts } from "./intro";
import { SHOP_SCHEMA_VERSION, shopListSchema } from "./schema";

const base = { id: "kr-11-440-001", name: "가게", address: "서울특별시 마포구", lat: 37.55, lng: 126.92 };
const parse = (shop: object) => shopListSchema.safeParse({ schemaVersion: SHOP_SCHEMA_VERSION, shops: [shop] });

describe("가게 소개 칸의 형식", () => {
    it("소개 칸은 모두 빼도 된다 — 예전 목록이 그대로 맞는다", () => {
        expect(parse(base).success).toBe(true);
    });

    it("소개 칸을 모두 적은 가게를 받는다", () => {
        const full = {
            ...base,
            localName: "ガシャポンのデパート",
            kinds: ["gacha", "kuji"],
            place: "station",
            scale: "기계 약 250대",
            note: "도쿄역에서 가장 큰 가챠 매장",
            checkedOn: "2026-12-23",
            sources: [{ label: "FUN! JAPAN", url: "https://www.fun-japan.jp/ko/articles/13963" }],
        };
        expect(parse(full).success).toBe(true);
    });

    it("출처는 https 주소만 받는다 — 화면이 그대로 링크로 건다", () => {
        const withUrl = (url: string) => parse({ ...base, sources: [{ label: "출처", url }] }).success;
        expect(withUrl("https://example.com/a")).toBe(true);
        expect(withUrl("http://example.com/a")).toBe(false);
        expect(withUrl("javascript:alert(1)")).toBe(false);
        expect(withUrl("예시")).toBe(false);
    });

    it("모르는 종류·자리, 빈 목록, 겹친 종류, 날짜가 아닌 확인일을 거른다", () => {
        expect(parse({ ...base, kinds: ["capsule"] }).success).toBe(false);
        expect(parse({ ...base, kinds: [] }).success).toBe(false);
        expect(parse({ ...base, kinds: ["kuji", "kuji"] }).success).toBe(false);
        expect(parse({ ...base, place: "airport" }).success).toBe(false);
        expect(parse({ ...base, sources: [] }).success).toBe(false);
        expect(parse({ ...base, checkedOn: "12월 23일" }).success).toBe(false);
    });
});

describe("가게 소개를 화면 글자로", () => {
    it("가챠가 아닌 종류만 배지로 보여 준다", () => {
        expect(kindBadges({ kinds: ["gacha", "kuji"] })).toEqual(["쿠지"]);
        expect(kindBadges({ kinds: ["claw"] })).toEqual(["뽑기"]);
        expect(kindBadges({ kinds: ["gacha"] })).toEqual([]);
        expect(kindBadges({})).toEqual([]);
    });

    it("쿠지는 적힌 가게만 판다고 본다 — 적지 않은 것은 '확인 안 됨'이다", () => {
        expect(sellsKuji({ kinds: ["kuji"] })).toBe(true);
        expect(sellsKuji({ kinds: ["gacha"] })).toBe(false);
        expect(sellsKuji({})).toBe(false);
    });

    it("자리와 규모를 한 줄로 잇는다", () => {
        expect(shopFacts({ place: "station", scale: "기계 약 250대" })).toBe("역 안 · 기계 약 250대");
        expect(shopFacts({ scale: "가챠 444종" })).toBe("가챠 444종");
        expect(shopFacts({ place: "mall" })).toBe("쇼핑몰");
        expect(shopFacts({})).toBe("");
    });

    it("확인한 날을 한국어 날짜로", () => {
        expect(formatCheckedOn("2026-12-23")).toBe("2026년 12월 23일");
        expect(formatCheckedOn("2027-01-05")).toBe("2027년 1월 5일");
    });
});
