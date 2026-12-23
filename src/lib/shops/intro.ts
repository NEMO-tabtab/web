import type { Shop, ShopKind, ShopPlace } from "./schema";

/*
 * 가게 소개 칸(#566)을 화면 글자로 바꾼다. 형식은 schema.ts 의 shopListSchema.
 */

/** 가챠 앱이라 가챠는 따로 표시하지 않는다. 가챠가 아닌 것만 배지로 보여 준다 */
export const KIND_BADGE: Partial<Record<ShopKind, string>> = {
    kuji: "쿠지",
    claw: "뽑기",
};

export const PLACE_LABEL: Record<ShopPlace, string> = {
    station: "역 안",
    underground: "지하상가",
    mall: "쇼핑몰",
    department: "백화점",
    street: "길가 매장",
};

/** 쿠지를 판다고 확인한 가게인지 */
export const sellsKuji = (shop: Pick<Shop, "kinds">) => shop.kinds?.includes("kuji") ?? false;

/** 배지로 보여 줄 종류 이름들. 적힌 순서를 따른다 */
export const kindBadges = (shop: Pick<Shop, "kinds">): string[] =>
    (shop.kinds ?? []).flatMap((kind) => {
        const label = KIND_BADGE[kind];
        return label ? [label] : [];
    });

/** 자리와 규모를 한 줄로 — "역 안 · 기계 약 250대". 둘 다 없으면 빈 글자 */
export const shopFacts = (shop: Pick<Shop, "place" | "scale">): string =>
    [shop.place && PLACE_LABEL[shop.place], shop.scale].filter(Boolean).join(" · ");

/** "2026-12-23" → "2026년 12월 23일" */
export function formatCheckedOn(day: string): string {
    const [year, month, date] = day.split("-").map(Number);
    return `${year}년 ${month}월 ${date}일`;
}
