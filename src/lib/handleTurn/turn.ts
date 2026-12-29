/*
 * 가챠 손잡이를 손으로 돌리는 계산(#505). 화면 없이 확인할 수 있는 것만 여기에 둔다.
 *
 * - 각도는 도(°)다. 화면 좌표라서 오른쪽이 0°, 아래쪽이 90°이고 시계 방향으로 늘어난다.
 * - 손가락이 손잡이 가운데를 도는 만큼 손잡이가 돈다(상대 움직임). 손잡이를 어디서 잡아도 튀지 않는다.
 * - 한 바퀴를 칸(딸깍)으로 나눈다. 칸의 경계를 지날 때마다 한 번 딸깍하고, 정해진 만큼 돌리면 캡슐이 나온다.
 * - 실패가 없다. 덜 돌리고 놓으면 지나온 마지막 칸에 멈춰 있고, 이어서 돌리면 된다.
 */

export interface TurnConfig {
    /** 한 바퀴를 몇 번의 딸깍으로 나누는가. 지금 기계의 움직임은 네 번이다(#244) */
    notches: number;
    /** 캡슐이 나오려면 몇 바퀴를 돌려야 하는가. 진짜 가챠 손잡이는 한 바퀴다 */
    turns: number;
}

export const DEFAULT_TURN: TurnConfig = { notches: 4, turns: 1 };
/** 시험 화면이 고르게 하는 값 */
export const NOTCH_CHOICES = [4, 8] as const;
export const TURN_CHOICES = [0.5, 1, 1.5] as const;

/** 같다고 볼 오차(°). 부동소수점이 칸의 경계에서 한 칸 모자라게 세는 것을 막는다 */
const EPS = 1e-6;

/** 이상한 값(저장소가 깨졌을 때 등)이 오면 기본값으로 돌린다 */
export function normalizeConfig(config: Partial<TurnConfig> | null | undefined): TurnConfig {
    const notches = Number(config?.notches);
    const turns = Number(config?.turns);
    return {
        notches: Number.isInteger(notches) && notches >= 2 && notches <= 16 ? notches : DEFAULT_TURN.notches,
        turns: Number.isFinite(turns) && turns >= 0.25 && turns <= 3 ? turns : DEFAULT_TURN.turns,
    };
}

/** 한 칸의 각도 */
export function notchAngle(config: TurnConfig): number {
    return 360 / config.notches;
}

/** 캡슐이 나오기까지 딸깍하는 횟수 */
export function notchTotal(config: TurnConfig): number {
    return Math.max(1, Math.round(config.notches * config.turns));
}

/** 캡슐이 나오기까지 돌려야 하는 각도 */
export function totalAngle(config: TurnConfig): number {
    return notchTotal(config) * notchAngle(config);
}

export interface TurnState {
    /** 지금까지 돌린 각도. 0에서 `totalAngle` 사이이고, 뒤로 돌려도 0 아래로 내려가지 않는다 */
    angle: number;
    /** 캡슐이 나왔는가. 나온 뒤에는 더 돌아가지 않는다 */
    released: boolean;
}

export const START_STATE: TurnState = { angle: 0, released: false };

export type TurnEvent =
    /** 칸의 경계를 하나 지났다. `index` 는 지난 경계의 번호(1부터), 마지막 칸이면 `last` */
    | { kind: "tick"; index: number; direction: 1 | -1; last: boolean }
    /** 정해진 만큼 돌려서 캡슐이 나온다 */
    | { kind: "release" };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** 각도 하나가 칸의 경계를 몇 개 지났는가 */
export function boundariesPassed(angle: number, config: TurnConfig): number {
    return Math.floor((angle + EPS) / notchAngle(config));
}

/** 지금 몇 번째 칸까지 왔는가(캡슐이 나온 뒤에는 전부) */
export function progressOf(state: TurnState, config: TurnConfig): { done: number; total: number } {
    const total = notchTotal(config);
    return { done: state.released ? total : Math.min(total, boundariesPassed(state.angle, config)), total };
}

