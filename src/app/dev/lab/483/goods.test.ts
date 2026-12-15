import { describe, expect, it } from "vitest";

import { createMask, type Mask } from "@/lib/cutout/mask";

import {
    DEFAULTS,
    WORK_EDGE,
    addCandidate,
    candidateAt,
    erode,
    findCandidates,
    fitMask,
    maskOfCandidate,
    readingOrder,
    removeCandidate,
} from "@/lib/cutout/goods";
import { SCENES, SCENE_HEIGHT, SCENE_WIDTH, autoCount, sceneById, sceneMask, type Shape } from "./sample";

/** 사각형을 1로 채운 마스크 */
function withRects(width: number, height: number, rects: [number, number, number, number][]): Mask {
    const mask = createMask(width, height);
    for (const [x, y, w, h] of rects) {
        for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) mask.data[py * width + px] = 1;
    }
    return mask;
}

describe("findCandidates", () => {
    it("떨어져 있는 덩어리를 하나씩 센다", () => {
        const mask = withRects(100, 60, [
            [5, 5, 20, 20],
            [40, 5, 20, 20],
            [75, 5, 20, 20],
        ]);
        const found = findCandidates(mask);
        expect(found.candidates).toHaveLength(3);
        expect(found.candidates.map((c) => c.id)).toEqual([1, 2, 3]);
    });

    it("읽는 순서로 번호를 매긴다 — 위에서 아래로, 같은 줄은 왼쪽에서 오른쪽으로", () => {
        const mask = withRects(100, 80, [
            [60, 45, 20, 20], // 아래 줄 오른쪽
            [10, 5, 20, 20], // 위 줄 왼쪽
            [55, 8, 20, 20], // 위 줄 오른쪽 (조금 아래)
            [10, 45, 20, 20], // 아래 줄 왼쪽
        ]);
        const found = findCandidates(mask);
        const centers = found.candidates.map((c) => [Math.round(c.center.x * 100), Math.round(c.center.y * 80)]);
        expect(centers).toEqual([
            [20, 15],
            [65, 18],
            [20, 55],
            [70, 55],
        ]);
    });

    it("먼지처럼 작은 덩어리는 버린다", () => {
        const mask = withRects(200, 150, [
            [10, 10, 60, 60],
            [150, 100, 2, 2],
        ]);
        expect(findCandidates(mask).candidates).toHaveLength(1);
    });

    it("가장 큰 덩어리에 비해 너무 작은 것도 버린다", () => {
        const mask = withRects(200, 150, [
            [10, 10, 100, 100],
            [150, 20, 12, 12],
        ]);
        // 12×12 는 사진의 0.5% 로 minShare 는 넘지만 가장 큰 것의 1.4% 라 relShare 아래다
        expect(findCandidates(mask).candidates).toHaveLength(1);
        expect(findCandidates(mask, { relShare: 0.01 }).candidates).toHaveLength(2);
    });

    it("물건이 없으면 후보가 없다", () => {
        const found = findCandidates(createMask(50, 50));
        expect(found.candidates).toEqual([]);
        expect(found.labels.every((label) => label === 0)).toBe(true);
    });

    it("너무 많이 찾으면 큰 것부터 maxCount 개만 남긴다", () => {
        const rects: [number, number, number, number][] = [];
        for (let i = 0; i < 8; i++) rects.push([5 + i * 24, 10, 10 + i, 10 + i]);
        const mask = withRects(210, 60, rects);
        const found = findCandidates(mask, { maxCount: 3, minShare: 0, relShare: 0 });
        expect(found.candidates).toHaveLength(3);
        expect(Math.min(...found.candidates.map((c) => c.area))).toBeGreaterThanOrEqual(13 * 13);
    });

    it("임계값을 올리면 흐린 부분이 빠진다", () => {
        const mask = withRects(100, 60, [[10, 10, 30, 30]]);
        // 가운데는 진하고 둘레는 흐린 물건
        for (let y = 10; y < 40; y++)
            for (let x = 10; x < 40; x++) mask.data[y * 100 + x] = x < 15 || x >= 35 ? 0.6 : 1;
        const loose = findCandidates(mask, { threshold: 0.5 }).candidates[0];
        const tight = findCandidates(mask, { threshold: 0.8 }).candidates[0];
        expect(tight.area).toBeLessThan(loose.area);
    });

    it("사진 가장자리에 닿은 덩어리를 알려 준다", () => {
        const mask = withRects(100, 60, [
            [0, 10, 25, 25],
            [50, 20, 20, 20],
        ]);
        const [left, middle] = findCandidates(mask).candidates;
        expect(left.atEdge).toBe(true);
        expect(middle.atEdge).toBe(false);
    });

    it("큰 마스크는 긴 변이 WORK_EDGE 로 줄어든 크기에서 센다", () => {
        const big = withRects(1000, 500, [[100, 100, 300, 300]]);
        const found = findCandidates(big);
        expect(Math.max(found.width, found.height)).toBe(WORK_EDGE);
        expect(found.candidates).toHaveLength(1);
        expect(fitMask(big).width).toBe(WORK_EDGE);
    });

    it("기본값이 쓸 만한 범위다", () => {
        expect(DEFAULTS.threshold).toBeGreaterThan(0);
        expect(DEFAULTS.threshold).toBeLessThan(1);
        expect(DEFAULTS.minShare).toBeLessThan(0.05);
    });
});

