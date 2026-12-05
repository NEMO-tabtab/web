import { describe, expect, it } from "vitest";

import { BOWL_RADIUS, POSE_SIZE, type PieceSpec } from "./pile";
import { placePieces, stackPile } from "./stack";

const plate = (n: number): PieceSpec[] => Array.from({ length: n }, () => ({ half: [0.24, 0.26, 0.026] }));

describe("가벼운 쌓기 계산(#337)", () => {
    it("150개를 눈 깜짝할 새에 쌓는다", () => {
        const start = performance.now();
        const frames = stackPile(plate(150), 3);
        const elapsed = performance.now() - start;
        expect(frames.length).toBeGreaterThan(10);
        // 물리 계산은 같은 일에 2초가 걸렸다. 느린 휴대폰(6배)에서도 3초 안이어야 한다
        expect(elapsed).toBeLessThan(400);
    });

    it("모든 조각이 바닥 위의 그릇 안에 놓인다", () => {
        const poses = placePieces(plate(80), 1);
        for (const pose of poses) {
            expect(pose.position.y).toBeGreaterThan(0.02);
            expect(Math.hypot(pose.position.x, pose.position.z)).toBeLessThan(BOWL_RADIUS);
        }
    });

    it("더미는 탑이 아니라 가운데가 높고 가장자리가 낮은 봉우리다", () => {
        const poses = placePieces(plate(150), 2);
        const near = poses.filter((p) => Math.hypot(p.position.x, p.position.z) < 0.5);
        const far = poses.filter((p) => Math.hypot(p.position.x, p.position.z) > 1.0);
        const mean = (list: typeof poses) => list.reduce((sum, p) => sum + p.position.y, 0) / Math.max(1, list.length);
        expect(near.length).toBeGreaterThan(0);
        expect(far.length).toBeGreaterThan(0);
        expect(mean(near)).toBeGreaterThan(mean(far) + 0.2);
        // 전체 높이가 너무 높지 않다(조각 두께 5cm × 150 = 7.5m 의 탑이 아니다)
        expect(Math.max(...poses.map((p) => p.position.y))).toBeLessThan(2.4);
    });

    it("먼저 놓인 조각 위에 나중 조각이 쌓인다", () => {
        const poses = placePieces(plate(40), 4);
        // 같은 자리 근처에 놓인 조각 가운데 나중 것이 더 높다
        let compared = 0;
        for (let i = 0; i < poses.length; i++) {
            for (let j = i + 1; j < poses.length; j++) {
                const close =
                    Math.hypot(poses[i].position.x - poses[j].position.x, poses[i].position.z - poses[j].position.z) <
                    0.15;
                if (close) {
                    expect(poses[j].position.y).toBeGreaterThan(poses[i].position.y - 0.02);
                    compared++;
                }
            }
        }
        expect(compared).toBeGreaterThan(0);
    });

    it("같은 씨앗이면 같은 더미, 다른 씨앗이면 다른 더미", () => {
        const first = placePieces(plate(30), 9).map((p) => p.position.toArray());
        const second = placePieces(plate(30), 9).map((p) => p.position.toArray());
        const other = placePieces(plate(30), 10).map((p) => p.position.toArray());
        expect(first).toEqual(second);
        expect(first).not.toEqual(other);
    });

    it("장면 기록은 처음엔 비어 있고 끝에는 모든 조각이 나와 있다", () => {
        const count = 12;
        const frames = stackPile(plate(count), 5);
        const shown = (frame: Float32Array) =>
            Array.from({ length: count }, (_, i) => frame[i * POSE_SIZE + 7]).reduce((a, b) => a + b, 0);
        expect(shown(frames[0])).toBeLessThanOrEqual(1);
        expect(shown(frames[frames.length - 1])).toBe(count);
        // 마지막 장면의 높이는 놓인 자리와 같다
        const last = frames[frames.length - 1];
        const poses = placePieces(plate(count), 5);
        for (let i = 0; i < count; i++) {
            expect(last[i * POSE_SIZE + 1]).toBeCloseTo(poses[i].position.y, 4);
        }
    });

    it("조각이 없으면 장면이 비어 있어도 오류가 없다", () => {
        expect(() => stackPile([], 1)).not.toThrow();
    });
});
