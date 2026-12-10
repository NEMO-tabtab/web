import { describe, expect, it } from "vitest";

import { coverage, createMask, maskAt, type Mask } from "@/lib/cutout/mask";

import { bySize, isBackground, liftMask, nextShape, pickLift, placeSticker } from "./lift";

/** 100×100 마스크에 사각형들을 채운다. [x, y, 너비, 높이] */
function maskWith(...boxes: [number, number, number, number][]): Mask {
    const mask = createMask(100, 100);
    for (const [x, y, w, h] of boxes) {
        for (let row = y; row < y + h; row++) mask.data.fill(1, row * 100 + x, row * 100 + x + w);
    }
    return mask;
}

describe("떠오를 모양", () => {
    it("누른 곳이 든 덩어리만 남긴다", () => {
        const mask = liftMask(maskWith([10, 10, 20, 20], [60, 60, 30, 30]), { x: 0.2, y: 0.2 });
        expect(mask).not.toBeNull();
        expect(maskAt(mask!, 0.2, 0.2)).toBeGreaterThan(0.5);
        expect(maskAt(mask!, 0.75, 0.75)).toBe(0);
    });

    it("거의 잡히지 않으면 물건이 없는 것으로 본다", () => {
        expect(liftMask(maskWith([50, 50, 3, 3]), { x: 0.51, y: 0.51 })).toBeNull();
    });

    it("사진을 거의 통째로 잡으면 물건이 아닌 것으로 본다", () => {
        expect(liftMask(maskWith([0, 0, 100, 97]), { x: 0.5, y: 0.5 })).toBeNull();
    });

    it("가장자리 세 곳에 닿는 바탕은 떠올리지 않는다", () => {
        const desk = maskWith([0, 60, 100, 40]);
        expect(isBackground(desk)).toBe(true);
        expect(liftMask(desk, { x: 0.5, y: 0.8 })).toBeNull();
        // 두 곳에만 닿는 큰 물건은 물건이다
        expect(isBackground(maskWith([0, 50, 60, 50]))).toBe(false);
    });

    it("물건 안의 작은 구멍을 메운다", () => {
        const mask = maskWith([20, 20, 40, 40]);
        mask.data[40 * 100 + 40] = 0;
        expect(maskAt(liftMask(mask, { x: 0.25, y: 0.25 })!, 0.4, 0.4)).toBeGreaterThan(0.5);
    });
});

describe("꾹 눌렀을 때 고르는 모양", () => {
    const part = maskWith([40, 40, 10, 10]);
    const whole = maskWith([30, 30, 40, 40]);
    const background = maskWith([0, 0, 100, 90]);
    const spot = { x: 0.45, y: 0.45 };

    it("확신이 조금 낮아도 부분보다 물건 전체를 고른다", () => {
        // 시험 사진의 키링: 안의 그림 0.87, 키링 전체 0.84
        expect(pickLift([part, part, whole], [0.7, 0.87, 0.84], spot)?.index).toBe(2);
    });

    it("가장 큰 것이 바탕이면 그다음 큰 것을 고른다", () => {
        expect(pickLift([part, part, whole, background], [0.9, 0.96, 0.88, 0.95], spot)?.index).toBe(2);
    });

    it("모두 바탕이면 찾지 못한 것이다", () => {
        expect(pickLift([background, background, background], [0.98, 0.94, 1], spot)).toBeNull();
    });
});

describe("더 작게·더 크게", () => {
    // 모델이 낸 순서는 뒤섞여 있다: 큰 것, 작은 것, 작은 것과 거의 같은 것, 중간
    const candidates = [
        maskWith([10, 10, 60, 60]),
        maskWith([10, 10, 20, 20]),
        maskWith([10, 10, 20, 21]),
        maskWith([10, 10, 40, 40]),
    ];
    const spot = { x: 0.15, y: 0.15 };

    it("넓이가 작은 것부터 줄 세운다", () => {
        expect(bySize(candidates)).toEqual([1, 2, 3, 0]);
    });

    it("더 크게는 눈에 띄게 다른 다음 모양으로 간다", () => {
        const next = nextShape(candidates, bySize(candidates), 1, 1, spot);
        expect(next?.index).toBe(3);
        expect(coverage(next!.mask)).toBeGreaterThan(coverage(candidates[1]));
    });

    it("끝이면 null", () => {
        expect(nextShape(candidates, bySize(candidates), 0, 1, spot)).toBeNull();
        expect(nextShape(candidates, bySize(candidates), 1, -1, spot)).toBeNull();
    });
});

describe("스티커 놓을 자리", () => {
    it("물건의 사각형에서 테두리 여백만큼 바깥에 놓는다", () => {
        const place = placeSticker(
            { x: 100, y: 50, width: 200, height: 100 },
            { width: 220, height: 120 },
            { width: 1000, height: 500 },
        );
        expect(place).toEqual({ left: 0.09, top: 0.08, width: 0.22, height: 0.24 });
    });
});
