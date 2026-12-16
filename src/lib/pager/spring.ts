/*
 * 넘김의 '쫀득함'을 만드는 계산(#484, 앱에는 #526). 화면 없이 확인할 수 있는 것만 여기에 둔다.
 * 위치는 '몇 번째 카드인가'를 뜻하는 실수다(0 = 첫 카드, 1.5 = 둘째와 셋째 사이). 속도는 초당 카드 수다.
 */

export interface Spring {
    /** 목표로 끌어당기는 세기 */
    stiffness: number;
    /** 속도를 깎는 세기 */
    damping: number;
    /** 감쇠비(ζ). 1이면 튕김 없이 붙고, 작을수록 목표를 지나쳤다가 돌아온다 */
    ratio: number;
    /** 움직이는 방향으로 늘어나는 정도 0~1. 0이면 모양이 변하지 않는다 */
    jelly: number;
}

export interface Motion {
    pos: number;
    vel: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** 슬라이더 값(0~100) → 스프링. 0은 튕김 없이 딱 붙고, 100은 크게 출렁이며 늘어난다 */
export function springFor(chew: number): Spring {
    const t = clamp(chew, 0, 100) / 100;
    const stiffness = 360 - 220 * t;
    const ratio = 1 - 0.66 * t;
    return { stiffness, damping: 2 * ratio * Math.sqrt(stiffness), ratio, jelly: t };
}

/**
 * 홈 '최근 등록'의 쫀득함. 시험 화면(#484)에서 이 값일 때 튕김 23%·늘어남 5%로 보였고, 2026-12-16에 이 값으로 정했다.
 * 튕김은 `1 - ratio`, 늘어남은 `jelly` 의 14%(`stretchOf` 의 한계)를 퍼센트로 나타낸 것이다.
 */
export const RECENT_CHEW = 35;

/** 한 프레임을 건너뛰어도 튀지 않게, 느린 프레임은 이만큼까지만 센다(초) */
const MAX_FRAME = 1 / 20;
/** 계산을 잘게 나누는 간격(초). 크게 잡으면 스프링이 발산한다 */
const SUBSTEP = 1 / 240;

/** 시간이 `dt`초 흐른 뒤의 위치와 속도 */
export function stepSpring(from: Motion, target: number, spring: Pick<Spring, "stiffness" | "damping">, dt: number): Motion {
    let { pos, vel } = from;
    let left = clamp(dt, 0, MAX_FRAME);
    while (left > 1e-9) {
        const h = Math.min(left, SUBSTEP);
        vel += (-spring.stiffness * (pos - target) - spring.damping * vel) * h;
        pos += vel * h;
        left -= h;
    }
    return { pos, vel };
}

/** 목표에 붙었는가 — 위치와 속도가 모두 눈에 안 띌 만큼 작다 */
export const isSettled = (motion: Motion, target: number): boolean =>
    Math.abs(motion.pos - target) < 0.0005 && Math.abs(motion.vel) < 0.005;

/** 끝 카드를 넘겨 끌 때 손을 따라오는 정도. 많이 끌수록 덜 따라와 `limit` 카드 너비에 가까워질 뿐 넘지 않는다 */
export function rubberBand(pos: number, count: number, limit = 0.45): number {
    const last = Math.max(0, count - 1);
    const over = pos < 0 ? -pos : pos > last ? pos - last : 0;
    if (over === 0) return pos;
    const resisted = limit * (1 - 1 / (over / limit + 1));
    return pos < 0 ? -resisted : last + resisted;
}

/** 손가락이 `deltaPx` 움직였을 때의 위치. `pagePx`는 카드 한 장을 넘기는 데 필요한 거리 */
export function dragPosition(startPos: number, deltaPx: number, pagePx: number, count: number): number {
    if (pagePx <= 0) return startPos;
    // 끌기를 시작할 때 이미 끝을 넘어 있었다면(튕기는 중에 잡은 경우) 그 위치에서 이어서 끈다
    const raw = startPos - deltaPx / pagePx;
    return rubberBand(raw, count);
}

/**
 * 손을 뗐을 때 어느 카드에 붙을지. 속도를 조금 앞으로 내다보고(`lookAhead`초), 한 번에 한 장만 넘긴다.
 * 빠르게 쳐도 두 장 넘어가지 않게 해서 '한 장씩' 넘기는 맛을 지킨다.
 */
export function settleTarget(motion: Motion, startIndex: number, count: number, lookAhead = 0.18): number {
    const projected = Math.round(motion.pos + motion.vel * lookAhead);
    const near = clamp(projected, startIndex - 1, startIndex + 1);
    return clamp(near, 0, Math.max(0, count - 1));
}

/** 손가락 속도(카드/초)를 부드럽게 이어 받는다. 새 값을 `weight` 만큼 섞는다 */
export function blendVelocity(previous: number, sample: number, weight = 0.5): number {
    return previous * (1 - weight) + sample * weight;
}

/** 움직이는 방향으로 늘어나는 비율(0 이상). 속도가 빠를수록 늘고 `jelly`가 0이면 늘지 않는다 */
export function stretchOf(velocity: number, jelly: number): number {
    return Math.min(0.14, Math.abs(velocity) * 0.035) * clamp(jelly, 0, 1);
}
