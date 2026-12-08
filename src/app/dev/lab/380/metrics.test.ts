import { describe, expect, it } from "vitest";

import { createMask, type Mask } from "@/lib/cutout/mask";

import { boundaryF, boundaryOf, iou } from "./metrics";

function square(width: number, height: number, x0: number, y0: number, x1: number, y1: number): Mask {
    const mask = createMask(width, height);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mask.data[y * width + x] = 1;
    return mask;
}

describe("iou", () => {
    it("같으면 1, 겹치지 않으면 0", () => {
        const a = square(20, 20, 2, 2, 11, 11);
        expect(iou(a, a)).toBe(1);
        expect(iou(a, square(20, 20, 14, 14, 18, 18))).toBe(0);
    });

    it("겹친 넓이 ÷ 합친 넓이", () => {
        // 10×10 둘이 5칸 어긋남: 겹침 5×10=50, 합침 150
        expect(iou(square(30, 20, 0, 0, 9, 9), square(30, 20, 5, 0, 14, 9))).toBeCloseTo(50 / 150);
    });

    it("둘 다 비었으면 1, 한쪽만 비었으면 0", () => {
        expect(iou(createMask(5, 5), createMask(5, 5))).toBe(1);
        expect(iou(createMask(5, 5), square(5, 5, 1, 1, 2, 2))).toBe(0);
    });

    it("정답이 다른 크기(저장된 512px 등)면 예측 크기로 맞춘다", () => {
        const predicted = square(40, 40, 10, 10, 29, 29);
        const truth = square(20, 20, 5, 5, 14, 14); // 절반 크기에서 같은 모양
        expect(iou(predicted, truth)).toBeGreaterThan(0.95);
    });
});

describe("boundaryOf", () => {
    it("물건의 가장자리 화소만 남기고, 사진 끝에 닿은 쪽도 가장자리로 센다", () => {
        const edge = boundaryOf(square(10, 10, 0, 0, 5, 5));

        expect(edge.data[2 * 10 + 2]).toBe(0); // 안쪽
        expect(edge.data[2 * 10 + 5]).toBe(1); // 오른쪽 가장자리
        expect(edge.data[0]).toBe(1); // 사진 끝에 닿은 모서리
    });
});

describe("boundaryF", () => {
    it("같으면 1", () => {
        const a = square(30, 30, 5, 5, 24, 24);
        expect(boundaryF(a, a)).toBe(1);
    });

    it("가장자리가 허용 거리 안에서 어긋나면 높고, 크게 어긋나면 낮다", () => {
        const truth = square(40, 40, 8, 8, 31, 31);
        const near = square(40, 40, 9, 9, 32, 32); // 1화소 어긋남
        const far = square(40, 40, 14, 14, 37, 37); // 6화소 어긋남

        expect(boundaryF(near, truth, 2)).toBeGreaterThan(0.95);
        expect(boundaryF(far, truth, 2)).toBeLessThan(0.3);
    });

    it("IoU 가 높아도 가장자리가 거칠면 F 는 낮다", () => {
        const truth = square(60, 60, 10, 10, 49, 49);
        const rough = square(60, 60, 10, 10, 49, 49);
        for (let x = 10; x <= 49; x += 2) rough.data[10 * 60 + x] = 0; // 윗변이 톱니 모양
        for (let x = 11; x <= 49; x += 2) rough.data[11 * 60 + x] = 0;

        expect(iou(rough, truth)).toBeGreaterThan(0.97);
        expect(boundaryF(rough, truth, 0)).toBeLessThan(iou(rough, truth));
    });

    it("둘 다 비었으면 1, 한쪽만 비었으면 0", () => {
        expect(boundaryF(createMask(5, 5), createMask(5, 5))).toBe(1);
        expect(boundaryF(createMask(8, 8), square(8, 8, 1, 1, 5, 5))).toBe(0);
    });
});
