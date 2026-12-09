import { contrastRatio, meets, mixOver } from "./contrast";

/*
 * 색 후보(#390). "지금"은 tailwind.config.ts 의 colors 와 globals.css 의 :root 에 적힌 값 그대로다.
 * 제안은 두 가지다 — 순수한 흰색과 검정을 종이색·먹색으로 낮추고, 사이에 중간색 세 단계를 더한다.
 *   A: 살짝. 흰색이 아주 조금 따뜻해지고 먹색이 조금 옅어진다.
 *   B: 분명히. 바탕이 눈에 띄게 종이 색이고, 먹색도 더 옅다.
 * 보조 글자(inkSoft)와 오류 색(danger)은 글자 대비 4.5:1 을 넘기도록 지금보다 진하게 했다.
 */

export type PaletteId = "now" | "a" | "b";

/** 색 이름. 앞의 일곱은 지금도 있고, sand·stone·inkMid 는 제안에서 더하는 중간색이다 */
export const TOKENS = [
    "paper",
    "cream",
    "sand",
    "line",
    "stone",
    "inkSoft",
    "inkMid",
    "ink",
    "cheek",
    "danger",
] as const;
export type TokenName = (typeof TOKENS)[number];

/** 화면에 보이는 이름과 쓰는 곳 */
export const TOKEN_INFO: Record<TokenName, { label: string; use: string; added: boolean }> = {
    paper: { label: "종이 (바탕·카드)", use: "바탕, 카드, 입력 칸", added: false },
    cream: { label: "옅은 면", use: "이미지 자리, 가라앉은 면", added: false },
    sand: { label: "중간 면", use: "꺼진 칩, 이미지 자리, 비활성 칸", added: true },
    line: { label: "옅은 선", use: "구분선(장식)", added: false },
    stone: { label: "강한 선", use: "도드라진 구분선, 아이콘", added: true },
    inkSoft: { label: "보조 글자", use: "설명, 자리 표시 글자", added: false },
    inkMid: { label: "중간 글자", use: "부제목, 날짜 같은 보조 정보", added: true },
    ink: { label: "먹 (글자·선·채움)", use: "본문, 먹선, 채움 버튼", added: false },
    cheek: { label: "볼터치", use: "정서적 강조(앱 색이 바꿈)", added: false },
    danger: { label: "오류·삭제", use: "오류 글자, 삭제 버튼", added: false },
};

export interface Palette {
    id: PaletteId;
    label: string;
    note: string;
    colors: Partial<Record<TokenName, string>> &
        Record<"paper" | "cream" | "line" | "ink" | "inkSoft" | "cheek" | "danger", string>;
}

export const PALETTES: readonly Palette[] = [
    {
        id: "now",
        label: "지금",
        note: "순백 바탕, 거의 검정인 먹색. 중간색이 없어요.",
        colors: {
            paper: "#ffffff",
            cream: "#f7f6f3",
            line: "#e9e7e2",
            inkSoft: "#8b8680",
            ink: "#1c1b19",
            cheek: "#f0c1b2",
            danger: "#d0554e",
        },
    },
    {
        id: "a",
        label: "제안 A (살짝)",
        note: "흰색이 조금 따뜻해지고 먹색이 조금 옅어요. 중간색 셋을 더했어요.",
        colors: {
            paper: "#fbf9f5",
            cream: "#f2eee6",
            sand: "#e5dfd3",
            line: "#dcd6ca",
            stone: "#8f887b",
            inkSoft: "#67625b",
            inkMid: "#4a453e",
            ink: "#2a2723",
            cheek: "#f0c1b2",
            danger: "#b9443d",
        },
    },
    {
        id: "b",
        label: "제안 B (분명히)",
        note: "바탕이 눈에 띄게 종이색이고 먹색도 더 옅어요. 중간색 셋을 더했어요.",
        colors: {
            paper: "#f6f2ea",
            cream: "#ebe6db",
            sand: "#dcd5c6",
            line: "#d2cbbd",
            stone: "#877f70",
            inkSoft: "#5e5951",
            inkMid: "#45413a",
            ink: "#34302b",
            cheek: "#f0c1b2",
            danger: "#b03f39",
        },
    },
];

