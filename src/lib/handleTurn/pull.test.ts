import { describe, expect, it } from "vitest";

import {
    COST_CHOICES,
    DAILY_EARN_CAP,
    DEFAULT_COST,
    DEFAULT_EARN,
    EARN_CHOICES,
    MAX_BALANCE,
    checkGate,
    collectedKinds,
    dayKey,
    drawFrom,
    earn,
    earnWithCap,
    earnedOn,
    expectedPullsToComplete,
    makeRandom,
    oddsOf,
    parseBalance,
    parseOwned,
    receive,
    spend,
    type PoolEntry,
} from "./pull";

/** 가중치가 서로 다른 것 — 계산이 가중치를 제대로 따르는지 보려는 것이다(네모 도감은 모두 같다) */
const POOL: PoolEntry[] = [
    { id: "a", weight: 175 },
    { id: "b", weight: 175 },
    { id: "c", weight: 175 },
    { id: "d", weight: 175 },
    { id: "e", weight: 80 },
    { id: "f", weight: 80 },
    { id: "g", weight: 80 },
    { id: "h", weight: 60 },
];

/** 네모 도감처럼 모두 같은 확률 */
const EQUAL: PoolEntry[] = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => ({ id, weight: 1 }));

describe("동전을 넣을 수 있는가", () => {
    it("로그인하지 않았으면 잔액이 있어도 쓸 수 없다", () => {
        expect(checkGate({ signedIn: false, balance: 10, cost: 1 })).toEqual({ kind: "guest" });
    });

    it("잔액을 모르면(불러오기 전) 쓰지 못하게 한다", () => {
        expect(checkGate({ signedIn: true, balance: null, cost: 1 })).toEqual({ kind: "unknown" });
        expect(checkGate({ signedIn: true, balance: Number.NaN, cost: 1 })).toEqual({ kind: "unknown" });
        expect(checkGate({ signedIn: true, balance: -3, cost: 1 })).toEqual({ kind: "unknown" });
    });

    it("모자라면 얼마나 모자란지 알려 준다", () => {
        expect(checkGate({ signedIn: true, balance: 1, cost: 3 })).toEqual({
            kind: "short",
            balance: 1,
            cost: 3,
            missing: 2,
        });
        expect(checkGate({ signedIn: true, balance: 0, cost: 1 }).kind).toBe("short");
    });

    it("넉넉하면 쓰고 난 뒤의 잔액을 알려 준다 — 딱 맞아도 쓸 수 있다", () => {
        expect(checkGate({ signedIn: true, balance: 5, cost: 3 })).toEqual({
            kind: "ok",
            balance: 5,
            cost: 3,
            after: 2,
        });
        expect(checkGate({ signedIn: true, balance: 3, cost: 3 })).toMatchObject({ kind: "ok", after: 0 });
    });

    it("시험에서 견주는 값에 기본 값이 들어 있다", () => {
        expect(COST_CHOICES).toContain(DEFAULT_COST);
        expect(EARN_CHOICES).toContain(DEFAULT_EARN);
    });

    it("사용자가 정한 값이다 — 가챠 하나에 1크레딧, 한 번 뽑는 데 2크레딧, 하루에 받는 것은 10크레딧까지", () => {
        expect(DEFAULT_EARN).toBe(1);
        expect(DEFAULT_COST).toBe(2);
        expect(DAILY_EARN_CAP).toBe(10);
    });
});

