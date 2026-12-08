import { describe, expect, it } from "vitest";

import { createMask, maskBox, type Mask } from "./mask";
import {
    boxMean,
    expandBox,
    fillSmallHoles,
    guidedRefine,
    deepestPoint,
    keepNearComponents,
    pasteMask,
} from "./refine";

/** 사각형(x0..x1, y0..y1 포함)을 1 로 칠한 마스크 */
function rects(width: number, height: number, ...boxes: [number, number, number, number][]): Mask {
    const mask = createMask(width, height);
    for (const [x0, y0, x1, y1] of boxes) {
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mask.data[y * width + x] = 1;
    }
    return mask;
}

const on = (mask: Mask, x: number, y: number) => mask.data[y * mask.width + x] >= 0.5;

describe("expandBox", () => {
    it("사방으로 넓히되 사진 밖으로 나가지 않는다", () => {
        expect(expandBox({ x: 40, y: 40, width: 20, height: 20 }, 0.5, 100, 100)).toEqual({
            x: 30,
            y: 30,
            width: 40,
            height: 40,
        });
        expect(expandBox({ x: 2, y: 2, width: 90, height: 90 }, 0.5, 100, 100)).toEqual({
            x: 0,
            y: 0,
            width: 100,
            height: 100,
        });
    });
});

describe("pasteMask", () => {
    it("부분을 본 결과를 제자리에 넣고 그 밖은 0 으로 둔다", () => {
        const patch = rects(4, 4, [1, 1, 2, 2]);
        const pasted = pasteMask(patch, { x: 10, y: 5, width: 4, height: 4 }, 20, 12);

        expect(pasted.width).toBe(20);
        expect(on(pasted, 11, 6)).toBe(true);
        expect(on(pasted, 12, 7)).toBe(true);
        expect(on(pasted, 10, 5)).toBe(false);
        expect(on(pasted, 0, 0)).toBe(false);
        expect(maskBox(pasted)).toEqual({ x: 11, y: 6, width: 2, height: 2 });
    });

    it("부분의 크기가 상자와 다르면(정사각형으로 나온 모델 결과) 상자 크기로 늘린다", () => {
        const patch = rects(2, 2, [0, 0, 1, 1]); // 통째로 물건
        const pasted = pasteMask(patch, { x: 3, y: 2, width: 6, height: 4 }, 12, 8);

        expect(maskBox(pasted)).toEqual({ x: 3, y: 2, width: 6, height: 4 });
    });
});

describe("keepNearComponents", () => {
    const base = () => rects(80, 40, [5, 5, 34, 34]); // 큰 덩어리 30×30

    it("큰 덩어리 가까이 있는 작은 조각(체인)은 남긴다", () => {
        const mask = base();
        for (let x = 38; x <= 41; x++) for (let y = 18; y <= 21; y++) mask.data[y * 80 + x] = 1; // 3px 떨어진 4×4
        const kept = keepNearComponents(mask);

        expect(on(kept, 39, 19)).toBe(true);
        expect(on(kept, 20, 20)).toBe(true);
    });

    it("멀리 떨어진 작은 부스러기는 버린다", () => {
        const mask = base();
        for (let x = 70; x <= 73; x++) for (let y = 30; y <= 33; y++) mask.data[y * 80 + x] = 1;
        const kept = keepNearComponents(mask);

        expect(on(kept, 71, 31)).toBe(false);
        expect(on(kept, 20, 20)).toBe(true);
    });

    it("큰 덩어리에 견줄 만한 두 번째 덩어리(같이 찍힌 물건)는 멀어도 남긴다", () => {
        const mask = rects(100, 40, [2, 5, 31, 34], [60, 5, 89, 34]);
        const kept = keepNearComponents(mask);

        expect(on(kept, 15, 20)).toBe(true);
        expect(on(kept, 75, 20)).toBe(true);
    });

    it("물건이 하나도 없으면 빈 마스크를 돌려준다", () => {
        const kept = keepNearComponents(createMask(10, 10));
        expect(maskBox(kept)).toBeNull();
    });

    it("남기는 곳의 부드러운 가장자리는 그대로 둔다", () => {
        const mask = base();
        mask.data[20 * 80 + 36] = 0.3; // 가장자리 바깥의 옅은 값
        const kept = keepNearComponents(mask);

        expect(kept.data[20 * 80 + 36]).toBeCloseTo(0.3);
    });
});

describe("fillSmallHoles", () => {
    it("물건 안에 갇힌 작은 구멍은 메운다", () => {
        const mask = rects(40, 40, [5, 5, 34, 34]);
        mask.data[20 * 40 + 20] = 0; // 1화소 구멍
        mask.data[20 * 40 + 21] = 0;

        const filled = fillSmallHoles(mask);

        expect(on(filled, 20, 20)).toBe(true);
        expect(on(filled, 21, 20)).toBe(true);
    });

    it("구멍이 크면(키링 고리 안쪽) 그대로 둔다", () => {
        const mask = rects(40, 40, [5, 5, 34, 34]);
        for (let y = 12; y <= 27; y++) for (let x = 12; x <= 27; x++) mask.data[y * 40 + x] = 0; // 16×16 = 물건의 약 28%

        const filled = fillSmallHoles(mask);

        expect(on(filled, 20, 20)).toBe(false);
    });

    it("사진 가장자리와 이어진 배경은 작아도 메우지 않는다", () => {
        const mask = rects(40, 40, [0, 0, 39, 39]);
        mask.data[0] = 0; // 모서리의 1화소 — 바깥과 이어져 있다

        expect(on(fillSmallHoles(mask), 0, 0)).toBe(false);
    });

    it("메운 결과는 새 마스크이고 원본은 그대로다", () => {
        const mask = rects(40, 40, [5, 5, 34, 34]);
        mask.data[20 * 40 + 20] = 0;
        fillSmallHoles(mask);

        expect(on(mask, 20, 20)).toBe(false);
    });
});

