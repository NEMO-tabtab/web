import type { CSSProperties } from "react";

import { resolveColors, type Palette } from "./palettes";

/*
 * 색 후보를 샘플 화면에만 입히는 방법(#390).
 *
 * 앱의 색 유틸리티(`bg-paper`, `text-ink` …)는 색 값이 코드에 박혀 있어 변수로 바꿀 수 없다.
 * 그래서 샘플 화면의 바깥 상자에 후보의 색을 변수로 주고, 아래 규칙이 그 안의 유틸리티를 변수로 덮는다.
 * 샘플 안의 부품은 앱에서 쓰는 그대로다. 앱의 다른 화면에는 영향이 없다(상자 안에서만 맞는 규칙).
 *
 * 앱에 붙일 때는 색을 변수로 옮기는 것이 먼저다 — 그때 이 파일은 지운다.
 */
export function paletteVars(palette: Palette): CSSProperties {
    const c = resolveColors(palette);
    return {
        "--p-paper": c.paper,
        "--p-cream": c.cream,
        "--p-sand": c.sand,
        "--p-line": c.line,
        "--p-stone": c.stone,
        "--p-ink-soft": c.inkSoft,
        "--p-ink-mid": c.inkMid,
        "--p-ink": c.ink,
        "--p-danger": c.danger,
        // `.sticker`(먹선 테두리)와 `.field`(입력 칸)는 이 변수를 읽는다
        "--color-paper": c.paper,
        "--color-cream": c.cream,
        "--color-line": c.line,
        "--color-ink": c.ink,
        "--color-ink-soft": c.inkSoft,
        "--color-danger": c.danger,
    } as CSSProperties;
}

export const OVERRIDE_CSS = `
[data-pal] .bg-paper { background-color: var(--p-paper); }
[data-pal] .bg-cream { background-color: var(--p-cream); }
[data-pal] .bg-ink { background-color: var(--p-ink); }
[data-pal] .bg-danger { background-color: var(--p-danger); }
[data-pal] .text-ink { color: var(--p-ink); }
[data-pal] .text-ink-soft { color: var(--p-ink-soft); }
[data-pal] .text-paper { color: var(--p-paper); }
[data-pal] .text-danger { color: var(--p-danger); }
[data-pal] .text-ink-soft\\/70 { color: color-mix(in srgb, var(--p-ink-soft) 70%, transparent); }
[data-pal] .text-paper\\/70 { color: color-mix(in srgb, var(--p-paper) 70%, transparent); }
[data-pal] .border-line { border-color: var(--p-line); }
[data-pal] .border-ink { border-color: var(--p-ink); }
[data-pal] .border-danger { border-color: var(--p-danger); }
[data-pal] .\\!border-danger { border-color: var(--p-danger) !important; }
[data-pal] .hover\\:bg-cream:hover { background-color: var(--p-cream); }
[data-pal] .hover\\:text-ink:hover { color: var(--p-ink); }
[data-pal] .hover\\:border-ink:hover { border-color: var(--p-ink); }
[data-pal] .placeholder\\:text-ink-soft::placeholder { color: var(--p-ink-soft); }
[data-pal] .disabled\\:text-ink-soft:disabled { color: var(--p-ink-soft); }
[data-pal] .disabled\\:\\!bg-cream:disabled { background-color: var(--p-cream) !important; }
[data-pal] .focus-visible\\:outline-ink:focus-visible { outline-color: var(--p-ink); }
[data-pal] .divide-line > :not([hidden]) ~ :not([hidden]) { border-color: var(--p-line); }
`;
