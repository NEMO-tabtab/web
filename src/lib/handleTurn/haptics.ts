/*
 * 가챠 손잡이를 돌릴 때의 진동(#505). 앱은 이미 `navigator.vibrate` 를 쓴다 — 꾹 눌러 오리기 15ms, 바코드 인식 60ms.
 * 안드로이드 크롬에서 되고, 아이폰 사파리는 지원하지 않는 것으로 알고 있다(시험 화면에서 기기마다 확인한다).
 * 짧고 약한 진동이라 한 번에 10ms 안팎이다. 길수록 둔하게 느껴진다.
 */

import type { SoundId } from "./sound";

/** 진동의 길이(ms) */
export const HAPTIC_MS = {
    /** 손잡이가 한 칸 돌 때 */
    tick: 10,
    /** 마지막 칸 */
    lastTick: 18,
    /** 뒤로 돌려 걸쇠가 풀릴 때 */
    back: 6,
    /** 크레딧이 들어갈 때 */
    coin: 12,
    /** 캡슐이 바닥에 닿을 때 */
    drop: 30,
    /** 캡슐이 내려앉아 멈출 때 */
    land: 14,
    /** 캡슐이 열릴 때: 짧게 두 번 */
    open: [12, 40, 20],
    /** 크레딧 없이 돌리려 할 때 */
    locked: 6,
} as const satisfies Record<string, number | readonly number[]>;

/** 이 기기가 진동을 지원하는가 */
export function hapticsSupported(): boolean {
    return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

/** 진동한다. 지원하지 않거나 거절되면 false(아무 일도 없다) */
export function vibrate(pattern: number | readonly number[]): boolean {
    if (!hapticsSupported()) return false;
    try {
        return navigator.vibrate(typeof pattern === "number" ? pattern : [...pattern]);
    } catch {
        return false;
    }
}

/** 소리와 같은 때에 나는 진동의 모양 */
export function hapticFor(id: SoundId, options: { last?: boolean; back?: boolean } = {}): number | readonly number[] {
    switch (id) {
        case "tick":
            return options.back ? HAPTIC_MS.back : options.last ? HAPTIC_MS.lastTick : HAPTIC_MS.tick;
        case "coin":
            return HAPTIC_MS.coin;
        case "drop":
            return HAPTIC_MS.drop;
        case "land":
            return HAPTIC_MS.land;
        case "open":
            return HAPTIC_MS.open;
        case "locked":
            return HAPTIC_MS.locked;
    }
}