describe("하루에 받을 수 있는 크레딧", () => {
    const today = "2026-12-16";

    it("기기 날짜를 YYYY-MM-DD로 적는다", () => {
        expect(dayKey(new Date(2026, 11, 16, 23, 59, 59))).toBe("2026-12-16");
        expect(dayKey(new Date(2026, 0, 5, 0, 0, 0))).toBe("2026-01-05");
    });

    it("오늘 받은 양은 같은 날의 기록만 센다", () => {
        expect(earnedOn({ day: today, amount: 7 }, today)).toBe(7);
        expect(earnedOn({ day: "2026-12-15", amount: 7 }, today)).toBe(0);
        expect(earnedOn(null, today)).toBe(0);
        expect(earnedOn({ day: today, amount: -3 }, today)).toBe(0);
        expect(earnedOn({ day: today, amount: Number.NaN }, today)).toBe(0);
    });

    it("처음 받으면 받은 양이 기록된다", () => {
        const got = earnWithCap({ balance: 4, record: null, day: today, amount: 1, cap: DAILY_EARN_CAP });
        expect(got).toEqual({ balance: 5, record: { day: today, amount: 1 }, granted: 1, capped: false });
    });

    it("열 개까지는 받고, 그 뒤로는 받지 못한다", () => {
        let balance = 0;
        let record: { day: string; amount: number } | null = null;
        const granted: number[] = [];
        for (let i = 0; i < 12; i++) {
            const got = earnWithCap({ balance, record, day: today, amount: 1, cap: DAILY_EARN_CAP });
            balance = got.balance;
            record = got.record;
            granted.push(got.granted);
        }
        expect(granted).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0]);
        expect(balance).toBe(10);
        expect(record).toEqual({ day: today, amount: 10 });
    });

    it("한도에 걸치면 남은 만큼만 받고 한도에 막혔다고 알린다", () => {
        const got = earnWithCap({ balance: 3, record: { day: today, amount: 9 }, day: today, amount: 3, cap: 10 });
        expect(got).toEqual({ balance: 4, record: { day: today, amount: 10 }, granted: 1, capped: true });
        const none = earnWithCap({ balance: 3, record: { day: today, amount: 10 }, day: today, amount: 1, cap: 10 });
        expect(none).toEqual({ balance: 3, record: { day: today, amount: 10 }, granted: 0, capped: true });
    });

    it("날짜가 바뀌면 다시 받는다", () => {
        const got = earnWithCap({
            balance: 3,
            record: { day: "2026-12-15", amount: 10 },
            day: today,
            amount: 1,
            cap: 10,
        });
        expect(got).toEqual({ balance: 4, record: { day: today, amount: 1 }, granted: 1, capped: false });
    });

    it("한도를 0으로 두면 한도 없이 받는다(시험용)", () => {
        const got = earnWithCap({ balance: 0, record: { day: today, amount: 500 }, day: today, amount: 3, cap: 0 });
        expect(got).toMatchObject({ balance: 3, granted: 3, capped: false });
    });

    it("이상한 양은 받지 않는다 — 한도에 막힌 것도 아니다", () => {
        for (const amount of [0, -2, Number.NaN]) {
            const got = earnWithCap({ balance: 2, record: null, day: today, amount, cap: 10 });
            expect(got, String(amount)).toMatchObject({ balance: 2, granted: 0, capped: false });
        }
    });

    it("잔액의 위쪽 끝에 막혀 덜 늘면 늘어난 만큼만 받은 것으로 센다(한도에 막힌 것은 아니다)", () => {
        const got = earnWithCap({ balance: MAX_BALANCE - 1, record: null, day: today, amount: 3, cap: 10 });
        expect(got).toEqual({ balance: MAX_BALANCE, record: { day: today, amount: 1 }, granted: 1, capped: false });
    });
});

describe("모의 잔액", () => {
    it("쓰면 그만큼 줄고, 모자라면 아무것도 바꾸지 않는다", () => {
        expect(spend(5, 3)).toEqual({ ok: true, balance: 2 });
        expect(spend(3, 3)).toEqual({ ok: true, balance: 0 });
        expect(spend(2, 3)).toEqual({ ok: false });
        expect(spend(Number.NaN, 1)).toEqual({ ok: false });
        expect(spend(5, -1)).toEqual({ ok: false });
    });

    it("채우면 늘고, 위쪽 끝을 넘지 않고, 이상한 값은 0 으로 본다", () => {
        expect(earn(2, 5)).toBe(7);
        expect(earn(998, 5)).toBe(MAX_BALANCE);
        expect(earn(Number.NaN, 5)).toBe(5);
        expect(earn(3, Number.NaN)).toBe(3);
        expect(earn(3, -10)).toBe(0);
    });

    it("저장소에서 읽은 잔액은 정수만 받는다", () => {
        expect(parseBalance(7, 5)).toBe(7);
        expect(parseBalance(0, 5)).toBe(0);
        expect(parseBalance(-1, 5)).toBe(5);
        expect(parseBalance(2.5, 5)).toBe(5);
        expect(parseBalance("7", 5)).toBe(5);
        expect(parseBalance(MAX_BALANCE + 1, 5)).toBe(5);
    });
});

