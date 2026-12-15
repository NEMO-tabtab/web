/*
 * 크레딧을 동전처럼 넣고 손잡이를 돌려 캡슐을 뽑는 흐름의 계산(#505).
 *
 * 지금은 시험 화면의 모의 잔액으로만 쓴다. 진짜 크레딧은 서버가 잔액을 갖고(결정 기록 0006),
 * 앱이 보낸 숫자로 잔액을 바꾸지 않는다. 그래서 이 파일의 `spend` 와 `earn` 은 시험용이다 —
 * 앱에 붙일 때는 서버가 차감을 확정하고, 앱은 서버가 돌려준 잔액을 따른다.
 * 손잡이 계산(turn.ts)·소리·진동과 달리, 여기에는 화면도 저장도 없다.
 */

/** 한 번 뽑는 데 드는 크레딧의 시험용 값. 실제 값은 정해지지 않았다 */
export const DEFAULT_COST = 1;
/** 시험 화면에서 견주어 보는 값 */
export const COST_CHOICES = [1, 3, 5] as const;
/** 모의 잔액의 위쪽 끝 */
export const MAX_BALANCE = 999;

/**
 * 동전을 넣을 수 있는가.
 * - guest: 로그인하지 않았다. 크레딧은 로그인한 사람만 갖는다.
 * - unknown: 잔액을 아직 모른다(불러오는 중이거나 불러오지 못했다). 모르면 쓰지 못하게 한다.
 * - short: 잔액이 모자란다.
 */
export type Gate =
    | { kind: "guest" }
    | { kind: "unknown" }
    | { kind: "short"; balance: number; cost: number; missing: number }
    | { kind: "ok"; balance: number; cost: number; after: number };

export function checkGate(input: { signedIn: boolean; balance: number | null; cost: number }): Gate {
    const { signedIn, balance, cost } = input;
    if (!signedIn) return { kind: "guest" };
    if (balance === null || !Number.isFinite(balance) || balance < 0) return { kind: "unknown" };
    if (balance < cost) return { kind: "short", balance, cost, missing: cost - balance };
    return { kind: "ok", balance, cost, after: balance - cost };
}

/** 잔액에서 `cost` 를 뺀다. 모자라면 아무것도 바꾸지 않는다 */
export function spend(balance: number, cost: number): { ok: true; balance: number } | { ok: false } {
    if (!Number.isFinite(balance) || !Number.isFinite(cost) || cost < 0 || balance < cost) return { ok: false };
    return { ok: true, balance: balance - cost };
}

/** 시험용으로 잔액을 채운다(위쪽 끝을 넘지 않는다) */
export function earn(balance: number, amount: number): number {
    const next = (Number.isFinite(balance) ? balance : 0) + (Number.isFinite(amount) ? amount : 0);
    return Math.min(MAX_BALANCE, Math.max(0, Math.floor(next)));
}

/** 이 잔액을 받아들일 수 있는 값인가(저장소에서 읽을 때) */
export function parseBalance(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_BALANCE
        ? value
        : fallback;
}

export type Rarity = "common" | "rare" | "epic";

export const RARITIES: Record<Rarity, { title: string }> = {
    common: { title: "흔해요" },
    rare: { title: "드물어요" },
    epic: { title: "아주 드물어요" },
};

export interface PoolEntry {
    id: string;
    rarity: Rarity;
    /** 나올 가능성의 크기. 합은 얼마든 상관없다 — 확률은 합에 견준 몫이다 */
    weight: number;
}

/** 같은 값이 나오는 난수(mulberry32, 0 이상 1 미만) */
export function makeRandom(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** 가중치에 따라 하나를 고른다. `random()` 은 0 이상 1 미만이어야 한다 */
export function drawFrom(pool: readonly PoolEntry[], random: () => number): PoolEntry {
    const entries = pool.filter((entry) => entry.weight > 0);
    if (entries.length === 0) throw new Error("뽑을 것이 없다");
    const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
    let point = Math.min(Math.max(random(), 0), 1 - Number.EPSILON) * total;
    for (const entry of entries) {
        if (point < entry.weight) return entry;
        point -= entry.weight;
    }
    return entries[entries.length - 1];
}

/**
 * 화면에 보여 줄 확률(%). 소수 첫째 자리까지이고 합이 정확히 100이다(가장 큰 나머지부터 0.1씩 나눠 준다).
 * 뽑기에는 확률을 보여 주는 것이 기본이다 — 실제로 쓸 때는 확률 표시 규정을 확인해야 한다(확인하지 않았다).
 */
export function oddsOf(pool: readonly PoolEntry[]): { id: string; rarity: Rarity; percent: number }[] {
    const entries = pool.filter((entry) => entry.weight > 0);
    const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
    if (total <= 0) return [];
    const exact = entries.map((entry) => (entry.weight / total) * 1000);
    const tenths = exact.map(Math.floor);
    let left = 1000 - tenths.reduce((sum, value) => sum + value, 0);
    const order = exact
        .map((value, index) => ({ index, rest: value - Math.floor(value) }))
        .sort((a, b) => b.rest - a.rest || a.index - b.index);
    for (const { index } of order) {
        if (left <= 0) break;
        tenths[index] += 1;
        left -= 1;
    }
    return entries.map((entry, index) => ({ id: entry.id, rarity: entry.rarity, percent: tenths[index] / 10 }));
}

/** 가진 것: 이름 → 개수 */
export type Owned = Record<string, number>;

/** 하나를 받는다. 처음이면 isNew */
export function receive(owned: Owned, id: string): { owned: Owned; isNew: boolean; count: number } {
    const count = (owned[id] ?? 0) + 1;
    return { owned: { ...owned, [id]: count }, isNew: count === 1, count };
}

/** 저장소에서 읽은 값을 다듬는다 — 모르는 이름과 이상한 개수는 버린다 */
export function parseOwned(value: unknown, validIds: readonly string[]): Owned {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
    const result: Owned = {};
    for (const id of validIds) {
        const count = (value as Record<string, unknown>)[id];
        if (typeof count === "number" && Number.isInteger(count) && count > 0 && count <= 9999) result[id] = count;
    }
    return result;
}

/** 모은 종류의 수 */
export function collectedKinds(owned: Owned, ids: readonly string[]): number {
    return ids.filter((id) => (owned[id] ?? 0) > 0).length;
}