describe("나누기 세기", () => {
    const touch = sceneById("touch");
    const mask = sceneMask(touch, 400, 300);

    it("붙어 있는 두 개는 나누지 않으면 하나로 센다", () => {
        expect(findCandidates(mask, { split: 0 }).candidates).toHaveLength(1);
    });

    it("나누기를 올리면 좁은 목이 끊겨 둘이 된다", () => {
        const found = findCandidates(mask, { split: 24 });
        expect(found.candidates).toHaveLength(2);
        const [left, right] = found.candidates;
        expect(left.center.x).toBeLessThan(right.center.x);
        // 둘 다 비슷한 크기로 나뉜다
        expect(Math.abs(left.area - right.area) / Math.max(left.area, right.area)).toBeLessThan(0.15);
    });

    it("나눈 뒤에도 물건 화소가 사라지지 않는다 — 깎은 만큼 다시 채워진다", () => {
        const before = findCandidates(mask, { split: 0 }).candidates[0].area;
        const after = findCandidates(mask, { split: 24 }).candidates.reduce((sum, c) => sum + c.area, 0);
        expect(after).toBe(before);
    });

    it("너무 세게 깎아도 얇은 물건이 사라지지 않고 하나로 남는다", () => {
        const thin = withRects(100, 60, [[10, 25, 80, 6]]);
        expect(findCandidates(thin, { split: 8 }).candidates).toHaveLength(1);
    });

    it("겹쳐 있는 것은 어느 세기로도 하나다(한계)", () => {
        const overlap = sceneMask(sceneById("overlap"), 400, 300);
        expect(findCandidates(overlap, { split: 0 }).candidates).toHaveLength(1);
        expect(findCandidates(overlap, { split: 6 }).candidates).toHaveLength(1);
    });
});

describe("erode", () => {
    it("물건 가장자리에서 radius 만큼 깎는다", () => {
        const bits = new Uint8Array(20 * 20);
        for (let y = 5; y < 15; y++) for (let x = 5; x < 15; x++) bits[y * 20 + x] = 1;
        const out = erode(bits, 20, 20, 2);
        const count = out.reduce((sum, v) => sum + v, 0);
        expect(count).toBeLessThan(100);
        expect(out[10 * 20 + 10]).toBe(1);
        expect(out[5 * 20 + 5]).toBe(0);
    });
});

