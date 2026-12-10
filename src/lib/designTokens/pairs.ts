import type { ColorToken } from "./colors";
import { contrastRatio, meets, mixOver } from "./contrast";

/*
 * 글자와 바탕의 짝(#390). 화면에서 실제로 맞닿는 색의 짝을 적어 두고, 토큰 값이 기준을 넘는지 계산한다.
 * 본문 글자는 4.5:1, 큰 글자와 화면 부품의 경계는 3:1 이다. 색을 고칠 때 tokens.test.ts 가 이 표로 확인하고,
 * 디자인 시스템 화면(/design-system/tokens)이 같은 표를 그린다.
 *
 * 새 짝이 생기면(예: 새 바탕 위에 보조 글자를 얹는 자리) 여기에 한 줄을 더한다.
 */

/** 색 하나 — 토큰 이름이거나, 앞 색을 뒤 색 위에 얹은 투명도 색(`text-paper/70`) */
export type ColorRef = ColorToken | { over: ColorToken; front: ColorToken; alpha: number };

export interface PairSpec {
    id: string;
    label: string;
    fg: ColorRef;
    bg: ColorRef;
    /** 필요한 대비. 본문 글자 4.5, 큰 글자와 화면 부품의 경계 3 */
    need: 4.5 | 3;
    /** 장식선처럼 기준을 적용하지 않는 것 — 표에는 값이 보이지만 미달로 세지 않는다 */
    decorative?: boolean;
}

export const PAIRS: readonly PairSpec[] = [
    { id: "body", label: "본문 글자 ↔ 바탕", fg: "ink", bg: "paper", need: 4.5 },
    { id: "body-cream", label: "본문 글자 ↔ 옅은 면", fg: "ink", bg: "cream", need: 4.5 },
    { id: "body-sand", label: "본문 글자 ↔ 중간 면(꺼진 칩·탭)", fg: "ink", bg: "sand", need: 4.5 },
    {
        id: "off-chip-count",
        label: "꺼진 칩의 흐린 개수(80%)",
        fg: { front: "ink", over: "sand", alpha: 0.8 },
        bg: "sand",
        need: 4.5,
    },
    { id: "mid", label: "중간 글자 ↔ 바탕", fg: "inkMid", bg: "paper", need: 4.5 },
    { id: "mid-cream", label: "중간 글자 ↔ 옅은 면", fg: "inkMid", bg: "cream", need: 4.5 },
    { id: "soft", label: "보조 글자 ↔ 바탕", fg: "inkSoft", bg: "paper", need: 4.5 },
    { id: "soft-cream", label: "보조 글자 ↔ 옅은 면", fg: "inkSoft", bg: "cream", need: 4.5 },
    { id: "soft-sand", label: "보조 글자 ↔ 중간 면", fg: "inkSoft", bg: "sand", need: 4.5 },
    { id: "fill", label: "채운 버튼·칩의 글자", fg: "paper", bg: "ink", need: 4.5 },
    {
        id: "fill-soft",
        label: "채운 면 위의 흐린 글자(70%)",
        fg: { front: "paper", over: "ink", alpha: 0.7 },
        bg: "ink",
        need: 4.5,
    },
    { id: "danger", label: "오류 글자 ↔ 바탕", fg: "danger", bg: "paper", need: 4.5 },
    { id: "danger-cream", label: "오류 글자 ↔ 옅은 면", fg: "danger", bg: "cream", need: 4.5 },
    { id: "danger-fill", label: "삭제 버튼의 글자", fg: "paper", bg: "danger", need: 4.5 },
    { id: "cheek", label: "볼터치 위의 먹 글자", fg: "ink", bg: "cheek", need: 4.5 },
    { id: "border", label: "입력 칸·카드의 먹 테두리", fg: "ink", bg: "paper", need: 3 },
    { id: "stone", label: "강한 선·아이콘 ↔ 바탕", fg: "stone", bg: "paper", need: 3 },
    { id: "line", label: "옅은 선 ↔ 바탕 (장식)", fg: "line", bg: "paper", need: 3, decorative: true },
];

export interface PairResult {
    spec: PairSpec;
    /** 글자색·바탕색 */
    fg: string;
    bg: string;
    ratio: number;
    /** 기준을 넘는가 */
    pass: boolean;
}

function colorOf(colors: Record<ColorToken, string>, ref: ColorRef): string {
    if (typeof ref === "string") return colors[ref];
    return mixOver(colors[ref.front], colors[ref.over], ref.alpha);
}

/** 토큰 값 하나 벌의 모든 짝을 계산한다 */
export function evaluate(colors: Record<ColorToken, string>): PairResult[] {
    return PAIRS.map((spec) => {
        const fg = colorOf(colors, spec.fg);
        const bg = colorOf(colors, spec.bg);
        const ratio = contrastRatio(fg, bg);
        return { spec, fg, bg, ratio, pass: meets(ratio, spec.need) };
    });
}

/** 기준에 못 미치는 짝 — 장식선은 세지 않는다 */
export const failures = (results: readonly PairResult[]): PairResult[] =>
    results.filter((result) => !result.pass && !result.spec.decorative);