describe("무엇이 나오는가", () => {
    it("확률은 가중치의 몫이고 합이 정확히 100이다", () => {
        const odds = oddsOf(POOL);
        expect(odds.map((entry) => entry.percent)).toEqual([17.5, 17.5, 17.5, 17.5, 8, 8, 8, 6]);
        expect(odds.reduce((sum, entry) => sum + entry.percent, 0)).toBeCloseTo(100, 9);
    });

    it("나누어떨어지지 않아도 합이 100이다(나머지는 큰 쪽부터 0.01씩)", () => {
        const odds = oddsOf([
            { id: "x", weight: 1 },
            { id: "y", weight: 1 },
            { id: "z", weight: 1 },
        ]);
        expect(odds.map((entry) => entry.percent)).toEqual([33.34, 33.33, 33.33]);
        expect(odds.reduce((sum, entry) => Math.round((sum + entry.percent) * 100) / 100, 0)).toBe(100);
    });

    it("가중치가 0 이하인 것은 나오지 않고 확률표에도 없다", () => {
        const pool: PoolEntry[] = [
            { id: "x", weight: 0 },
            { id: "y", weight: 5 },
        ];
        expect(oddsOf(pool)).toEqual([{ id: "y", percent: 100 }]);
        for (let i = 0; i < 50; i++) expect(drawFrom(pool, makeRandom(i)).id).toBe("y");
        expect(oddsOf([])).toEqual([]);
    });

    it("난수의 양 끝에서도 범위 안의 것이 나온다", () => {
        expect(drawFrom(POOL, () => 0).id).toBe("a");
        expect(drawFrom(POOL, () => 0.999999999).id).toBe("h");
        expect(drawFrom(POOL, () => 1).id).toBe("h");
        expect(drawFrom(POOL, () => -1).id).toBe("a");
        expect(() => drawFrom([], () => 0.5)).toThrow();
    });

    it("같은 씨앗이면 같은 순서로 나온다", () => {
        const run = (seed: number) => Array.from({ length: 20 }, (_, i) => drawFrom(POOL, makeRandom(seed + i)).id);
        expect(run(7)).toEqual(run(7));
    });

    it("많이 뽑으면 보여 준 확률에 가깝다(2만 번, ±1%p 안)", () => {
        const random = makeRandom(20261215);
        const counts = new Map<string, number>();
        const draws = 20000;
        for (let i = 0; i < draws; i++) {
            const { id } = drawFrom(POOL, random);
            counts.set(id, (counts.get(id) ?? 0) + 1);
        }
        for (const entry of oddsOf(POOL)) {
            const seen = ((counts.get(entry.id) ?? 0) / draws) * 100;
            expect(Math.abs(seen - entry.percent), entry.id).toBeLessThan(1);
        }
    });
});

