/*
 * 찜 화면에서 쓰는 계산(#218). 화면과 떼어 둔 순수 함수라 테스트로 확인한다.
 */
import type { Wish } from "@/lib/db";
import type { WishInput } from "@/lib/db/wishes";

/** 목록에서 골라 보는 것 — 아직 / 손에 넣음 / 전체 */
export type WishFilter = "wanted" | "got" | "all";

export const isGot = (wish: Pick<Wish, "gotAt">): boolean => wish.gotAt !== null;

export function filterWishes<T extends Pick<Wish, "gotAt">>(wishes: readonly T[], filter: WishFilter): T[] {
    if (filter === "all") return [...wishes];
    return wishes.filter((wish) => isGot(wish) === (filter === "got"));
}

/** 카드에 적는 "작품 · 시리즈 · 종류". 적은 것만 잇는다 */
export function wishTitleLine({ work, catalog }: Pick<Wish, "work" | "catalog">): string {
    return [work, catalog?.seriesName, catalog?.variantName].filter(Boolean).join(" · ");
}

/** 카드에 적는 "₩4,000 · 가챠오션 홍대점" */
export function wishBuyLine({ expectedPrice, place }: Pick<Wish, "expectedPrice" | "place">): string {
    const price = expectedPrice === null ? "" : `₩${expectedPrice.toLocaleString("ko-KR")}`;
    return [price, place].filter(Boolean).join(" · ");
}

/** 목록에 보이는 한 줄 메모(#564). 고치기 화면에서 여러 줄로 적은 메모는 한 줄로 이어 보인다 */
export function oneLineMemo(memo: string): string {
    return memo.replace(/\s*\n\s*/g, " ").trim();
}

/**
 * 목록에서 메모만 고쳤을 때 저장할 값(#564). 메모 말고는 지금 값 그대로 넘긴다.
 * 바뀐 것이 없으면 null 이고 저장하지 않는다 — 여러 줄 메모를 눌러 보기만 하고 나와도 줄바꿈이 남는다.
 */
export function memoEdit(
    wish: Pick<Wish, "name" | "work" | "catalog" | "expectedPrice" | "link" | "place" | "memo">,
    draft: string,
): WishInput | null {
    const memo = oneLineMemo(draft);
    if (memo === oneLineMemo(wish.memo)) return null;
    const { name, work, catalog, expectedPrice, link, place } = wish;
    return { name, work, catalog, expectedPrice, link, place, memo };
}

/**
 * "손에 넣었어요"로 등록 화면을 열 때 채우는 칸(#219).
 * 넣어 둔 그림은 옮기지 않는다 — 바깥에서 가져온 그림은 내 물건 사진이 아니다(#216).
 */
export function wishToProductFields(wish: Pick<Wish, "name" | "catalog" | "expectedPrice" | "place" | "memo">) {
    return {
        name: wish.name,
        seriesName: wish.catalog?.seriesName ?? "",
        variantName: wish.catalog?.variantName ?? "",
        price: wish.expectedPrice === null ? "" : String(wish.expectedPrice),
        purchasePlace: wish.place,
        memo: wish.memo,
    };
}
