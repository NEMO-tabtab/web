/*
 * 제목 밑줄 규칙(디자인 규칙 U9, #441).
 *
 * 낙서 밑줄(`.scribble`)은 페이지 제목과 구역 제목(h2)에 붙고, 밑줄이 제목 아래 7px 를 차지하므로
 * 그 바로 아래 설명은 그만큼 더 띄운다. 부품(`Section`·`PageHeader`)이 이 값을 함께 쓴다.
 */

/** 구역 제목의 태그 */
export type SectionTitleTag = "h2" | "h3" | "h4";

/** 밑줄이 제목 아래로 차지하는 높이(px) — `globals.css`의 `.scribble::after`와 같아야 한다 */
export const UNDERLINE_BAND_PX = 7;

/** 밑줄이 있는 제목 바로 아래 설명을 띄우는 간격 클래스(14px = 밑줄 7px + 숨 쉴 틈 7px) */
export const UNDERLINED_DESCRIPTION_GAP = "mt-3.5";

/** 밑줄이 없는 제목 아래 설명을 띄우는 간격 클래스(4px) */
export const PLAIN_DESCRIPTION_GAP = "mt-1";

/** 구역 제목에 밑줄을 깔지. 따로 정하지 않으면 구역 제목(h2)에만 깔고 작은 제목(h3·h4)에는 깔지 않는다 */
export function sectionHasUnderline(titleAs: SectionTitleTag, underline?: boolean): boolean {
    return underline ?? titleAs === "h2";
}

/** 제목 아래 설명의 위쪽 간격 클래스 */
export function descriptionGap(underlined: boolean): string {
    return underlined ? UNDERLINED_DESCRIPTION_GAP : PLAIN_DESCRIPTION_GAP;
}