describe("boxMean", () => {
    it("반지름 안의 평균을 구하고, 가장자리에서는 사진 안의 화소만 센다", () => {
        const values = Float32Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9]); // 3×3
        const mean = boxMean(values, 3, 3, 1);

        expect(mean[4]).toBeCloseTo(5); // 가운데: 전체 평균
        expect(mean[0]).toBeCloseTo((1 + 2 + 4 + 5) / 4); // 모서리: 2×2
    });
});

describe("guidedRefine", () => {
    /** 가로로 x >= edge 인 곳이 밝은 사진(RGBA) */
    function photo(width: number, height: number, edge: number): Uint8ClampedArray {
        const rgba = new Uint8ClampedArray(width * height * 4);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const value = x >= edge ? 230 : 20;
                rgba.set([value, value, value, 255], (y * width + x) * 4);
            }
        }
        return rgba;
    }

    /** x 가 `from`~`to` 에서 0→1 로 천천히 오르는 흐릿한 마스크 */
    function ramp(width: number, height: number, from: number, to: number): Mask {
        const mask = createMask(width, height);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++)
                mask.data[y * width + x] = Math.min(1, Math.max(0, (x - from) / (to - from)));
        }
        return mask;
    }

    it("흐릿한 경계가 사진의 실제 윤곽(밝기가 바뀌는 곳)에서 꺾이도록 달라붙는다", () => {
        // 사진의 윤곽은 x=30. 마스크는 x=22~38 에서 천천히 오른다(한 칸에 0.06씩, 윤곽이 어긋나 있다)
        const soft = ramp(60, 20, 22, 38);
        const refined = guidedRefine(soft, photo(60, 20, 30), 8);

        const before = (x: number) => soft.data[10 * 60 + x];
        const after = (x: number) => refined.data[10 * 60 + x];
        // 윤곽을 사이에 둔 두 칸의 차이가 커진다 — 경계가 윤곽에 모였다
        expect(before(30) - before(29)).toBeLessThan(0.1);
        expect(after(30) - after(29)).toBeGreaterThan(0.4);
        // 윤곽 왼쪽(배경)은 더 옅게, 오른쪽(물건)은 더 짙게
        expect(after(28)).toBeLessThan(before(28));
        expect(after(32)).toBeGreaterThan(before(32));
    });

    it("경계에서 먼 곳은 건드리지 않는다", () => {
        const soft = ramp(60, 20, 22, 38);
        const refined = guidedRefine(soft, photo(60, 20, 30), 4);

        expect(refined.data[10 * 60 + 2]).toBe(soft.data[10 * 60 + 2]);
        expect(refined.data[10 * 60 + 57]).toBe(soft.data[10 * 60 + 57]);
    });

    it("값은 늘 0~1 이다", () => {
        const refined = guidedRefine(ramp(60, 20, 22, 38), photo(60, 20, 30), 8);
        for (const value of refined.data) {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
        }
    });
});

describe("deepestPoint", () => {
    it("네모 물건이면 한가운데 점을 정규화 좌표로 돌려준다", () => {
        const point = deepestPoint(rects(100, 50, [20, 10, 59, 39]))!; // 가운데 (40, 25)

        expect(point.x).toBeCloseTo(0.4, 1);
        expect(point.y).toBeCloseTo(0.5, 1);
    });

    it("두꺼운 몸통과 가는 줄이 있으면 몸통 안쪽을 고른다 — 무게중심이 줄 위에 떨어지는 경우", () => {
        // 몸통 둘(각 20×20)이 가는 줄(높이 2)로 이어져 있다. 무게중심은 줄 위(가운데)에 있다
        const mask = rects(100, 40, [5, 10, 24, 29], [75, 10, 94, 29], [25, 19, 74, 20]);
        const point = deepestPoint(mask)!;
        const x = Math.floor(point.x * 100);

        expect(x < 25 || x > 74).toBe(true); // 줄(25~74)이 아니라 몸통 쪽
    });

    it("사진 가장자리에 닿은 물건은 가장자리 쪽을 피해 안쪽을 고른다", () => {
        const mask = rects(40, 40, [0, 0, 39, 39]); // 사진 전체가 물건
        const point = deepestPoint(mask)!;

        expect(point.x).toBeGreaterThan(0.35);
        expect(point.x).toBeLessThan(0.65);
        expect(point.y).toBeGreaterThan(0.35);
        expect(point.y).toBeLessThan(0.65);
    });

    it("물건이 없으면 null", () => {
        expect(deepestPoint(createMask(10, 10))).toBeNull();
    });
});
