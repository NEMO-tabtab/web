import { describe, expect, it } from "vitest";

import {
    DEFAULT_TURN,
    START_STATE,
    advance,
    angleDelta,
    boundariesPassed,
    detentAngle,
    inDeadZone,
    inHitZone,
    normalizeConfig,
    notchAngle,
    notchTotal,
    pointerAngle,
    progressOf,
    settle,
    step,
    stepDelta,
    totalAngle,
    type TurnConfig,
    type TurnEvent,
    type TurnState,
} from "./turn";

const ticks = (events: TurnEvent[]) => events.filter((event) => event.kind === "tick");

describe("설정", () => {
    it("기본은 네 번 딸깍, 한 바퀴다 — 지금 기계의 움직임과 같다", () => {
        expect(DEFAULT_TURN).toEqual({ notches: 4, turns: 1 });
        expect(notchAngle(DEFAULT_TURN)).toBe(90);
        expect(notchTotal(DEFAULT_TURN)).toBe(4);
        expect(totalAngle(DEFAULT_TURN)).toBe(360);
    });

    it("칸 수와 바퀴 수를 바꾸면 돌려야 하는 각도가 맞게 바뀐다", () => {
        expect(totalAngle({ notches: 8, turns: 0.5 })).toBe(180);
        expect(notchTotal({ notches: 8, turns: 0.5 })).toBe(4);
        expect(totalAngle({ notches: 4, turns: 1.5 })).toBe(540);
        expect(notchTotal({ notches: 4, turns: 1.5 })).toBe(6);
    });

    it("이상한 값은 기본값으로 돌린다", () => {
        expect(normalizeConfig(undefined)).toEqual(DEFAULT_TURN);
        expect(normalizeConfig(null)).toEqual(DEFAULT_TURN);
        expect(normalizeConfig({ notches: Number.NaN, turns: -2 })).toEqual(DEFAULT_TURN);
        expect(normalizeConfig({ notches: 3.5, turns: 99 })).toEqual(DEFAULT_TURN);
        expect(normalizeConfig({ notches: 8, turns: 1.5 })).toEqual({ notches: 8, turns: 1.5 });
    });
});

describe("각도 계산", () => {
    it("손가락의 자리를 각도로 바꾼다: 오른쪽 0°, 아래 90°, 왼쪽 180°, 위 270°", () => {
        expect(pointerAngle(1, 0)).toBe(0);
        expect(pointerAngle(0, 1)).toBe(90);
        expect(pointerAngle(-1, 0)).toBe(180);
        expect(pointerAngle(0, -1)).toBe(270);
    });

    it("두 각도의 차이는 짧은 쪽으로 잰다", () => {
        expect(angleDelta(350, 10)).toBe(20);
        expect(angleDelta(10, 350)).toBe(-20);
        expect(angleDelta(90, 120)).toBe(30);
        expect(angleDelta(120, 90)).toBe(-30);
        // 정반대는 어느 쪽인지 알 수 없다 — 한쪽(+)으로 정하고, 아래의 튐 거르기가 버린다
        expect(angleDelta(0, 180)).toBe(180);
        expect(angleDelta(180, 0)).toBe(180);
    });

    it("한 번에 너무 크게 돈 것은 튐으로 보고 버린다", () => {
        expect(stepDelta(10, 40)).toBe(30);
        expect(stepDelta(350, 20)).toBe(30);
        expect(stepDelta(10, 160)).toBeNull();
        expect(stepDelta(0, 180)).toBeNull();
        expect(stepDelta(10, 160, 160)).toBe(150);
    });

    it("가운데에 너무 가까운 것은 쓰지 않고, 손잡이를 잡는 자리는 둥글다", () => {
        expect(inDeadZone(3, 4, 6)).toBe(true);
        expect(inDeadZone(6, 8, 6)).toBe(false);
        expect(inHitZone(30, 40, 50)).toBe(true);
        expect(inHitZone(40, 40, 50)).toBe(false);
    });
});