/**
 * 손가락이 `delta`(°)만큼 돌았을 때의 새 상태와 그동안 일어난 일.
 * 한 번에 칸을 여럿 지나면(빠르게 돌릴 때) 딸깍을 그 수만큼, 순서대로 낸다.
 */
export function advance(
    state: TurnState,
    delta: number,
    config: TurnConfig,
): { state: TurnState; events: TurnEvent[] } {
    if (state.released || delta === 0 || !Number.isFinite(delta)) return { state, events: [] };

    const total = totalAngle(config);
    const last = notchTotal(config);
    const next = clamp(state.angle + delta, 0, total);
    const before = boundariesPassed(state.angle, config);
    const after = boundariesPassed(next, config);

    const events: TurnEvent[] = [];
    if (after > before) {
        for (let index = before + 1; index <= after; index++) {
            events.push({ kind: "tick", index, direction: 1, last: index === last });
        }
    } else if (after < before) {
        for (let index = before; index > after; index--) {
            events.push({ kind: "tick", index, direction: -1, last: false });
        }
    }

    const released = next >= total - EPS;
    if (released) events.push({ kind: "release" });
    return { state: { angle: next, released }, events };
}

/** 키보드나 버튼으로 한 칸 돌린다(손가락으로 원을 그리기 어려운 사람을 위해) */
export function step(state: TurnState, direction: 1 | -1, config: TurnConfig) {
    return advance(state, direction * notchAngle(config), config);
}

/** 손가락을 떼면 손잡이는 지나온 마지막 칸에 걸려 멈춘다(걸쇠). 그 자리의 각도 */
export function settle(state: TurnState, config: TurnConfig): TurnState {
    if (state.released) return state;
    return { ...state, angle: boundariesPassed(state.angle, config) * notchAngle(config) };
}

/**
 * 화면에 그리는 손잡이의 각도. 손가락이 일정하게 돌아도 손잡이는 칸의 경계(딸깍 자리)에서 잠깐 머물렀다가
 * 다음 칸으로 빠르게 넘어간다 — 걸쇠가 걸리는 손맛. 칸의 양 끝에서는 같고(연속), 안에서만 다르다.
 */
export function detentAngle(angle: number, config: TurnConfig): number {
    const size = notchAngle(config);
    const notch = Math.floor((angle + EPS) / size);
    const t = clamp((angle - notch * size) / size, 0, 1);
    return (notch + t - Math.sin(2 * Math.PI * t) / (2 * Math.PI)) * size;
}

/** 손가락의 자리(손잡이 가운데에서 잰 좌표)를 각도로. 0~360 */
export function pointerAngle(dx: number, dy: number): number {
    const degrees = (Math.atan2(dy, dx) * 180) / Math.PI;
    return degrees < 0 ? degrees + 360 : degrees;
}

/** 두 각도 사이를 짧은 쪽으로 잰 차이(-180 초과 180 이하). 359°에서 1°로 가면 +2° */
export function angleDelta(from: number, to: number): number {
    let diff = (to - from) % 360;
    if (diff > 180) diff -= 360;
    if (diff <= -180) diff += 360;
    return diff;
}

/** 손가락이 한 번에 이만큼(°) 넘게 돈 것은 가운데를 지나치며 생긴 튐으로 보고 버린다 */
export const MAX_STEP = 100;

/** 이전 각도에서 지금 각도로 돈 만큼. 튐이면 null */
export function stepDelta(from: number, to: number, maxStep = MAX_STEP): number | null {
    const diff = angleDelta(from, to);
    return Math.abs(diff) > maxStep ? null : diff;
}

/** 가운데에 너무 가까우면 각도가 흔들려서 쓰지 않는다 */
export function inDeadZone(dx: number, dy: number, minRadius: number): boolean {
    return Math.hypot(dx, dy) < minRadius;
}

/** 손잡이를 잡을 수 있는 둥근 자리 안인가 */
export function inHitZone(dx: number, dy: number, radius: number): boolean {
    return Math.hypot(dx, dy) <= radius;
}
