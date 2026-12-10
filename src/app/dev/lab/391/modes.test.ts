import { describe, expect, it } from "vitest";

import {
    DEFAULT_WOBBLE,
    FILTER_IDS,
    FILTER_MARGIN_X_PERCENT,
    MODES,
    RADIUS_STEPS,
    ROUND_CSS,
    WOBBLE_STEPS,
    findMode,
    findWobble,
} from "./modes";

describe("모서리 후보 (#391)", () => {
    it("후보 이름이 겹치지 않고 지금이 첫째다", () => {
        const ids = MODES.map((mode) => mode.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids[0]).toBe("now");
        expect(findMode("hand").label).toBe("손글씨형");
    });

    it("정리한 곡선은 작은 것부터 커지고 모두 양수다", () => {
        const px = RADIUS_STEPS.map((step) => step.px);
        expect(px.every((value) => value > 0)).toBe(true);
        expect([...px]).toEqual([...px].sort((a, b) => a - b));
        expect(new Set(px).size).toBe(px.length);
    });

    it("규칙이 지금 후보에는 아무것도 건드리지 않는다", () => {
        expect(ROUND_CSS).not.toContain('data-round="now"');
    });

    it("정리·손글씨 후보 모두 곡선 변수를 정하고 부품 종류별로 곡선을 고른다", () => {
        for (const mode of ["tidy", "hand", "hand-lite"]) {
            expect(ROUND_CSS).toContain(`[data-round="${mode}"]`);
        }
        expect(ROUND_CSS).toContain("--r-s: 8px");
        expect(ROUND_CSS).toContain("button.sticker.rounded-nemo");
        expect(ROUND_CSS).toContain("var(--r-l)");
    });

    it("손글씨 후보는 선을 별도의 겹에 그려 필터를 걸고, 필터 이름이 정의된 것을 쓴다", () => {
        expect(ROUND_CSS).toContain(".sticker::before");
        expect(ROUND_CSS).toContain(`filter: url(#${FILTER_IDS.a})`);
        expect(ROUND_CSS).toContain(`filter: url(#${FILTER_IDS.lite})`);
    });
});

describe("삐뚤기 (#391)", () => {
    it("이름이 겹치지 않고 처음 정도가 첫째이며 기본은 ‘조금 더’다", () => {
        const ids = WOBBLE_STEPS.map((step) => step.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids[0]).toBe("now");
        expect(DEFAULT_WOBBLE).toBe("more");
        expect(findWobble(DEFAULT_WOBBLE).label).toBe("조금 더");
    });

    it("단계가 오를수록 세 필터 모두 흔들림이 커진다", () => {
        for (const key of ["a", "b", "lite"] as const) {
            const scales = WOBBLE_STEPS.map((step) => step[key].scale);
            expect([...scales]).toEqual([...scales].sort((x, y) => x - y));
            expect(new Set(scales).size).toBe(scales.length);
        }
    });

    it("처음 정도는 처음 올렸던 값 그대로다(비교 기준)", () => {
        const first = findWobble("now");
        expect(first.a).toEqual({ frequency: 0.03, scale: 3.2 });
        expect(first.b).toEqual({ frequency: 0.026, scale: 3.2 });
        expect(first.lite).toEqual({ frequency: 0.035, scale: 2.6 });
    });

    it("가장 큰 흔들림도 가로 여백 안에 들어, 폭 50px쯤의 알약에서 선이 잘리지 않는다", () => {
        const largest = Math.max(...WOBBLE_STEPS.flatMap((step) => [step.a.scale, step.b.scale, step.lite.scale]));
        const marginPx = (50 * FILTER_MARGIN_X_PERCENT) / 100;
        expect(marginPx).toBeGreaterThanOrEqual(largest / 2);
    });
});