describe("돌리기", () => {
    const config = DEFAULT_TURN;

    it("한 칸이 안 되게 돌리면 아무 일도 없다", () => {
        const { state, events } = advance(START_STATE, 50, config);
        expect(state).toEqual({ angle: 50, released: false });
        expect(events).toEqual([]);
        expect(progressOf(state, config)).toEqual({ done: 0, total: 4 });
    });

    it("칸의 경계를 지나면 딸깍 한 번", () => {
        const { state, events } = advance(START_STATE, 100, config);
        expect(events).toEqual([{ kind: "tick", index: 1, direction: 1, last: false }]);
        expect(progressOf(state, config)).toEqual({ done: 1, total: 4 });
    });

    it("정확히 경계에 닿아도 지난 것으로 센다(부동소수점 오차)", () => {
        let state: TurnState = START_STATE;
        let count = 0;
        // 0.1°씩 900번 = 90°. 더하다 보면 89.99999…가 되기 쉽다
        for (let i = 0; i < 900; i++) {
            const next = advance(state, 0.1, config);
            state = next.state;
            count += ticks(next.events).length;
        }
        expect(count).toBe(1);
        expect(progressOf(state, config).done).toBe(1);
    });

    it("빠르게 돌려 칸을 여럿 한 번에 지나면 딸깍을 그 수만큼 순서대로 낸다", () => {
        const { events } = advance(START_STATE, 200, config);
        expect(events).toEqual([
            { kind: "tick", index: 1, direction: 1, last: false },
            { kind: "tick", index: 2, direction: 1, last: false },
        ]);
    });

    it("정해진 만큼 돌리면 마지막 딸깍(last)에 이어 캡슐이 나온다", () => {
        let state: TurnState = START_STATE;
        const all: TurnEvent[] = [];
        for (const delta of [95, 90, 90, 90]) {
            const next = advance(state, delta, config);
            state = next.state;
            all.push(...next.events);
        }
        expect(
            all.map((event) => (event.kind === "tick" ? `tick${event.index}${event.last ? "!" : ""}` : "release")),
        ).toEqual(["tick1", "tick2", "tick3", "tick4!", "release"]);
        expect(state).toEqual({ angle: 360, released: true });
        expect(progressOf(state, config)).toEqual({ done: 4, total: 4 });
    });

    it("너무 크게 돌려도 정해진 각도에서 멈추고, 나온 뒤에는 더 돌아가지 않는다", () => {
        const first = advance(START_STATE, 1000, config);
        expect(first.state).toEqual({ angle: 360, released: true });
        expect(ticks(first.events)).toHaveLength(4);
        expect(first.events[first.events.length - 1]).toEqual({ kind: "release" });

        const again = advance(first.state, 90, config);
        expect(again.state).toBe(first.state);
        expect(again.events).toEqual([]);
    });

    it("뒤로 돌리면 걸쇠가 풀리는 딸깍이 나고, 다시 앞으로 돌리면 또 난다", () => {
        const forward = advance(START_STATE, 100, config);
        const back = advance(forward.state, -20, config);
        expect(back.events).toEqual([{ kind: "tick", index: 1, direction: -1, last: false }]);
        expect(back.state.angle).toBe(80);
        const again = advance(back.state, 20, config);
        expect(again.events).toEqual([{ kind: "tick", index: 1, direction: 1, last: false }]);
    });

    it("처음보다 뒤로는 가지 않는다", () => {
        const { state, events } = advance({ angle: 30, released: false }, -100, config);
        expect(state.angle).toBe(0);
        expect(events).toEqual([]);
    });

    it("돌리지 않은(0) 값과 이상한 값은 무시한다", () => {
        expect(advance(START_STATE, 0, config).state).toBe(START_STATE);
        expect(advance(START_STATE, Number.NaN, config).state).toBe(START_STATE);
        expect(advance(START_STATE, Number.POSITIVE_INFINITY, config).events).toEqual([]);
    });

    it("반 바퀴·여덟 칸 설정에서는 그에 맞게 센다", () => {
        const half: TurnConfig = { notches: 8, turns: 0.5 };
        const { state, events } = advance(START_STATE, 200, half);
        expect(state).toEqual({ angle: 180, released: true });
        expect(ticks(events)).toHaveLength(4);
        expect(ticks(events).at(-1)).toMatchObject({ index: 4, last: true });
    });

    it("키보드·버튼으로 한 칸씩 돌리고 되돌린다", () => {
        const one = step(START_STATE, 1, config);
        expect(one.state.angle).toBe(90);
        expect(one.events).toEqual([{ kind: "tick", index: 1, direction: 1, last: false }]);

        // 뒤로 한 칸은 한 칸만 되돌린다(두 칸이 아니다)
        const two = step(one.state, 1, config);
        const back = step(two.state, -1, config);
        expect(back.state.angle).toBe(90);
        expect(back.events).toEqual([{ kind: "tick", index: 2, direction: -1, last: false }]);

        let state: TurnState = START_STATE;
        let released = false;
        for (let i = 0; i < 4; i++) {
            const next = step(state, 1, config);
            state = next.state;
            released = next.events.some((event) => event.kind === "release");
        }
        expect(released).toBe(true);
    });
});

