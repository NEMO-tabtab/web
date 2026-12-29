/*
 * 손잡이가 한 칸 도는 때와 캡슐이 떨어지는 때의 박자(ms) — 소리와 진동이 눈에 보이는 움직임과 같은 때에 나오게 한다.
 * 값은 globals.css 의 가챠 기계 움직임(#244: gacha-turn · gacha-drop · .gacha-capsule)에서 따왔고,
 * beats.test.ts 가 CSS 와 어긋나지 않았는지 본다. 움직임을 고치면 여기 숫자도 고친다.
 */

/** 캡슐이 나와 떨어지고 튀어 멈추기까지(.gacha-capsule 의 길이) */
export const DROP_MS = 760;
/** gacha-drop 에서 캡슐이 바닥에 닿는 때(전체의 몇 %인가) */
export const DROP_IMPACT = 0.52;
/** 한 번 튀었다가 다시 내려앉아 굴러가 멈추는 때 */
export const DROP_LAND = 0.84;

/** 혼자 도는 기계에서 손잡이가 네 번 도는 데 걸리는 시간(.gacha-handle 의 길이) */
export const AUTO_TURN_MS = 1000;
/** 손잡이가 한 칸 도는 때(전체의 몇 %인가). 딸깍 자리다 */
export const AUTO_TICKS = [0.17, 0.42, 0.67, 0.92] as const;
/** 혼자 도는 기계에서 캡슐이 솟아나기 시작하는 때(.gacha-capsule 의 지연) */
export const AUTO_DROP_DELAY = 940;

/** 손으로 돌릴 때, 마지막 칸을 넘은 뒤 캡슐이 솟아나기까지. 마지막 딸깍과 캡슐이 구분되어 들릴 만큼만 둔다 */
export const HAND_DROP_DELAY = 40;

/** 캡슐이 솟아난 때부터 바닥에 닿기까지 */
export const IMPACT_AT = Math.round(DROP_MS * DROP_IMPACT);
/** 캡슐이 솟아난 때부터 내려앉아 멈추기까지 */
export const LAND_AT = Math.round(DROP_MS * DROP_LAND);

export type BeatKind = "tick" | "impact" | "land" | "end";

export interface Beat {
    /** 시작한 때부터 이만큼(ms) 뒤 */
    at: number;
    kind: BeatKind;
    /** 딸깍이면 몇 번째(1부터)와 마지막인지 */
    index?: number;
    last?: boolean;
}

/** 캡슐이 솟아난 때(`start`)부터의 박자: 바닥에 닿고(툭), 내려앉아 멈추고(톡), 끝난다 */
export function dropBeats(start: number): Beat[] {
    return [
        { at: start + IMPACT_AT, kind: "impact" },
        { at: start + LAND_AT, kind: "land" },
        { at: start + DROP_MS, kind: "end" },
    ];
}

/** 혼자 도는 기계의 처음부터 끝까지 박자 */
export function autoBeats(): Beat[] {
    const ticks: Beat[] = AUTO_TICKS.map((fraction, i) => ({
        at: Math.round(AUTO_TURN_MS * fraction),
        kind: "tick",
        index: i + 1,
        last: i === AUTO_TICKS.length - 1,
    }));
    return [...ticks, ...dropBeats(AUTO_DROP_DELAY)];
}
