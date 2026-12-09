/*
 * 숫자 글꼴 후보(#389). 글꼴 이름은 fonts.ts 의 CSS 변수로 이어진다.
 * 모든 후보에 `tabular-nums`(폭 맞춤 숫자)를 똑같이 건다 — 앱이 글꼴 이름만 바꿨을 때의 모습이다.
 */

export type VariantId = "now" | "gaegu" | "gamja" | "poor" | "patrick";

export interface NumberVariant {
    id: VariantId;
    /** 줄 머리에 보이는 이름 */
    short: string;
    /** 이름 아래의 한 줄 설명 */
    tag: string;
    /** 숫자와 한글 모두에 거는 글꼴 목록. 앞의 글꼴에 없는 글자는 뒤로 넘어간다 */
    family: string;
    /** 굵은 글씨가 없는 글꼴은 보통 굵기로 둔다(없는 굵기를 흉내 내면 번져 보인다) */
    weight: 400 | 700;
}

const SYSTEM = `"Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
/** 한글은 모두 개구(한글 조각까지 받은 것)로 잇는다 */
const GAEGU = `var(--lab-gaegu), ${SYSTEM}`;

export const VARIANTS: readonly NumberVariant[] = [
    {
        id: "now",
        short: "지금",
        tag: "고딕 고정",
        family: `var(--font-noto), ${SYSTEM}`,
        weight: 700,
    },
    { id: "gaegu", short: "개구", tag: "제목 글꼴", family: GAEGU, weight: 700 },
    { id: "gamja", short: "감자꽃", tag: "Gamja Flower", family: `var(--lab-gamja), ${GAEGU}`, weight: 400 },
    { id: "poor", short: "푸어스토리", tag: "Poor Story", family: `var(--lab-poor), ${GAEGU}`, weight: 400 },
    { id: "patrick", short: "패트릭 핸드", tag: "Patrick Hand", family: `var(--lab-patrick), ${GAEGU}`, weight: 400 },
];

export const DIGITS = "0123456789";

/** 손글씨에서 모양이 닮아 헷갈리기 쉬운 짝 */
export const CONFUSING_PAIRS: readonly (readonly [string, string])[] = [
    ["1", "7"],
    ["0", "6"],
    ["3", "8"],
    ["4", "9"],
    ["2", "7"],
    ["5", "6"],
];

export const SMALL_SIZES = [11, 12, 13, 15] as const;
export type SmallSize = (typeof SMALL_SIZES)[number];

/** 세로로 쌓았을 때 줄이 맞는지 보는 금액 */
export const STACKED_AMOUNTS: readonly number[] = [1000, 12000, 128000, 9800, 1234567];

export const BARCODES: readonly string[] = ["8809123456789", "4901234567894"];

/** 앱 화면에 흔한 문장 — 본문을 손글씨로 바꿀 때의 모습과 받는 글꼴 양을 보는 데 쓴다 */
export const SENTENCES: readonly string[] = [
    "내가 모은 가챠 물건",
    "등록한 물건이 12개예요. 오늘도 차곡차곡!",
    "이름 · 카테고리 · 보관 장소 · 구매일 · 메모",
    "아크릴 키링, 캡슐 피규어, 스티커, 키캡",
    "사진을 찍으면 알아서 채워 드려요",
    "저장하기 · 다시 찍기 · 취소",
];

export const SENTENCE_SIZES = [13, 15, 17] as const;
export type SentenceSize = (typeof SENTENCE_SIZES)[number];

/** 앱이 지금 내려받도록 정해 둔 굵기(src/app/layout.tsx) — 한글 조각을 굵기마다 따로 받는다 */
export const NOTO_WEIGHTS: readonly number[] = [400, 500, 700];
export const GAEGU_WEIGHTS: readonly number[] = [400, 700];

export function findVariant(id: VariantId): NumberVariant {
    const found = VARIANTS.find((variant) => variant.id === id);
    if (!found) throw new Error(`알 수 없는 글꼴 후보: ${id}`);
    return found;
}
