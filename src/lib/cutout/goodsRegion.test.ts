import { describe, expect, it } from "vitest";

import { findCandidates, overlapRatio, regionMask, regionOf } from "./goods";
import { createMask, type Mask } from "./mask";

/** 사각형들을 1로 채운 마스크 */
function withRects(width: number, height: number, rects: [number, number, number, number][]): Mask {
    const mask = createMask(width, height);
    for (const [x, y, w, h] of rects) {
        for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) mask.data[j * width + i] = 1;
    }
    return mask;
}

describe("후보를 담는 사각형(regionOf)", () => {
    const found = findCandidates(
        withRects(100, 60, [
            [10, 10, 20, 20],
            [60, 30, 20, 20],
        ]),
        { minShare: 0.001 },
    );

    it("상자 둘레를 긴 변의 일부만큼 넓히고 0~1 로 돌려준다", () => {
        const region = regionOf(found, found.candidates[0], 0.1);
        // 상자 (10,10)-(30,30), 여백 2칸 → (8,8)-(32,32)
        expect(region.x).toBeCloseTo(8 / 100);
        expect(region.y).toBeCloseTo(8 / 60);
        expect(region.width).toBeCloseTo(24 / 100);
        expect(region.height).toBeCloseTo(24 / 60);
    });

    it("사진 밖으로 나가지 않는다", () => {
        const edge = findCandidates(
            withRects(100, 60, [
                [0, 0, 20, 20],
                [80, 40, 20, 20],
            ]),
            { minShare: 0.001 },
        );
        for (const candidate of edge.candidates) {
            const region = regionOf(edge, candidate, 0.5);
            expect(region.x).toBeGreaterThanOrEqual(0);
            expect(region.y).toBeGreaterThanOrEqual(0);
            expect(region.x + region.width).toBeLessThanOrEqual(1 + 1e-9);
            expect(region.y + region.height).toBeLessThanOrEqual(1 + 1e-9);
        }
    });
});

describe("후보 하나만 잘라 늘린 마스크(regionMask)", () => {
    const found = findCandidates(
        withRects(100, 60, [
            [10, 10, 20, 20],
            [60, 30, 20, 20],
        ]),
        { minShare: 0.001 },
    );

    it("고른 후보의 안쪽은 1, 바깥과 다른 후보는 0", () => {
        const [first, second] = found.candidates;
        const region = regionOf(found, first, 0.2);
        const mask = regionMask(found, first.id, region, 120, 120);
        // 가운데는 물건, 모서리(여백)는 배경
        expect(mask.data[60 * 120 + 60]).toBe(1);
        expect(mask.data[0]).toBe(0);
        // 다른 후보를 고르면 같은 자리가 비어 있다
        expect(regionMask(found, second.id, region, 120, 120).data[60 * 120 + 60]).toBe(0);
    });

    it("거친 칸의 계단을 부드럽게 한다 — 가장자리에 0과 1 사이 값이 생긴다", () => {
        const [first] = found.candidates;
        const mask = regionMask(found, first.id, regionOf(found, first, 0.2), 480, 480);
        expect(mask.data.some((value) => value > 0.05 && value < 0.95)).toBe(true);
    });

    it("늘려도 물건이 차지하는 비율이 그대로다", () => {
        const [first] = found.candidates;
        const region = regionOf(found, first, 0.2);
        const share = (mask: Mask) => mask.data.filter((value) => value >= 0.5).length / mask.data.length;
        expect(share(regionMask(found, first.id, region, 240, 240))).toBeCloseTo(
            share(regionMask(found, first.id, region, 60, 60)),
            1,
        );
    });
});

describe("마스크 겹침(overlapRatio)", () => {
    it("같으면 1, 아예 다르면 0, 반만 겹치면 그 사이", () => {
        const a = withRects(10, 10, [[0, 0, 5, 10]]);
        expect(overlapRatio(a, a)).toBe(1);
        expect(overlapRatio(a, withRects(10, 10, [[5, 0, 5, 10]]))).toBe(0);
        // 5x10 과 7x10 이 5 열만 겹친다 → 교집합 5 / 합집합 7 열
        expect(overlapRatio(a, withRects(10, 10, [[0, 0, 7, 10]]))).toBeCloseTo(5 / 7);
    });

    it("둘 다 비었으면 0 이고, 크기가 다르면 던진다", () => {
        expect(overlapRatio(createMask(4, 4), createMask(4, 4))).toBe(0);
        expect(() => overlapRatio(createMask(4, 4), createMask(5, 4))).toThrow();
    });
});
