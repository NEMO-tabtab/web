/*
 * 모서리 모양 후보(#391).
 *
 * 지금 앱의 모서리는 세 가지가 섞여 있다:
 *   - 카드·버튼·썸네일: `.sticker.rounded-nemo` — 모서리마다 다른 비대칭 곡선(globals.css)
 *   - 입력 칸: `.field` — 또 다른 비대칭 곡선(카드보다 조금 작다)
 *   - 가라앉은 면: `rounded-nemo` 만 — 네 모서리가 같은 1.25rem
 *   그리고 알약(`rounded-full`)이 칩·딱지·둥근 버튼에 쓰인다.
 *
 * 후보는 세 가지다.
 *   tidy      : 대칭 곡선 세 단계(작게·보통·크게)와 알약으로 통일
 *   hand      : tidy 의 곡선에 손으로 그린 듯 흔들리는 테두리 — SVG 필터로 선만 흔든다
 *   hand-lite : hand 와 같은데 필터를 한 겹만 쓴 가벼운 것
 * 모두 샘플 상자 안에서만 맞는 규칙이라 앱의 다른 화면에는 영향이 없다.
 */

export type RoundMode = "now" | "tidy" | "hand" | "hand-lite";

export interface ModeInfo {
    id: RoundMode;
    label: string;
    note: string;
}

export const MODES: readonly ModeInfo[] = [
    { id: "now", label: "지금", note: "카드·버튼·입력 칸·가라앉은 면의 모서리가 각각 달라요." },
    {
        id: "tidy",
        label: "정리한 둥글기",
        note: "곡선을 작게(8) · 보통(14) · 크게(22)와 알약 네 가지로 통일했어요. 네 모서리가 모두 같아요.",
    },
    {
        id: "hand",
        label: "손글씨형",
        note: "정리한 곡선 위에 손으로 그린 듯 살짝 흔들리는 선을 입혔어요. 글자와 안쪽은 흔들리지 않아요.",
    },
    {
        id: "hand-lite",
        label: "손글씨형(가벼운)",
        note: "손글씨형과 같지만 필터를 한 겹만 써서 계산이 가벼워요. 흔들림이 조금 단순해요.",
    },
];

export const findMode = (id: RoundMode): ModeInfo => {
    const found = MODES.find((mode) => mode.id === id);
    if (!found) throw new Error(`알 수 없는 모서리 후보: ${id}`);
    return found;
};

/** 정리한 곡선(px). 알약은 높이의 절반이라 값이 없다 */
export const RADIUS_STEPS = [
    { id: "s", label: "작게", px: 8, use: "썸네일, 사진 자리, 작은 네모 딱지" },
    { id: "m", label: "보통", px: 14, use: "버튼, 입력 칸" },
    { id: "l", label: "크게", px: 22, use: "카드, 목록 줄, 가라앉은 면, 시트" },
] as const;

/** 필터 이름 — 샘플 상자 안의 선이 이 이름으로 필터를 건다 */
export const FILTER_IDS = { a: "lab-wobble-a", b: "lab-wobble-b", lite: "lab-wobble-lite" } as const;

const TIDY = `
[data-round="tidy"], [data-round="hand"], [data-round="hand-lite"] {
    --r-s: ${RADIUS_STEPS[0].px}px;
    --r-m: ${RADIUS_STEPS[1].px}px;
    --r-l: ${RADIUS_STEPS[2].px}px;
}
[data-round="tidy"] div.sticker.rounded-nemo, [data-round="hand"] div.sticker.rounded-nemo, [data-round="hand-lite"] div.sticker.rounded-nemo,
[data-round="tidy"] a.sticker.rounded-nemo, [data-round="hand"] a.sticker.rounded-nemo, [data-round="hand-lite"] a.sticker.rounded-nemo {
    border-radius: var(--r-l);
}
[data-round="tidy"] button.sticker.rounded-nemo, [data-round="hand"] button.sticker.rounded-nemo, [data-round="hand-lite"] button.sticker.rounded-nemo,
[data-round="tidy"] .field, [data-round="hand"] .field, [data-round="hand-lite"] .field {
    border-radius: var(--r-m);
}
[data-round="tidy"] span.sticker.rounded-nemo, [data-round="hand"] span.sticker.rounded-nemo, [data-round="hand-lite"] span.sticker.rounded-nemo {
    border-radius: var(--r-s);
}
[data-round="tidy"] .rounded-nemo:not(.sticker), [data-round="hand"] .rounded-nemo:not(.sticker), [data-round="hand-lite"] .rounded-nemo:not(.sticker) {
    border-radius: var(--r-l);
}
`;

/** 선을 별도의 겹(::before)에 그려 그 겹만 필터로 흔든다 — 글자와 안쪽 그림은 그대로다 */
const hand = (mode: "hand" | "hand-lite", filterA: string, filterB: string) => `
[data-round="${mode}"] .sticker {
    position: relative;
    overflow: visible;
    border-color: transparent !important;
}
[data-round="${mode}"] .sticker::before {
    content: "";
    position: absolute;
    inset: -2px;
    border: 2px solid var(--color-ink);
    border-radius: inherit;
    filter: url(#${filterA});
    pointer-events: none;
}
[data-round="${mode}"] .sticker:nth-child(2n)::before { filter: url(#${filterB}); }
[data-round="${mode}"] .\\!border-danger::before { border-color: var(--color-danger); }
[data-round="${mode}"] .obj-stage { border-radius: calc(var(--r-l) - 2px) calc(var(--r-l) - 2px) 0 0; }
[data-round="${mode}"] input.field { border-color: transparent !important; }
[data-round="${mode}"] span.relative:has(> input.field)::before {
    content: "";
    position: absolute;
    inset: 0;
    border: 2px solid var(--color-ink);
    border-radius: var(--r-m);
    filter: url(#${filterA});
    pointer-events: none;
}
[data-round="${mode}"] span.relative:has(> input[aria-invalid="true"])::before { border-color: var(--color-danger); }
`;

export const ROUND_CSS = [
    TIDY,
    hand("hand", FILTER_IDS.a, FILTER_IDS.b),
    hand("hand-lite", FILTER_IDS.lite, FILTER_IDS.lite),
].join("\n");
