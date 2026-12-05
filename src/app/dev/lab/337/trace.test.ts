import { describe, expect, it } from "vitest";

import { findHoleCenter, pointInPolygon, signedArea, simplifyClosed, smoothClosed, traceOutline } from "./trace";

/** 지름 `size` 칸의 동그라미를 `grid` 칸 정사각형 안에 그린 마스크 */
function disc(grid: number, radius: number, cx = grid / 2, cy = grid / 2): Uint8Array {
    const mask = new Uint8Array(grid * grid);
    for (let y = 0; y < grid; y++) {
        for (let x = 0; x < grid; x++) {
            if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= radius) mask[y * grid + x] = 1;
        }
    }
    return mask;
}

describe("윤곽 따기(#337)", () => {
    it("동그라미의 윤곽은 닫힌 곡선이고 0~1 안에 들어온다", () => {
        const outline = traceOutline(disc(64, 24), 64, 64);
        expect(outline).not.toBeNull();
        expect(outline!.length).toBeGreaterThan(12);
        for (const p of outline!) {
            expect(p.x).toBeGreaterThanOrEqual(0);
            expect(p.x).toBeLessThanOrEqual(1);
            expect(p.y).toBeGreaterThanOrEqual(0);
            expect(p.y).toBeLessThanOrEqual(1);
        }
        // 넓이가 반지름 24칸 동그라미(π·24²/64²)와 크게 다르지 않다
        const expected = (Math.PI * 24 * 24) / (64 * 64);
        expect(Math.abs(signedArea(outline!))).toBeGreaterThan(expected * 0.93);
        expect(Math.abs(signedArea(outline!))).toBeLessThan(expected * 1.07);
    });

    it("위쪽이 y가 큰 쪽이다", () => {
        // 위쪽(이미지의 첫 줄들)에만 모양이 있으면 윤곽의 y는 1에 가깝다
        const mask = new Uint8Array(16 * 16);
        for (let y = 0; y < 4; y++) for (let x = 4; x < 12; x++) mask[y * 16 + x] = 1;
        const outline = traceOutline(mask, 16, 16)!;
        expect(Math.min(...outline.map((p) => p.y))).toBeGreaterThan(0.7);
    });

    it("모양이 두 개면 더 넓은 쪽을 딴다", () => {
        const grid = 64;
        const mask = disc(grid, 14, 16, 32);
        const small = disc(grid, 5, 52, 32);
        for (let i = 0; i < mask.length; i++) mask[i] = mask[i] | small[i];
        const outline = traceOutline(mask, grid, grid)!;
        const xs = outline.map((p) => p.x);
        expect(Math.max(...xs)).toBeLessThan(0.5);
    });

    it("모양이 없으면 null", () => {
        expect(traceOutline(new Uint8Array(64), 8, 8)).toBeNull();
    });

    it("단순하게 만들면 점이 줄고, 깎으면 점이 늘어난다", () => {
        const square = [
            { x: 0, y: 0 },
            { x: 5, y: 0 },
            { x: 10, y: 0 },
            { x: 10, y: 5 },
            { x: 10, y: 10 },
            { x: 5, y: 10 },
            { x: 0, y: 10 },
            { x: 0, y: 5 },
        ];
        expect(simplifyClosed(square, 0.1).length).toBe(4);
        expect(smoothClosed(square, 1).length).toBe(square.length * 2);
    });

    it("고리 구멍은 윤곽 안쪽에 놓인다", () => {
        const outline = traceOutline(disc(128, 50), 128, 128)!;
        const hole = findHoleCenter(outline, 0.03, 0.012);
        expect(hole).not.toBeNull();
        expect(pointInPolygon(hole!, outline)).toBe(true);
        // 위쪽 절반에 있다
        expect(hole!.y).toBeGreaterThan(0.5);
    });

    it("구멍이 들어갈 자리가 없으면 null", () => {
        const thin = disc(64, 3);
        const outline = traceOutline(thin, 64, 64)!;
        expect(findHoleCenter(outline, 0.03, 0.012)).toBeNull();
    });
});
