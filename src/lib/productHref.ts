/** 수정 화면 주소의 `fill` 값 — '이름 채우기'로 들어왔다는 표시 */
export const FILL_NAME = "name";

export interface ProductEditHrefOptions {
    /** 이름 칸을 먼저 눌러 둘지. '이름을 안 적은 물건'만 골라 둔 목록에서 열 때만 켠다(#555) */
    fillName?: boolean;
}

/**
 * 수정 화면 주소 — 동적 경로 대신 쿼리를 써서 오프라인에서도 하나의 미리 받아 둔 화면으로 열린다.
 * 그냥 카드를 눌러 들어오면 아무 칸도 먼저 누르지 않는다. 사진이나 값을 보러 왔는데 키보드가 올라오면 불편하다.
 */
export function productEditHref(id: string, { fillName = false }: ProductEditHrefOptions = {}): string {
    const href = `/product/edit?id=${encodeURIComponent(id)}`;
    return fillName ? `${href}&fill=${FILL_NAME}` : href;
}

/** 수정 화면 주소의 `fill` 값을 읽어 이름 칸을 먼저 누를지 정한다 */
export const wantsNameFill = (fill: string | null | undefined): boolean => fill === FILL_NAME;
