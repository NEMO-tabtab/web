import { describe, expect, it } from "vitest";

import { DEFAULT_PREFS, EMPTY_STATE, RUN_LIMIT, STORAGE_KEY, finishRun, parseState, type Run } from "./storage";

const run = (credits: number, at = 1): Run => ({
    at,
    durationS: 30,
    stall: false,
    taps: credits * 10,
    credits,
    tapsPerCredit: 10,
    cap: 3,
    signedIn: true,
});

describe("시험 화면의 저장 칸", () => {
    it("이름이 시험 화면 것이다 — 사용자의 기록과 섞이지 않는다", () => {
        expect(STORAGE_KEY.startsWith("nemo-lab:")).toBe(true);
    });

    it("처음 값은 기본 설정이고, 처음 한 번만 주기는 꺼져 있다(여러 번 시험하려고)", () => {
        expect(parseState(null)).toEqual(EMPTY_STATE);
        expect(EMPTY_STATE.prefs).toEqual(DEFAULT_PREFS);
        expect(DEFAULT_PREFS.onceOnly).toBe(false);
        expect(DEFAULT_PREFS.signedIn).toBe(true);
    });

    it("깨진 값은 처음 값으로 돌아간다", () => {
        expect(parseState("{")).toEqual(EMPTY_STATE);
        expect(parseState("[]")).toEqual(EMPTY_STATE);
        expect(parseState('"text"')).toEqual(EMPTY_STATE);
    });

    it("고를 수 없는 값은 기본값으로 바꾼다", () => {
        const state = parseState(
            JSON.stringify({
                prefs: { durationS: 7, tapsPerCredit: 10, cap: 99, stall: "yes", signedIn: false },
                balance: -3,
                rewarded: "no",
            }),
        );
        expect(state.prefs.durationS).toBe(DEFAULT_PREFS.durationS);
        expect(state.prefs.tapsPerCredit).toBe(10);
        expect(state.prefs.cap).toBe(DEFAULT_PREFS.cap);
        expect(state.prefs.stall).toBe(false);
        expect(state.prefs.signedIn).toBe(false);
        expect(state.balance).toBe(0);
        expect(state.rewarded).toBe(false);
    });

    it("기록은 왕복하고, 깨진 줄은 버리고, 정한 수만 남긴다", () => {
        const runs = Array.from({ length: RUN_LIMIT + 3 }, (_, index) => run(1, index + 1));
        const state = parseState(JSON.stringify({ ...EMPTY_STATE, runs: [{ at: "x" }, ...runs] }));
        expect(state.runs).toHaveLength(RUN_LIMIT);
        expect(state.runs[0]).toEqual(run(1, 1));
    });

    it("받기를 마치면 잔액에 더하고 받았다고 적는다", () => {
        const after = finishRun(EMPTY_STATE, run(2));
        expect(after.balance).toBe(2);
        expect(after.rewarded).toBe(true);
        expect(after.runs).toHaveLength(1);
        // 크레딧 없이 끝난 기록은 '받았다'로 적지 않는다
        const none = finishRun(EMPTY_STATE, run(0));
        expect(none.rewarded).toBe(false);
        expect(parseState(JSON.stringify(after))).toEqual(after);
    });
});