export const findPalette = (id: PaletteId): Palette => {
    const found = PALETTES.find((palette) => palette.id === id);
    if (!found) throw new Error(`알 수 없는 색 후보: ${id}`);
    return found;
};

/** 중간색이 없는 후보는 가장 가까운 지금의 색으로 채운다 — 샘플 화면에서 그 자리에 어떤 색이 쓰이는지 보려는 것이다 */
export function resolveColors(palette: Palette): Record<TokenName, string> {
    const c = palette.colors;
    return {
        paper: c.paper,
        cream: c.cream,
        sand: c.sand ?? c.cream,
        line: c.line,
        stone: c.stone ?? c.inkSoft,
        inkSoft: c.inkSoft,
        inkMid: c.inkMid ?? c.ink,
        ink: c.ink,
        cheek: c.cheek,
        danger: c.danger,
    };
}

/* ---- 글자 대비 표 ---- */

/** 색 하나 — 이름이거나, 앞 색을 뒤 색 위에 얹은 투명도 색 */
export type ColorRef = TokenName | { over: TokenName; front: TokenName; alpha: number };

export interface PairSpec {
    id: string;
    label: string;
    fg: ColorRef;
    bg: ColorRef;
    /** 필요한 대비. 본문 글자 4.5, 큰 글자와 화면 부품의 경계 3 */
    need: 4.5 | 3;
    /** 꼭 필요한 색이 후보에 없으면 비교하지 않는다(새 중간색) */
    requires?: readonly TokenName[];
    /** 장식선처럼 기준을 적용하지 않는 것 — 표에 값은 보이지만 미달로 세지 않는다 */
    decorative?: boolean;
}

export const PAIRS: readonly PairSpec[] = [
    { id: "body", label: "본문 글자 ↔ 바탕", fg: "ink", bg: "paper", need: 4.5 },
    { id: "body-cream", label: "본문 글자 ↔ 옅은 면", fg: "ink", bg: "cream", need: 4.5 },
    { id: "soft", label: "보조 글자 ↔ 바탕", fg: "inkSoft", bg: "paper", need: 4.5 },
    { id: "soft-cream", label: "보조 글자 ↔ 옅은 면", fg: "inkSoft", bg: "cream", need: 4.5 },
    { id: "soft-sand", label: "보조 글자 ↔ 중간 면", fg: "inkSoft", bg: "sand", need: 4.5, requires: ["sand"] },
    { id: "mid", label: "중간 글자 ↔ 바탕", fg: "inkMid", bg: "paper", need: 4.5, requires: ["inkMid"] },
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
    { id: "stone", label: "강한 선·아이콘 ↔ 바탕", fg: "stone", bg: "paper", need: 3, requires: ["stone"] },
    { id: "line", label: "옅은 선 ↔ 바탕 (장식)", fg: "line", bg: "paper", need: 3, decorative: true },
];

export interface PairResult {
    spec: PairSpec;
    /** 글자색·바탕색. 후보에 없는 색이 필요하면 null */
    fg: string | null;
    bg: string | null;
    ratio: number | null;
    /** 기준을 넘는가. 비교할 수 없으면 null */
    pass: boolean | null;
}

function colorOf(palette: Palette, ref: ColorRef): string | null {
    if (typeof ref === "string") return palette.colors[ref] ?? null;
    const front = palette.colors[ref.front];
    const over = palette.colors[ref.over];
    return front && over ? mixOver(front, over, ref.alpha) : null;
}

/** 후보 하나의 모든 짝을 계산한다 */
export function evaluate(palette: Palette): PairResult[] {
    return PAIRS.map((spec) => {
        const missing = spec.requires?.some((token) => !palette.colors[token]);
        const fg = missing ? null : colorOf(palette, spec.fg);
        const bg = missing ? null : colorOf(palette, spec.bg);
        if (!fg || !bg) return { spec, fg: null, bg: null, ratio: null, pass: null };
        const ratio = contrastRatio(fg, bg);
        return { spec, fg, bg, ratio, pass: meets(ratio, spec.need) };
    });
}

/** 기준에 못 미치는 짝 — 장식선과 비교할 수 없는 짝은 세지 않는다 */
export const failures = (results: readonly PairResult[]): PairResult[] =>
    results.filter((result) => result.pass === false && !result.spec.decorative);
