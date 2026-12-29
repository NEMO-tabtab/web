import { describe, expect, it } from "vitest";

import {
    CAP_CHOICES,
    DEFAULT_CAP,
    DEFAULT_DURATION,
    DEFAULT_TAPS_PER_CREDIT,
    DOZE_MS,
    DURATION_CHOICES,
    OPEN_CHEER_MS,
    STALL,
    SURPRISE_MS,
    TAPS_PER_CREDIT_CHOICES,
    TOTAL_MB,
    boxLook,
    canEarn,
    countTap,
    creditsFor,
    crossedCredit,
    isCapped,
    isStalled,
    phaseAt,
    progressAt,
    receivedMb,
    secondsLeft,
    settle,
    tapsToNext,
    totalMs,
} from "./waitBox";

const rule = { tapsPerCredit: 10, cap: 3 };

describe("기본값", () => {
    it("고를 수 있는 값 안에 있다", () => {
        expect(DURATION_CHOICES).toContain(DEFAULT_DURATION);
        expect(TAPS_PER_CREDIT_CHOICES).toContain(DEFAULT_TAPS_PER_CREDIT);
        expect(CAP_CHOICES).toContain(DEFAULT_CAP);
    });
});

describe("받기 흉내", () => {
    const plan = { durationMs: 30_000, stall: false };
    const stalling = { durationMs: 30_000, stall: true };

    it("지난 시간에 비례해 받고, 0과 1을 넘지 않는다", () => {
        expect(progressAt(-5, plan)).toBe(0);
        expect(progressAt(0, plan)).toBe(0);
        expect(progressAt(15_000, plan)).toBeCloseTo(0.5);
        expect(progressAt(30_000, plan)).toBe(1);
        expect(progressAt(99_000, plan)).toBe(1);
    });

    it("멈춤을 켜면 40% 지점에서 6초 머물렀다 이어 받는다", () => {
        const start = 30_000 * STALL.at;
        expect(progressAt(start, stalling)).toBeCloseTo(STALL.at);
        expect(progressAt(start + 3_000, stalling)).toBeCloseTo(STALL.at);
        expect(isStalled(start + 3_000, stalling)).toBe(true);
        expect(isStalled(start + STALL.ms + 1, stalling)).toBe(false);
        expect(progressAt(start + STALL.ms + 3_000, stalling)).toBeCloseTo(0.5);
        expect(totalMs(stalling)).toBe(36_000);
        expect(phaseAt(35_999, stalling)).toBe("waiting");
        expect(phaseAt(36_000, stalling)).toBe("open");
    });

    it("멈춤을 끄면 멈추지 않는다", () => {
        expect(isStalled(12_500, plan)).toBe(false);
        expect(totalMs(plan)).toBe(30_000);
    });

    it("다 받으면 열린다", () => {
        expect(phaseAt(29_999, plan)).toBe("waiting");
        expect(phaseAt(30_000, plan)).toBe("open");
    });

    it("남은 시간과 받은 크기를 셈한다", () => {
        expect(secondsLeft(0, plan)).toBe(30);
        expect(secondsLeft(29_100, plan)).toBe(1);
        expect(secondsLeft(40_000, plan)).toBe(0);
        expect(receivedMb(0)).toBe(0);
        expect(receivedMb(0.5)).toBe(30.5);
        expect(receivedMb(1)).toBe(TOTAL_MB);
        expect(receivedMb(2)).toBe(TOTAL_MB);
    });

    it("받는 속도는 친 횟수와 상관없다 — 셈에 친 횟수가 들어가지 않는다", () => {
        // progressAt 은 (지난 시간, 계획) 둘만 받는다. 상자를 쳐서 받는 시간을 늘리거나 줄일 길이 없다
        expect(progressAt.length).toBe(2);
        expect(phaseAt.length).toBe(2);
    });
});