describe("네모 도감 — 모두 같은 확률이고 중복이 있다", () => {
    it("여덟 가지면 각각 12.5%이고 합이 100이다", () => {
        const odds = oddsOf(EQUAL);
        expect(odds.map((entry) => entry.percent)).toEqual([12.5, 12.5, 12.5, 12.5, 12.5, 12.5, 12.5, 12.5]);
        expect(odds.reduce((sum, entry) => sum + entry.percent, 0)).toBe(100);
    });

    it("열여섯 가지(시·도 키링)면 각각 6.25%이고 합이 100이다", () => {
        const sixteen: PoolEntry[] = Array.from({ length: 16 }, (_, index) => ({ id: `item-${index}`, weight: 1 }));
        const odds = oddsOf(sixteen);
        expect(odds.map((entry) => entry.percent)).toEqual(Array(16).fill(6.25));
        expect(odds.reduce((sum, entry) => sum + entry.percent, 0)).toBe(100);
    });

    it("앞에 나온 것과 상관없이 뽑는다 — 같은 것이 연달아 나올 수 있다", () => {
        // 난수가 같은 자리를 가리키면 같은 것이 몇 번이든 나온다(뽑은 것을 빼지 않는다)
        const ids = Array.from({ length: 5 }, () => drawFrom(EQUAL, () => 0.3).id);
        expect(new Set(ids).size).toBe(1);
    });

    it("2만 번을 뽑으면 모든 종류가 12.5% 가까이 나오고, 중복도 자주 나온다", () => {
        const random = makeRandom(20261216);
        const counts = new Map<string, number>();
        const draws = 20000;
        let owned = {} as Record<string, number>;
        let duplicates = 0;
        for (let i = 0; i < draws; i++) {
            const { id } = drawFrom(EQUAL, random);
            counts.set(id, (counts.get(id) ?? 0) + 1);
            const got = receive(owned, id);
            if (!got.isNew) duplicates += 1;
            owned = got.owned;
        }
        for (const entry of oddsOf(EQUAL)) {
            const seen = ((counts.get(entry.id) ?? 0) / draws) * 100;
            expect(Math.abs(seen - 12.5), entry.id).toBeLessThan(1);
        }
        // 여덟 가지를 모으고 나면 이후 뽑기는 모두 중복이다 — 처음 여덟 종류 말고는 전부
        expect(duplicates).toBe(draws - 8);
    });

    it("다 모으는 데 걸리는 평균 횟수는 n × (1 + 1/2 + … + 1/n)이다", () => {
        expect(expectedPullsToComplete(1)).toBe(1);
        expect(expectedPullsToComplete(2)).toBeCloseTo(3, 9);
        expect(expectedPullsToComplete(8)).toBeCloseTo(21.742857, 5);
        expect(expectedPullsToComplete(12)).toBeCloseTo(37.2385, 3);
        expect(expectedPullsToComplete(16)).toBeCloseTo(54.0917, 3);
        expect(expectedPullsToComplete(0)).toBe(0);
        expect(expectedPullsToComplete(-3)).toBe(0);
        expect(expectedPullsToComplete(2.5)).toBe(0);
    });

    it("계산한 평균이 실제로 뽑아 본 평균과 맞는다(여덟 가지, 2천 번 해 본 평균이 ±2 안)", () => {
        const random = makeRandom(8128);
        const rounds = 2000;
        let total = 0;
        for (let round = 0; round < rounds; round++) {
            let owned = {} as Record<string, number>;
            let pulls = 0;
            while (
                collectedKinds(
                    owned,
                    EQUAL.map((entry) => entry.id),
                ) < EQUAL.length
            ) {
                owned = receive(owned, drawFrom(EQUAL, random).id).owned;
                pulls += 1;
            }
            total += pulls;
        }
        expect(Math.abs(total / rounds - expectedPullsToComplete(EQUAL.length))).toBeLessThan(2);
    });
});

describe("모은 것", () => {
    it("처음 받으면 새것, 또 받으면 개수가 늘고 새것이 아니다", () => {
        const first = receive({}, "a");
        expect(first).toEqual({ owned: { a: 1 }, isNew: true, count: 1 });
        const second = receive(first.owned, "a");
        expect(second).toEqual({ owned: { a: 2 }, isNew: false, count: 2 });
        // 원래 값을 바꾸지 않는다
        expect(first.owned).toEqual({ a: 1 });
    });

    it("저장소에서 읽을 때 모르는 이름과 이상한 개수는 버린다", () => {
        const ids = ["a", "b", "c"];
        expect(parseOwned({ a: 2, b: 0, c: -1, z: 5 }, ids)).toEqual({ a: 2 });
        expect(parseOwned({ a: 1.5, b: "3", c: 10000 }, ids)).toEqual({});
        expect(parseOwned(null, ids)).toEqual({});
        expect(parseOwned([1, 2], ids)).toEqual({});
        expect(parseOwned("a", ids)).toEqual({});
    });

    it("모은 종류의 수를 센다", () => {
        expect(collectedKinds({ a: 3, c: 1 }, ["a", "b", "c", "d"])).toBe(2);
        expect(collectedKinds({}, ["a"])).toBe(0);
    });
});