describe("maskOfCandidate", () => {
    it("고른 후보의 화소만 1이다", () => {
        const mask = withRects(100, 60, [
            [5, 5, 20, 20],
            [60, 5, 20, 20],
        ]);
        const found = findCandidates(mask);
        const second = maskOfCandidate(found, 2);
        const total = second.data.reduce((sum, v) => sum + v, 0);
        expect(total).toBe(found.candidates[1].area);
    });
});

describe("readingOrder", () => {
    it("항목이 하나이거나 없어도 안전하다", () => {
        expect(readingOrder([], 100)).toEqual([]);
        const one = { box: { x: 0, y: 0, width: 10, height: 10 }, center: { x: 0.1, y: 0.1 } };
        expect(readingOrder([one], 100)).toEqual([one]);
    });
});

describe("견본 장면", () => {
    it("나누기를 알맞게 켜면 장면마다 처음 찾을 때 나와야 하는 수로 나뉜다", () => {
        const split: Record<string, number> = { touch: 24 };
        for (const scene of SCENES) {
            const found = findCandidates(sceneMask(scene, 400, 300), { split: split[scene.id] ?? 0 });
            expect(found.candidates, scene.id).toHaveLength(autoCount(scene));
        }
    });

    it("물건 수가 열 개를 넘어도 모두 찾는다 — 여섯 개는 예시일 뿐이다", () => {
        const many = sceneById("many");
        expect(many.expected).toBeGreaterThan(10);
        const found = findCandidates(sceneMask(many, 400, 300));
        expect(found.candidates).toHaveLength(many.expected);
        expect(DEFAULTS.maxCount).toBeGreaterThan(many.expected);
    });

    it("여섯 개 장면의 먼지는 걸러진다", () => {
        const six = sceneById("six");
        const found = findCandidates(sceneMask(six, 400, 300), { minShare: 0, relShare: 0 });
        expect(found.candidates.length).toBe(7);
        expect(findCandidates(sceneMask(six, 400, 300)).candidates).toHaveLength(6);
    });

    it("모르는 장면은 첫 장면으로 돌아간다", () => {
        expect(sceneById("없음")).toBe(SCENES[0]);
    });
});