describe("크레딧", () => {
    it("10번에 하나씩, 상한(3)을 넘지 않는다", () => {
        expect(creditsFor(0, rule)).toBe(0);
        expect(creditsFor(9, rule)).toBe(0);
        expect(creditsFor(10, rule)).toBe(1);
        expect(creditsFor(29, rule)).toBe(2);
        expect(creditsFor(30, rule)).toBe(3);
        expect(creditsFor(500, rule)).toBe(3);
    });

    it("상한까지 받았는지와 다음까지 남은 횟수", () => {
        expect(tapsToNext(0, rule)).toBe(10);
        expect(tapsToNext(7, rule)).toBe(3);
        expect(tapsToNext(10, rule)).toBe(10);
        expect(isCapped(29, rule)).toBe(false);
        expect(isCapped(30, rule)).toBe(true);
        expect(tapsToNext(30, rule)).toBeNull();
    });

    it("크레딧이 늘어나는 순간만 '+1'이다", () => {
        expect(crossedCredit(9, 10, rule)).toBe(true);
        expect(crossedCredit(10, 11, rule)).toBe(false);
        expect(crossedCredit(29, 30, rule)).toBe(true);
        // 상한 뒤에는 쳐도 늘지 않는다
        expect(crossedCredit(39, 40, rule)).toBe(false);
    });

    it("다른 설정도 같은 규칙이다", () => {
        expect(creditsFor(25, { tapsPerCredit: 5, cap: 5 })).toBe(5);
        expect(creditsFor(40, { tapsPerCredit: 20, cap: 1 })).toBe(1);
        expect(creditsFor(10, { tapsPerCredit: 10, cap: 0 })).toBe(0);
    });

    it("받는 중에만 센다", () => {
        expect(countTap(4, "waiting")).toBe(5);
        expect(countTap(4, "open")).toBe(4);
    });

    it("로그인하지 않았거나 이미 받은 계정은 크레딧을 받지 않는다", () => {
        const base = { taps: 25, rule, onceOnly: true, alreadyRewarded: false };
        expect(settle({ ...base, signedIn: true })).toEqual({ credits: 2, reason: "ok" });
        expect(settle({ ...base, signedIn: false })).toEqual({ credits: 0, reason: "signedOut" });
        expect(settle({ ...base, signedIn: true, alreadyRewarded: true })).toEqual({ credits: 0, reason: "already" });
        // 처음 한 번만 주기를 끄면 다시 받는다
        expect(settle({ ...base, signedIn: true, onceOnly: false, alreadyRewarded: true }).credits).toBe(2);
        expect(canEarn({ signedIn: false, onceOnly: false, alreadyRewarded: false })).toBe(false);
        expect(canEarn({ signedIn: true, onceOnly: true, alreadyRewarded: true })).toBe(false);
        expect(canEarn({ signedIn: true, onceOnly: true, alreadyRewarded: false })).toBe(true);
    });
});

describe("네모의 모습", () => {
    it("받는 동안은 닫힌 상자 — 치지 않으면 졸고, 치면 놀랐다가 열리기를 기다린다", () => {
        expect(boxLook({ phase: "waiting", sinceTapMs: null, sinceOpenMs: null })).toEqual({ pose: "sleep" });
        expect(boxLook({ phase: "waiting", sinceTapMs: 0, sinceOpenMs: null })).toEqual({
            pose: "stand",
            expression: "surprised",
        });
        expect(boxLook({ phase: "waiting", sinceTapMs: SURPRISE_MS, sinceOpenMs: null })).toEqual({
            pose: "stand",
            expression: "expect",
        });
        expect(boxLook({ phase: "waiting", sinceTapMs: DOZE_MS, sinceOpenMs: null })).toEqual({ pose: "sleep" });
    });

    it("다 받으면 속을 연 상자 — 처음엔 신나고 곧 기뻐한다", () => {
        expect(boxLook({ phase: "open", sinceTapMs: 0, sinceOpenMs: 0 })).toEqual({
            pose: "empty",
            expression: "excited",
        });
        expect(boxLook({ phase: "open", sinceTapMs: null, sinceOpenMs: OPEN_CHEER_MS })).toEqual({
            pose: "empty",
            expression: "happy",
        });
    });
});
