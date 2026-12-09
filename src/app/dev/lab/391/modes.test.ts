import { describe, expect, it } from "vitest";

import { FILTER_IDS, MODES, RADIUS_STEPS, ROUND_CSS, findMode } from "./modes";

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
