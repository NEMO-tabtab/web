import type { ProductCatalog, ProductOrigin } from "@/lib/db";

/*
 * 가챠로 뽑았다고 기록된 물건인가(#400).
 *
 * 기록에는 "가챠로 뽑았다"는 칸이 따로 없다. 그래서 가챠에서 나온 물건이라면 적게 되는 두 가지로 가린다:
 * - 뽑은 곳 — 굿즈샵의 기기를 골랐다
 * - 시리즈 — 가챠 시리즈(작품·시리즈·종류)를 적었다("방금 뽑았어요"로 만든 기록도 시리즈가 적힌다)
 * 둘 다 적지 않은 기록은 가챠로 알 수 없어서 표시하지 않는다.
 *
 * 등록 화면에서는 아직 저장하지 않은 입력으로도 같은 판정을 해야 해서 `Product` 전체가 아니라 두 칸만 받는다.
 */
export function isGacha(record: { origin?: ProductOrigin | null; catalog?: ProductCatalog | null }): boolean {
    return Boolean(record.origin) || Boolean(record.catalog);
}

/** 목록·카드·상세에 붙는 작은 딱지의 글자 */
export const GACHA_LABEL = "가챠";