describe("꾹 눌러 고치기", () => {
    const missed = sceneById("missed");
    const mask = sceneMask(missed, 400, 300);
    /** 잘못 찾은 회색 조각의 한가운데(장면 좌표) */
    const PIECE = { x: 3.725 / SCENE_WIDTH, y: 1.52 / SCENE_HEIGHT };

    /** 장면의 도형 하나가 차지한 곳을 마스크 크기로 — 꾹 눌러 찾기가 돌려줄 모양을 흉내 낸다 */
    const shapeMask = (shape: Shape, width: number, height: number) => {
        const out = createMask(width, height);
        for (let py = 0; py < height; py++) {
            for (let px = 0; px < width; px++) {
                const x = ((px + 0.5) / width) * SCENE_WIDTH;
                const y = ((py + 0.5) / height) * SCENE_HEIGHT;
                const hit =
                    shape.kind === "ellipse"
                        ? ((x - shape.x) / shape.rx) ** 2 + ((y - shape.y) / shape.ry) ** 2 <= 1
                        : x >= shape.x && x <= shape.x + shape.w && y >= shape.y && y <= shape.y + shape.h;
                if (hit) out.data[py * width + px] = 1;
            }
        }
        return out;
    };

    it("처음에는 둘을 못 찾고 조각 하나를 잘못 찾는다", () => {
        expect(findCandidates(mask).candidates).toHaveLength(autoCount(missed));
        expect(autoCount(missed)).toBe(missed.expected - 2 + 1);
    });

    it("candidateAt 은 누른 자리의 후보를, 빈 곳이면 null 을 돌려준다", () => {
        const found = findCandidates(mask);
        const hit = candidateAt(found, PIECE);
        expect(hit).not.toBeNull();
        expect(hit!.area).toBeGreaterThan(0);
        // 못 찾은 물건의 자리(두 번째 도형: 가로 1.5, 세로 0.75)
        expect(candidateAt(found, { x: 1.5 / SCENE_WIDTH, y: 0.75 / SCENE_HEIGHT })).toBeNull();
    });

    it("잘못 찾은 조각을 지우면 후보가 하나 줄고 그 자리는 배경이 된다", () => {
        const found = findCandidates(mask);
        const piece = candidateAt(found, PIECE)!;
        const next = removeCandidate(found, piece.id);
        expect(next.candidates).toHaveLength(found.candidates.length - 1);
        expect(next.candidates.some((c) => c.id === piece.id)).toBe(false);
        expect(candidateAt(next, PIECE)).toBeNull();
        // 지워도 다른 후보의 화소는 그대로다
        const rest = found.candidates.filter((c) => c.id !== piece.id);
        expect(next.candidates.map((c) => c.area).sort()).toEqual(rest.map((c) => c.area).sort());
    });

    it("못 찾은 물건을 더하면 새 후보가 생기고 읽는 순서 번호가 맞게 들어간다", () => {
        let found = findCandidates(mask);
        for (const index of missed.omitted!) {
            const added = addCandidate(found, shapeMask(missed.shapes[index], found.width, found.height));
            expect(added).not.toBeNull();
            found = added!.found;
        }
        expect(found.candidates).toHaveLength(missed.expected + 1);
        // 읽는 순서: 위 줄 왼쪽부터. 둘째 칸(못 찾았던 것)이 첫째와 셋째 사이에 들어간다
        const xs = found.candidates.slice(0, 4).map((c) => c.center.x);
        expect(xs).toEqual([...xs].sort((a, b) => a - b));
    });

    it("지웠다가 더해도 아이디를 다시 쓰지 않는다 — 고른 것 표시가 엉키지 않게", () => {
        const found = findCandidates(mask);
        const maxId = Math.max(...found.candidates.map((c) => c.id));
        const piece = candidateAt(found, PIECE)!;
        const removed = removeCandidate(found, piece.id);
        const added = addCandidate(removed, shapeMask(missed.shapes[1], removed.width, removed.height))!;
        expect(added.id).toBeGreaterThan(maxId);
        const again = addCandidate(added.found, shapeMask(missed.shapes[6], removed.width, removed.height))!;
        expect(again.id).toBeGreaterThan(added.id);
    });

    it("더한 모양이 다른 후보와 겹치면 새 후보가 그 화소를 가져가고 비어 버린 후보는 사라진다", () => {
        const found = findCandidates(sceneMask(sceneById("one"), 400, 300));
        expect(found.candidates).toHaveLength(1);
        const covers = createMask(found.width, found.height, 1);
        const added = addCandidate(found, covers)!;
        expect(added.found.candidates).toHaveLength(1);
        expect(added.found.candidates[0].id).toBe(added.id);
    });

    it("물건이 하나도 없는 모양은 더하지 않는다", () => {
        const found = findCandidates(mask);
        expect(addCandidate(found, createMask(found.width, found.height))).toBeNull();
    });

    it("크기가 다른 마스크는 거절한다", () => {
        const found = findCandidates(mask);
        expect(() => addCandidate(found, createMask(10, 10, 1))).toThrow();
    });

    it("고친 뒤에도 처음 찾은 결과는 바뀌지 않는다 — 되돌리기가 가능하다", () => {
        const found = findCandidates(mask);
        const before = found.labels.slice();
        removeCandidate(found, found.candidates[0].id);
        addCandidate(found, shapeMask(missed.shapes[1], found.width, found.height));
        expect(Array.from(found.labels)).toEqual(Array.from(before));
        expect(found.candidates).toHaveLength(autoCount(missed));
    });
});
