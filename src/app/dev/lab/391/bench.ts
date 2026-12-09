/*
 * 그리기 성능 재기(#391). 목록을 스크롤하는 동안 화면이 갱신되는 간격(ms)을 모아 요약한다.
 * 손글씨형은 선마다 필터를 쓰므로, 많은 줄을 스크롤할 때 버벅이는지 휴대폰에서 직접 재 보려는 것이다.
 */

export interface FrameSummary {
    frames: number;
    /** 평균 간격(ms) */
    averageMs: number;
    /** 초당 평균 갱신 횟수 */
    fps: number;
    /** 느린 쪽 5%의 시작 값(ms) — 대부분의 순간이 이 값보다 빠르다 */
    p95Ms: number;
    /** 가장 느린 한 번(ms) */
    worstMs: number;
    /** 33ms(초당 30번)보다 오래 걸려 눈에 띄게 끊긴 횟수 */
    dropped: number;
}

export const DROPPED_MS = 33;

const round1 = (value: number) => Math.round(value * 10) / 10;

export function summarizeFrames(intervals: readonly number[]): FrameSummary | null {
    const usable = intervals.filter((value) => Number.isFinite(value) && value > 0);
    if (usable.length === 0) return null;
    const sorted = [...usable].sort((a, b) => a - b);
    const total = usable.reduce((sum, value) => sum + value, 0);
    const p95Index = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
    return {
        frames: usable.length,
        averageMs: round1(total / usable.length),
        fps: round1(1000 / (total / usable.length)),
        p95Ms: round1(sorted[p95Index]),
        worstMs: round1(sorted[sorted.length - 1]),
        dropped: usable.filter((value) => value > DROPPED_MS).length,
    };
}

export const ROW_COUNTS = [30, 60, 120] as const;
export type RowCount = (typeof ROW_COUNTS)[number];

/** 한 줄에 선이 몇 개 그려지는가(카드, 썸네일, 딱지) */
export const LINES_PER_ROW = 3;

/** 스크롤 시험 시간(ms) */
export const SCROLL_MS = 2500;

/** 시간에 따라 0 에서 1 로 오르내린다 — 위에서 아래로 한 번 쓸고 올라온다 */
export function scrollPosition(elapsed: number, duration: number): number {
    if (duration <= 0) return 0;
    const t = Math.min(1, Math.max(0, elapsed / duration));
    return t < 0.5 ? t * 2 : (1 - t) * 2;
}
