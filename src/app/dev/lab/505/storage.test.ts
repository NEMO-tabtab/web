import { describe, expect, it } from "vitest";

import {
    DEFAULT_PREFS,
    MAX_RUNS,
    START_BALANCE,
    addRun,
    defaultSaved,
    parsePrefs,
    parseSaved,
    serializeSaved,
    summarizeRuns,
    type Run,
    type Saved,
} from "./storage";

const run = (overrides: Partial<Run> = {}): Run => ({
    at: 1,
    mode: "hand",
    ms: 2000,
    notches: 4,
    turns: 1,
    size: 300,
    sound: false,
    haptics: true,
    voice: "plastic",
    ...overrides,
});

describe("저장된 설정 읽기", () => {
    it("비었거나 깨졌으면 처음 값이다 — 소리는 꺼져 있고, 진동은 켜져 있고, 로그인한 사람처럼 보인다", () => {
        for (const raw of [null, "", "{", "[]", "123", '"x"', "null"]) {
            const saved = parseSaved(raw);
            expect(saved, String(raw)).toEqual(defaultSaved());
        }
        const first = defaultSaved();
        expect(first.prefs).toEqual(DEFAULT_PREFS);
        expect(first.prefs.sound).toBe(false);
        expect(first.prefs.haptics).toBe(true);
        expect(first.prefs.signedIn).toBe(true);
        expect(first.balance).toBe(START_BALANCE);
        expect(first.gachas).toBe(0);
        expect(first.earned).toBeNull();
        expect(first.prefs.capOn).toBe(true);
        expect(first.prefs.cost).toBe(2);
        expect(first.prefs.earn).toBe(1);
        expect(first.owned).toEqual({});
    });

    it("처음 값은 매번 새로 만들어진다(바꿔도 다음에 영향이 없다)", () => {
        const a = defaultSaved();
        a.prefs.sound = true;
        a.owned.seoul = 3;
        expect(defaultSaved().prefs.sound).toBe(false);
        expect(defaultSaved().owned).toEqual({});
    });

    it("쓸 수 없는 값은 그 칸만 처음 값으로 돌리고 나머지는 살린다", () => {
        const prefs = parsePrefs({
            flow: "나쁜",
            earn: 9,
            capOn: "켜짐",
            sound: "켜짐",
            voice: "piano",
            volume: "huge",
            haptics: false,
            words: 1,
            notches: 5,
            turns: 2,
            size: 999,
            cost: 2,
            signedIn: false,
        });
        expect(prefs).toEqual({ ...DEFAULT_PREFS, haptics: false, signedIn: false });
    });

    it("고를 수 있는 값은 그대로 받는다", () => {
        const prefs = parsePrefs({
            sound: true,
            voice: "chime",
            volume: "large",
            haptics: false,
            words: false,
            notches: 8,
            turns: 1.5,
            size: 380,
            cost: 5,
            earn: 3,
            capOn: false,
            signedIn: false,
        });
        expect(prefs).toEqual({
            sound: true,
            voice: "chime",
            volume: "large",
            haptics: false,
            words: false,
            notches: 8,
            turns: 1.5,
            size: 380,
            cost: 5,
            earn: 3,
            capOn: false,
            signedIn: false,
        });
    });

    it("잔액·모은 가챠·오늘 받은 크레딧·모은 카드·뽑은 횟수도 다듬는다", () => {
        const saved = parseSaved(
            JSON.stringify({
                balance: -4,
                gachas: -2,
                earned: { day: "어제", amount: 3 },
                owned: { seoul: 2, nope: 9, busan: 0 },
                pulls: 1.5,
                prefs: null,
                runs: 7,
            }),
        );
        expect(saved.balance).toBe(START_BALANCE);
        expect(saved.gachas).toBe(0);
        expect(saved.earned).toBeNull();
        expect(saved.owned).toEqual({ seoul: 2 });
        expect(saved.pulls).toBe(0);
        expect(saved.runs).toEqual([]);
        expect(saved.prefs).toEqual(DEFAULT_PREFS);
    });

    it("저장했다 읽으면 그대로다", () => {
        const saved: Saved = {
            prefs: { ...DEFAULT_PREFS, sound: true, voice: "wood", size: 380 },
            balance: 12,
            gachas: 7,
            earned: { day: "2026-12-16", amount: 4 },
            owned: { seoul: 2, jeju: 1 },
            pulls: 5,
            runs: [run({ at: 1 }), run({ at: 2, mode: "skip", ms: 0 })],
        };
        expect(parseSaved(serializeSaved(saved))).toEqual(saved);
    });
});