describe("손을 떼면 걸쇠에 걸린다", () => {
    it("지나온 마지막 칸의 경계에 멈춘다", () => {
        expect(settle({ angle: 200, released: false }, DEFAULT_TURN)).toEqual({ angle: 180, released: false });
        expect(settle({ angle: 89.99999999, released: false }, DEFAULT_TURN).angle).toBe(90);
        expect(settle({ angle: 40, released: false }, DEFAULT_TURN).angle).toBe(0);
    });

    it("캡슐이 나온 뒤에는 그대로다", () => {
        const done: TurnState = { angle: 360, released: true };
        expect(settle(done, DEFAULT_TURN)).toBe(done);
    });

    it("멈춘 자리에서 이어서 돌리면 다음 경계에서 딸깍한다", () => {
        const rested = settle(advance(START_STATE, 200, DEFAULT_TURN).state, DEFAULT_TURN);
        expect(boundariesPassed(rested.angle, DEFAULT_TURN)).toBe(2);
        const next = advance(rested, 91, DEFAULT_TURN);
        expect(next.events).toEqual([{ kind: "tick", index: 3, direction: 1, last: false }]);
    });
});

describe("손잡이가 그려지는 각도(걸쇠가 걸리는 손맛)", () => {
    it("칸의 경계에서는 손가락과 같고, 안에서는 경계에서 머물렀다 빠르게 넘어간다", () => {
        const config = DEFAULT_TURN;
        for (const edge of [0, 90, 180, 270, 360]) expect(detentAngle(edge, config)).toBeCloseTo(edge, 9);
        expect(detentAngle(45, config)).toBeCloseTo(45, 9);
        // 경계 가까이에서는 손가락보다 덜 가고, 다음 경계 가까이에서는 더 간다
        expect(detentAngle(10, config)).toBeLessThan(10);
        expect(detentAngle(80, config)).toBeGreaterThan(80);
    });

    it("거꾸로 가는 일이 없다(손가락이 앞으로 가면 손잡이도 앞으로)", () => {
        let previous = -1;
        for (let angle = 0; angle <= 360; angle += 0.5) {
            const shown = detentAngle(angle, DEFAULT_TURN);
            expect(shown).toBeGreaterThanOrEqual(previous);
            previous = shown;
        }
    });

    it("손가락과 가장 많이 벌어져도 칸의 16% 안이다", () => {
        const size = notchAngle(DEFAULT_TURN);
        for (let angle = 0; angle <= 360; angle += 0.5) {
            expect(Math.abs(detentAngle(angle, DEFAULT_TURN) - angle)).toBeLessThan(size * 0.16);
        }
    });
});

describe("원을 그리며 돌리기(손가락 움직임 흉내)", () => {
    /** 손잡이 가운데에서 `radius` 떨어진 곳에서 `from`°부터 `to`°까지 `by`°씩 도는 손가락 */
    function circle(from: number, to: number, by: number, radius = 60) {
        const config = DEFAULT_TURN;
        let state: TurnState = START_STATE;
        let last = from;
        const log: TurnEvent[] = [];
        const direction = to >= from ? 1 : -1;
        for (let angle = from + direction * by; direction * (to - angle) >= 0; angle += direction * by) {
            const rad = (angle * Math.PI) / 180;
            const shown = pointerAngle(Math.cos(rad) * radius, Math.sin(rad) * radius);
            const delta = stepDelta(last, shown);
            last = shown;
            if (delta === null) continue;
            const next = advance(state, delta, config);
            state = next.state;
            log.push(...next.events);
        }
        return { state, log };
    }

    it("시계 방향으로 한 바퀴를 돌면 딸깍 네 번에 이어 캡슐이 나온다 — 어디서 시작해도 같다", () => {
        for (const start of [0, 37, 180, 300]) {
            const { state, log } = circle(start, start + 365, 5);
            expect(ticks(log), `시작 ${start}°`).toHaveLength(4);
            expect(log.at(-1), `시작 ${start}°`).toEqual({ kind: "release" });
            expect(state.released).toBe(true);
        }
    });

    it("한 바퀴가 안 되게 돌리면 캡슐이 나오지 않는다", () => {
        const { state, log } = circle(10, 10 + 300, 5);
        expect(state.released).toBe(false);
        expect(ticks(log)).toHaveLength(3);
    });

    it("반시계 방향으로 돌리면 앞으로 가지 않는다", () => {
        const { state, log } = circle(10, 10 - 400, 5);
        expect(state).toEqual({ angle: 0, released: false });
        expect(log).toEqual([]);
    });
});
