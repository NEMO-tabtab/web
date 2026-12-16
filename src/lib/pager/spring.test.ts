import { describe, expect, it } from "vitest";

import {
    RECENT_CHEW,
    blendVelocity,
    dragPosition,
    isSettled,
    rubberBand,
    settleTarget,
    springFor,
    stepSpring,
    stretchOf,
} from "./spring";

/** 시험 화면(#484)에서 견주던 세 값. 앱은 쓰지 않지만 계산이 이 범위에서 알맞게 움직이는지 본다 */
const CHEW = [
    { id: "firm", chew: 0 },
    { id: "chewy", chew: 55 },
    { id: "soft", chew: 90 },
] as const;

/** 목표에 붙을 때까지 돌려 지나간 최대치와 걸린 시간을 잰다 */
function run(chew: number, from: number, target: number, vel = 0) {
    const spring = springFor(chew);
    let motion = { pos: from, vel };
    let time = 0;
    let peak = from;
    while (!isSettled(motion, target) && time < 5) {
        motion = stepSpring(motion, target, spring, 1 / 60);
        time += 1 / 60;
        peak = target >= from ? Math.max(peak, motion.pos) : Math.min(peak, motion.pos);
    }
    return { time, peak, motion };
}

describe("springFor", () => {
    it("쫀득함이 클수록 감쇠비가 작아지고 늘어나는 정도가 커진다", () => {
        const a = springFor(0);
        const b = springFor(55);
        const c = springFor(100);
        expect(a.ratio).toBeGreaterThan(b.ratio);
        expect(b.ratio).toBeGreaterThan(c.ratio);
        expect(a.jelly).toBe(0);
        expect(c.jelly).toBe(1);
    });

    it("범위를 벗어난 값은 끝 값으로 맞춘다", () => {
        expect(springFor(-20)).toEqual(springFor(0));
        expect(springFor(500)).toEqual(springFor(100));
    });

    it("단단은 목표를 지나치지 않고, 쫀득·말랑은 지나쳤다가 돌아온다", () => {
        expect(run(CHEW[0].chew, 0, 1).peak).toBeLessThanOrEqual(1.001);
        expect(run(CHEW[1].chew, 0, 1).peak).toBeGreaterThan(1.02);
        expect(run(CHEW[2].chew, 0, 1).peak).toBeGreaterThan(run(CHEW[1].chew, 0, 1).peak);
    });

    it("어느 쫀득함이든 몇 초 안에 목표에 붙는다", () => {
        for (const preset of CHEW) {
            const { time, motion } = run(preset.chew, 0, 1);
            expect(time, preset.id).toBeLessThan(2.5);
            expect(Math.abs(motion.pos - 1)).toBeLessThan(0.001);
        }
    });

    it("홈 최근 등록의 값은 튕김 23%·늘어남 5%이고, 지나쳤다 돌아오되 몇 초 안에 붙는다(#484)", () => {
        const spring = springFor(RECENT_CHEW);
        expect(Math.round((1 - spring.ratio) * 100)).toBe(23);
        expect(Math.round(spring.jelly * 14)).toBe(5);
        const { time, peak, motion } = run(RECENT_CHEW, 0, 1);
        expect(peak).toBeGreaterThan(1.001);
        expect(time).toBeLessThan(2.5);
        expect(Math.abs(motion.pos - 1)).toBeLessThan(0.001);
    });
});

describe("stepSpring", () => {
    it("느린 프레임이 한 번 끼어도 값이 튀지 않는다", () => {
        const spring = springFor(90);
        const after = stepSpring({ pos: 0, vel: 0 }, 1, spring, 5);
        expect(Number.isFinite(after.pos)).toBe(true);
        expect(Math.abs(after.pos)).toBeLessThan(2);
    });

    it("시간이 0이면 그대로다", () => {
        expect(stepSpring({ pos: 0.3, vel: 2 }, 1, springFor(50), 0)).toEqual({ pos: 0.3, vel: 2 });
    });
});

