import { describe, expect, it } from "vitest";

import { isUsableLasso, lassoMask, perimeter, polygonMask } from "./lasso";
import { coverage, type Mask } from "./mask";

const toRows = (mask: Mask): string[] =>
    Array.from({ length: mask.height }, (_, y) =>
        Array.from({ length: mask.width }, (_, x) => (mask.data[y * mask.width + x] >= 0.5 ? "#" : ".")).join(""),
    );

const square = [
    { x: 0.25, y: 0.25 },
    { x: 0.75, y: 0.25 },
    { x: 0.75, y: 0.75 },
    { x: 0.25, y: 0.75 },
];

describe("polygonMask — 손으로 따라 그린 둘레", () => {
    it("네모를 그리면 그 안이 찬다", () => {
        expect(toRows(polygonMask(square, 8, 8))).toEqual([
            "........",
            "........",
            "..####..",
            "..####..",
            "..####..",
            "..####..",
            "........",
            "........",
        ]);
    });

    it("닫지 않은 선도 처음 점으로 이어 닫는다 — 세모의 넓이가 맞는다", () => {
        const triangle = [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 0, y: 1 },
        ];
        expect(coverage(polygonMask(triangle, 100, 100))).toBeCloseTo(0.5, 1);
    });

    it("점이 셋보다 적으면 아무것도 칠하지 않는다", () => {
        expect(coverage(polygonMask(square.slice(0, 2), 4, 4))).toBe(0);
    });
});

describe("쓸 만한 둘레", () => {
    it("둘레 길이는 닫는 선까지 센다", () => {
        expect(perimeter(square)).toBeCloseTo(2, 5);
        expect(perimeter([{ x: 0, y: 0 }])).toBe(0);
    });

    it("너무 짧게 스친 선은 둘레로 보지 않는다", () => {
        const tiny = [
            { x: 0.5, y: 0.5 },
            { x: 0.51, y: 0.5 },
            { x: 0.51, y: 0.51 },
        ];
        expect(isUsableLasso(tiny)).toBe(false);
        expect(isUsableLasso(square)).toBe(true);
        expect(isUsableLasso(square.slice(0, 2))).toBe(false);
    });

    it("lassoMask 는 가장자리만 부드럽게 하고 안쪽은 꽉 찬다", () => {
        const mask = lassoMask(square, 20, 20);
        expect(mask.data[10 * 20 + 10]).toBe(1);
        expect(mask.data[0]).toBe(0);
        const edge = mask.data[5 * 20 + 5];
        expect(edge).toBeGreaterThan(0);
        expect(edge).toBeLessThan(1);
    });
});