describe("옛 저장 읽기", () => {
    it("'등록한 뒤' 흐름이 있던 때의 저장도 그대로 읽는다 — 없어진 칸은 버린다", () => {
        const before = JSON.stringify({
            version: 1,
            prefs: { flow: "register", sound: true, voice: "wood", volume: "medium", cost: 3 },
            balance: 4,
            owned: { seoul: 1 },
            pulls: 2,
            runs: [
                {
                    at: 3,
                    mode: "hand",
                    ms: 1800,
                    flow: "register",
                    notches: 4,
                    turns: 1,
                    size: 300,
                    sound: true,
                    haptics: true,
                    voice: "wood",
                },
            ],
        });
        const saved = parseSaved(before);
        expect(saved.prefs).toMatchObject({ sound: true, voice: "wood", cost: 3, earn: DEFAULT_PREFS.earn });
        expect(Object.keys(saved.prefs)).not.toContain("flow");
        expect(saved.balance).toBe(4);
        expect(saved.gachas).toBe(0);
        expect(saved.owned).toEqual({ seoul: 1 });
        expect(saved.runs).toHaveLength(1);
        expect(Object.keys(saved.runs[0])).not.toContain("flow");
    });
});

describe("기록", () => {
    it("이상한 기록은 버리고 쓸 수 있는 것만 남긴다", () => {
        const good = run({ at: 5 });
        const raw = JSON.stringify({
            runs: [
                good,
                { ...good, mode: "auto" },
                { ...good, ms: -1 },
                { ...good, ms: 999999 },
                { ...good, voice: "piano" },
                { ...good, at: "어제" },
                "문자열",
                null,
            ],
        });
        expect(parseSaved(raw).runs).toEqual([good]);
    });

    it(`${MAX_RUNS}개를 넘으면 오래된 것부터 버린다`, () => {
        let runs: Run[] = [];
        for (let i = 0; i < MAX_RUNS + 5; i++) runs = addRun(runs, run({ at: i }));
        expect(runs).toHaveLength(MAX_RUNS);
        expect(runs[0].at).toBe(5);
        expect(runs.at(-1)?.at).toBe(MAX_RUNS + 4);
        // 저장소에서 읽을 때도 같다
        const raw = JSON.stringify({ runs: Array.from({ length: 50 }, (_, i) => run({ at: i })) });
        expect(parseSaved(raw).runs).toHaveLength(MAX_RUNS);
    });

    it("더해도 원래 목록을 바꾸지 않는다", () => {
        const before = [run({ at: 1 })];
        addRun(before, run({ at: 2 }));
        expect(before).toHaveLength(1);
    });

    it("손으로 돌린 시간의 평균·가장 빠른·가장 느린 것과 그냥 열기 횟수를 센다", () => {
        const summary = summarizeRuns([
            run({ ms: 1500 }),
            run({ ms: 2500 }),
            run({ ms: 4000 }),
            run({ mode: "skip", ms: 0 }),
        ]);
        expect(summary.hand).toEqual({ count: 3, avgMs: 2667, fastestMs: 1500, slowestMs: 4000 });
        expect(summary.skip.count).toBe(1);
    });

    it("기록이 없으면 평균은 없다", () => {
        expect(summarizeRuns([])).toEqual({
            hand: { count: 0, avgMs: null, fastestMs: null, slowestMs: null },
            skip: { count: 0 },
        });
    });
});