describe("rubberBand", () => {
    it("안에서는 그대로다", () => {
        expect(rubberBand(0, 5)).toBe(0);
        expect(rubberBand(2.5, 5)).toBe(2.5);
        expect(rubberBand(4, 5)).toBe(4);
    });

    it("끝을 넘으면 덜 따라오고, 아무리 끌어도 한계를 넘지 않는다", () => {
        expect(rubberBand(-0.2, 5)).toBeGreaterThan(-0.2);
        expect(rubberBand(-0.2, 5)).toBeLessThan(0);
        expect(rubberBand(-50, 5)).toBeGreaterThan(-0.45);
        expect(rubberBand(4.2, 5)).toBeLessThan(4.2);
        expect(rubberBand(4.2, 5)).toBeGreaterThan(4);
        expect(rubberBand(90, 5)).toBeLessThan(4.45);
    });

    it("카드가 하나뿐이면 양쪽 모두 끝이다", () => {
        expect(rubberBand(0.3, 1)).toBeLessThan(0.3);
        expect(rubberBand(-0.3, 1)).toBeGreaterThan(-0.3);
    });
});

describe("dragPosition", () => {
    it("손가락을 왼쪽으로 끌면 다음 카드 쪽으로 간다", () => {
        expect(dragPosition(1, -100, 200, 5)).toBeCloseTo(1.5);
        expect(dragPosition(1, 100, 200, 5)).toBeCloseTo(0.5);
    });

    it("한 장을 넘기는 거리가 0이면 움직이지 않는다", () => {
        expect(dragPosition(2, -80, 0, 5)).toBe(2);
    });
});

describe("settleTarget", () => {
    it("조금 끌고 놓으면 제자리로 돌아온다", () => {
        expect(settleTarget({ pos: 1.2, vel: 0 }, 1, 5)).toBe(1);
    });

    it("절반을 넘기면 다음 카드에 붙는다", () => {
        expect(settleTarget({ pos: 1.6, vel: 0 }, 1, 5)).toBe(2);
        expect(settleTarget({ pos: 0.4, vel: 0 }, 1, 5)).toBe(0);
    });

    it("짧게 끌어도 빠르게 치면 넘어간다", () => {
        expect(settleTarget({ pos: 1.15, vel: 2.5 }, 1, 5)).toBe(2);
        expect(settleTarget({ pos: 0.85, vel: -2.5 }, 1, 5)).toBe(0);
    });

    it("아주 빠르게 쳐도 한 장만 넘어간다", () => {
        expect(settleTarget({ pos: 1.3, vel: 30 }, 1, 8)).toBe(2);
        expect(settleTarget({ pos: 0.7, vel: -30 }, 1, 8)).toBe(0);
    });

    it("처음과 끝을 넘지 않는다", () => {
        expect(settleTarget({ pos: -0.3, vel: -9 }, 0, 5)).toBe(0);
        expect(settleTarget({ pos: 4.3, vel: 9 }, 4, 5)).toBe(4);
    });

    it("카드가 없거나 하나여도 안전하다", () => {
        expect(settleTarget({ pos: 0.2, vel: 3 }, 0, 1)).toBe(0);
        expect(settleTarget({ pos: 0, vel: 0 }, 0, 0)).toBe(0);
    });
});

describe("속도와 늘어남", () => {
    it("속도를 섞는다", () => {
        expect(blendVelocity(0, 4, 0.5)).toBe(2);
        expect(blendVelocity(4, 4)).toBe(4);
    });

    it("늘어남은 속도에 따라 커지되 한계가 있고, jelly 가 0이면 없다", () => {
        expect(stretchOf(0, 1)).toBe(0);
        expect(stretchOf(2, 1)).toBeGreaterThan(0);
        expect(stretchOf(2, 1)).toBeCloseTo(stretchOf(-2, 1));
        expect(stretchOf(100, 1)).toBeLessThanOrEqual(0.14);
        expect(stretchOf(5, 0)).toBe(0);
    });
});
