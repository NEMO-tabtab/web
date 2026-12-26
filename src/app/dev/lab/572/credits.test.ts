import { describe, expect, it } from "vitest";

import {
    BALANCE_PRESETS,
    COPY,
    DAILY_CAP,
    PULL_COST,
    deltaText,
    earn,
    earnLine,
    grantFor,
    initialState,
    profileBalance,
    pull,
    pullGate,
    sampleHistory,
} from "./credits";

describe("크레딧을 받는 순간 (#572)", () => {
    it("가챠 하나에 1크레딧, 하루 10크레딧을 넘지 않는다", () => {
        expect(grantFor({ loggedIn: true, todayEarned: 0 }, 1)).toBe(1);
        expect(grantFor({ loggedIn: true, todayEarned: 0 }, 3)).toBe(3);
        expect(grantFor({ loggedIn: true, todayEarned: 9 }, 3)).toBe(1);
        expect(grantFor({ loggedIn: true, todayEarned: DAILY_CAP }, 1)).toBe(0);
    });

    it("로그인하지 않으면 받지 않는다", () => {
        expect(grantFor({ loggedIn: false, todayEarned: 0 }, 3)).toBe(0);
    });

    it("받은 것이 없으면 반응 카드에 줄이 없다 — 한도에 닿아도 아무것도 뜨지 않는다", () => {
        expect(earnLine(0)).toBeNull();
        expect(earnLine(1)).toBe("크레딧 1개를 받았어요");
        expect(earnLine(3)).toBe("크레딧 3개를 받았어요");
    });

    it("받으면 잔액·오늘 받은 수·내역이 함께 바뀐다", () => {
        const start = initialState(7);
        const { state, granted } = earn(start, 1, "인형 키링 기록", 1);
        expect(granted).toBe(1);
        expect(state.balance).toBe(8);
        expect(state.todayEarned).toBe(1);
        expect(state.history[0]).toEqual({ id: 1, label: "인형 키링 기록", delta: 1, when: "방금" });
    });

    it("한도에 닿았으면 아무것도 바뀌지 않는다", () => {
        const start = { ...initialState(7), todayEarned: DAILY_CAP };
        const { state, granted } = earn(start, 1, "인형 키링 기록", 1);
        expect(granted).toBe(0);
        expect(state).toBe(start);
    });
});

describe("잔액을 보이는 곳 (#572)", () => {
    it("로그인하지 않으면 프로필 카드에 크레딧 줄이 없다", () => {
        expect(profileBalance({ loggedIn: false, balance: 7 })).toBeNull();
        expect(profileBalance({ loggedIn: true, balance: 0 })).toBe(0);
    });

    it("시험 잔액은 0·7·128", () => {
        expect([...BALANCE_PRESETS]).toEqual([0, 7, 128]);
    });

    it("견본 내역은 잔액 0이면 비어 있고, 아니면 있다", () => {
        expect(sampleHistory(0)).toEqual([]);
        expect(sampleHistory(7).length).toBeGreaterThan(0);
        expect(sampleHistory(128).length).toBeGreaterThan(sampleHistory(7).length);
    });

    it("내역의 숫자는 +와 −로", () => {
        expect(deltaText(1)).toBe("+1");
        expect(deltaText(-PULL_COST)).toBe("−2");
    });
});

describe("쓰는 곳 — 네모 도감 뽑기 (#572)", () => {
    it("2크레딧이 있어야 뽑는다", () => {
        expect(pullGate(0).ok).toBe(false);
        expect(pullGate(1).ok).toBe(false);
        expect(pullGate(2).ok).toBe(true);
    });

    it("뽑으면 2크레딧이 빠지고 내역에 남는다", () => {
        const next = pull(initialState(7), 9);
        expect(next?.balance).toBe(5);
        expect(next?.history[0]).toMatchObject({ label: "네모 도감 뽑기", delta: -2 });
    });

    it("모자라거나 로그인하지 않았으면 뽑지 않는다", () => {
        expect(pull(initialState(1), 9)).toBeNull();
        expect(pull(initialState(7, false), 9)).toBeNull();
    });
});

describe("문구 (#572)", () => {
    const texts = [...Object.values(COPY), earnLine(1) ?? "", (pullGate(0) as { reason: string }).reason];

    it("재촉하거나 더 받는 길을 약속하지 않는다(결정 기록 0013)", () => {
        for (const text of texts) {
            expect(text).not.toMatch(/모으면|더 모아|조금만 더|놓치|서둘러|지금 바로/);
        }
    });

    it("모자랄 때의 까닭은 받는 법을 말하지 않는다", () => {
        expect(COPY.pullBlocked).not.toMatch(/기록하면|받아요|받을 수/);
    });

    it("크레딧 자리에 포인트를 섞지 않는다", () => {
        for (const text of texts) expect(text).not.toContain("포인트");
    });
});
