import { describe, expect, it } from "vitest";

import { VARIANTS, poseToCss, variantById } from "./layouts";

const BOX = { width: 358, height: 380 };

describe("시안 목록", () => {
    it("세 가지이고 아이디가 겹치지 않는다", () => {
        expect(VARIANTS).toHaveLength(3);
        expect(new Set(VARIANTS.map((each) => each.id)).size).toBe(VARIANTS.length);
    });

    it("모르는 아이디는 첫 시안으로 돌아간다", () => {
        expect(variantById("없는-것")).toBe(VARIANTS[0]);
    });

    it("시안마다 제목과 설명이 있다", () => {
        for (const variant of VARIANTS) {
            expect(variant.title, variant.id).not.toBe("");
            expect(variant.summary, variant.id).not.toBe("");
        }
    });
});

describe.each(VARIANTS)("$id", (variant) => {
    const box = { width: BOX.width, height: variant.stageHeight };

    it("가운데 카드는 제자리에서 또렷하게 보인다", () => {
        const pose = variant.pose(0, box);
        expect(pose.visible).toBe(true);
        expect(pose.x).toBeCloseTo(0);
        expect(pose.y).toBeCloseTo(0);
        expect(pose.opacity).toBe(1);
        expect(pose.scale).toBe(1);
    });

    it("가운데 카드가 다른 카드보다 위에 있다", () => {
        const center = variant.pose(0, box);
        for (const d of [0.5, 1, 2]) {
            const other = variant.pose(d, box);
            if (other.visible) expect(center.zIndex, `d=${d}`).toBeGreaterThanOrEqual(other.zIndex);
        }
    });

    it("멀리 떨어진 카드는 그리지 않는다", () => {
        expect(variant.pose(8, box).visible).toBe(false);
        expect(variant.pose(-8, box).visible).toBe(false);
    });

    it("카드 크기와 넘기는 거리가 상자 안에 들어간다", () => {
        const size = variant.cardSize(box);
        expect(size.width).toBeGreaterThan(0);
        expect(size.width).toBeLessThanOrEqual(box.width);
        expect(size.height).toBeGreaterThan(0);
        expect(size.height).toBeLessThanOrEqual(box.height);
        expect(variant.pagePx(box)).toBeGreaterThan(0);
    });

    it("값이 늘 유한하고 투명도가 0~1 안이다", () => {
        for (let d = -3; d <= 4; d += 0.25) {
            const pose = variant.pose(d, box);
            for (const value of [pose.x, pose.y, pose.scale, pose.rotate, pose.opacity]) {
                expect(Number.isFinite(value), `d=${d}`).toBe(true);
            }
            expect(pose.opacity).toBeGreaterThanOrEqual(0);
            expect(pose.opacity).toBeLessThanOrEqual(1);
        }
    });
});

describe("방향", () => {
    const strip = variantById("strip");
    const stack = variantById("stack");
    const vertical = variantById("vertical");

    it("큰 카드는 다음 카드가 오른쪽에, 지나간 카드가 왼쪽에 있다", () => {
        expect(strip.pose(1, BOX).x).toBeGreaterThan(0);
        expect(strip.pose(-1, BOX).x).toBeLessThan(0);
    });

    it("쌓인 카드는 다음 카드가 뒤에서 조금 아래에 있고, 넘긴 카드는 왼쪽으로 나간다", () => {
        expect(stack.pose(1, BOX).y).toBeGreaterThan(0);
        expect(stack.pose(1, BOX).scale).toBeLessThan(1);
        expect(stack.pose(-1, BOX).x).toBeLessThan(0);
    });

    it("위아래는 다음 카드가 아래에 있다", () => {
        const box = { width: 358, height: 440 };
        expect(vertical.axis).toBe("y");
        expect(vertical.pose(1, box).y).toBeGreaterThan(0);
        expect(vertical.pose(-1, box).y).toBeLessThan(0);
    });
});

describe("poseToCss", () => {
    const pose = { x: 12.345, y: 0, scale: 0.9, rotate: 1, opacity: 0.55, zIndex: 40, visible: true };

    it("늘어남이 없으면 크기 그대로다", () => {
        const css = poseToCss(pose, "x", 0);
        expect(css.transform).toContain("translate3d(12.35px, 0px, 0)");
        expect(css.transform).toContain("scale(0.9, 0.9)");
        expect(css.visibility).toBe("visible");
        expect(css.zIndex).toBe("40");
    });

    it("가로로 넘길 때는 가로가 늘고 세로가 줄며, 세로로 넘길 때는 반대다", () => {
        expect(poseToCss(pose, "x", 0.1).transform).toContain("scale(0.99, 0.85)");
        expect(poseToCss(pose, "y", 0.1).transform).toContain("scale(0.85, 0.99)");
    });

    it("보이지 않는 자세는 숨긴다", () => {
        expect(poseToCss({ ...pose, visible: false }, "x", 0).visibility).toBe("hidden");
    });
});
