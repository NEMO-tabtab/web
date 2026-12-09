import { describe, expect, it } from "vitest";

import { EXPRESSIONS } from "@/lib/nemo/expressions";
import { POSES } from "@/lib/nemo/poses";

import {
    FRAME_MS,
    HOLD_MS,
    LEAVES,
    MOTIONS,
    NOD_FPS,
    NOD_FRAMES,
    QUICK_MS,
    REDUCED_MARK_MS,
    SLOW_FACTOR,
    leaveInfo,
    motionInfo,
    planFor,
    pressedBeforeEnd,
    quickMsFor,
    scaled,
    slotForTap,
} from "./motions";

describe("움직임 목록", () => {
    it("움직임마다 이름과 설명이 있고 이름이 겹치지 않는다", () => {
        for (const motion of MOTIONS) {
            expect(motion.title, motion.id).not.toBe("");
            expect(motion.summary, motion.id).not.toBe("");
        }
        expect(new Set(MOTIONS.map((motion) => motion.id)).size).toBe(MOTIONS.length);
        expect(new Set(MOTIONS.map((motion) => motion.title)).size).toBe(MOTIONS.length);
    });

    it("지금처럼을 빼면 0.4~0.7초 안이다", () => {
        for (const motion of MOTIONS) {
            if (motion.id === "none") {
                expect(motion.durationMs).toBe(0);
            } else {
                expect(motion.durationMs, motion.id).toBeGreaterThanOrEqual(400);
                expect(motion.durationMs, motion.id).toBeLessThanOrEqual(700);
            }
        }
    });

    it("연속으로 저장할 때의 움직임은 어느 것보다 짧다", () => {
        for (const motion of MOTIONS) {
            if (motion.durationMs > 0) expect(QUICK_MS).toBeLessThan(motion.durationMs);
        }
    });

    it("끄덕임은 초당 8장으로 끊어 보여 주고, 캐릭터 원본에 있는 자세·표정만 쓴다", () => {
        expect(NOD_FPS).toBe(8);
        expect(FRAME_MS).toBe(125);
        expect(motionInfo("nod").durationMs).toBe(NOD_FRAMES.length * FRAME_MS);
        for (const frame of NOD_FRAMES) {
            expect(Object.keys(POSES)).toContain(frame.pose);
            expect(Object.keys(EXPRESSIONS)).toContain(frame.expression);
        }
    });

    it("모르는 번호를 주면 첫 항목으로 돌아간다", () => {
        expect(motionInfo("nope" as never).id).toBe(MOTIONS[0].id);
        expect(leaveInfo("nope" as never).id).toBe(LEAVES[0].id);
    });
});

describe("시간표", () => {
    it("움직임 + 머무름 + 넘어가기를 더한다", () => {
        const stamp = motionInfo("stamp").durationMs;
        expect(planFor("stamp", "slide", false)).toEqual({
            motionMs: stamp,
            holdMs: HOLD_MS,
            leaveMs: leaveInfo("slide").durationMs,
            totalMs: stamp + HOLD_MS + leaveInfo("slide").durationMs,
        });
        expect(planFor("stamp", "cut", false).totalMs).toBe(stamp + HOLD_MS);
    });

    it("저장하고 넘어가기까지 어느 조합도 1.2초를 넘지 않는다", () => {
        for (const motion of MOTIONS) {
            for (const leave of LEAVES) {
                expect(planFor(motion.id, leave.id, false).totalMs, `${motion.id}/${leave.id}`).toBeLessThanOrEqual(
                    1200,
                );
            }
        }
    });

    it("지금처럼은 아무것도 없이 바로 넘어간다", () => {
        expect(planFor("none", "slide", false)).toEqual({ motionMs: 0, holdMs: 0, leaveMs: 0, totalMs: 0 });
    });

    it("움직임 줄이기는 움직임도 넘어가는 움직임도 없이 짧은 표시만 보인다", () => {
        for (const motion of MOTIONS) {
            for (const leave of LEAVES) {
                const plan = planFor(motion.id, leave.id, true);
                expect(plan.motionMs).toBe(0);
                expect(plan.leaveMs).toBe(0);
                expect(plan.totalMs).toBe(REDUCED_MARK_MS);
            }
        }
    });

    it("연속 등록의 움직임은 줄이기와 지금처럼에서는 없다", () => {
        expect(quickMsFor("stamp", false)).toBe(QUICK_MS);
        expect(quickMsFor("stamp", true)).toBe(0);
        expect(quickMsFor("none", false)).toBe(0);
    });

    it("느리게 보기는 시간을 늘리기만 한다", () => {
        expect(scaled(250, false)).toBe(250);
        expect(scaled(250, true)).toBe(250 * SLOW_FACTOR);
    });
});

describe("연속 등록 칸", () => {
    it("칸을 차례로 채우고, 모두 차면 비우고 처음부터 다시 채운다", () => {
        const slots = 6;
        const order = Array.from({ length: 8 }, (_, taps) => slotForTap(taps, slots));
        expect(order.map((step) => step.slot)).toEqual([0, 1, 2, 3, 4, 5, 0, 1]);
        expect(order.map((step) => step.clearFirst)).toEqual([false, false, false, false, false, false, true, false]);
    });

    it("앞의 움직임이 끝나기 전에 다시 눌렀는지 센다", () => {
        expect(pressedBeforeEnd(null, 1000, 250)).toBe(false);
        expect(pressedBeforeEnd(1000, 1100, 250)).toBe(true);
        expect(pressedBeforeEnd(1000, 1250, 250)).toBe(false);
        // 움직임이 없으면 겹칠 일이 없다
        expect(pressedBeforeEnd(1000, 1010, 0)).toBe(false);
    });
});
