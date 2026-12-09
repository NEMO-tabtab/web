import { EMPTY_QUERY, type ProductQuery } from "./productSearch";

/*
 * 굿즈 탭 검색칸에서 바코드로 찾기(#442) — 화면 없이 테스트할 수 있는 판단만 둔다.
 * 목록의 검색은 이미 바코드 칸에서도 찾으므로(productSearch), 찍은 번호를 검색어로 넣으면 같은 바코드의 굿즈가 나온다.
 */

/** 검색칸의 글자가 바코드 번호(숫자 8~14자리: EAN-8·UPC-A·EAN-13·GTIN-14)면 그 번호, 아니면 null */
export function barcodeFromQuery(q: string): string | null {
    const code = q.trim();
    return /^\d{8,14}$/.test(code) ? code : null;
}

/**
 * 바코드를 찍어 찾을 때의 조건.
 * 걸려 있던 필터와 시리즈별 보기는 풀어서, 찾는 굿즈가 조건에 가려지지 않게 한다. 정렬은 그대로 둔다.
 */
export function scannedQuery(prev: ProductQuery, code: string): ProductQuery {
    return { ...EMPTY_QUERY, sort: prev.sort, q: code };
}

/**
 * 결과가 없을 때 '이 바코드의 굿즈가 아직 없어요'를 보일 번호.
 * 방금 찍은 번호가 그대로 검색칸에 있으면 그 번호(숫자가 아닌 바코드도 포함), 아니면 손으로 넣은 글자가 바코드 모양일 때만.
 */
export function barcodeForEmptyResult(searched: string, scanned: string | null): string | null {
    const text = searched.trim();
    if (scanned && text === scanned) return scanned;
    return barcodeFromQuery(text);
}

/** 이 바코드로 자세히 등록을 여는 주소 — 등록 화면이 `?barcode=` 로 칸을 채우고, 아는 상품이면 이름·브랜드를 채운다 */
export function registerWithBarcodeHref(code: string): string {
    return `/product/add?barcode=${encodeURIComponent(code)}`;
}
