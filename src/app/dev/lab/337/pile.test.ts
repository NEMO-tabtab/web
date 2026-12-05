import { describe, expect, it } from "vitest";

import { BOWL_RADIUS, POSE_SIZE, createPileSimulation, seeded, simulatePile, spawnEvery, type PieceSpec } from "./pile";

const plate = (n: number): PieceSpec[] => Array.from({ length: n }, () => ({ half: [0.24, 0.26, 0.026] }));

describe("키링 더미 계산(#337)", () => {
    it("같은 씨앗이면 같은 수를 낸다", () => {
        const a = seeded(7);
        const b = seeded(7);
        expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    });

    it("조각이 많을수록 더 자주 쏟아 전체 시간이 길어지지 않는다", () => {
        expect(spawnEvery(1)).toBeGreaterThan(spawnEvery(150));
        expect(spawnEvery(150)).toBeGreaterThanOrEqual(1);
    });

    it("끝까지 계산하면 모든 조각이 바닥 위의 그릇 안에 있다", async () => {
        const count = 30;
        const frames = await simulatePile(plate(count), { seed: 1, budgetMs: 1000 });
        expect(frames).not.toBeNull();
        const last = frames![frames!.length - 1];
        for (let i = 0; i < count; i++) {
            const at = i * POSE_SIZE;
            expect(last[at + 7], `조각 ${i} 나옴`).toBe(1);
            expect(last[at + 1], `조각 ${i} 높이`).toBeGreaterThan(0.01);
            expect(Math.hypot(last[at], last[at + 2]), `조각 ${i} 반지름`).toBeLessThan(BOWL_RADIUS + 0.2);
        }
    }, 30000);

    it("처음 장면에는 아직 나온 조각이 없고 나중에 하나씩 나온다", async () => {
        const frames = await simulatePile(plate(10), { seed: 2, budgetMs: 1000 });
        const shown = (frame: Float32Array) =>
            Array.from({ length: 10 }, (_, i) => frame[i * POSE_SIZE + 7]).reduce((a, b) => a + b, 0);
        expect(shown(frames![0])).toBeLessThanOrEqual(1);
        expect(shown(frames![frames!.length - 1])).toBe(10);
    }, 30000);

    it("같은 씨앗이면 같은 더미가 쌓인다", async () => {
        const first = await simulatePile(plate(12), { seed: 5, budgetMs: 1000 });
        const second = await simulatePile(plate(12), { seed: 5, budgetMs: 1000 });
        expect(Array.from(first![first!.length - 1])).toEqual(Array.from(second![second!.length - 1]));
    }, 30000);

    it("조각이 없으면 바로 끝난다", () => {
        expect(createPileSimulation([], 1).done).toBe(true);
    });

    it("취소하면 null", async () => {
        const result = await simulatePile(plate(20), { seed: 3, budgetMs: 1, isCancelled: () => true });
        expect(result).toBeNull();
    });
});
