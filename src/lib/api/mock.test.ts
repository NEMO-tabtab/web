import { afterEach, describe, expect, it, vi } from "vitest";

import { createMockFetch } from "./mock";

const BASE = "https://api.test";

afterEach(() => {
    vi.useRealTimers();
});

const get = (mock: ReturnType<typeof createMockFetch>, path: string, init?: RequestInit) =>
    mock(`${BASE}${path}`, { method: "GET", ...init });

/** 가입 요청. 본문은 서버처럼 multipart 의 dto 파트에 JSON 으로 담는다 */
function signup(mock: ReturnType<typeof createMockFetch>, loginId: string) {
    const form = new FormData();
    form.append("dto", new Blob([JSON.stringify({ loginId, name: "네모" })], { type: "application/json" }));
    return mock(`${BASE}/api/user/insert`, { method: "POST", body: form });
}

describe("잠든 서버 흉내 (#307)", () => {
    it("처음 받은 요청이 깨어날 때까지 붙잡히고, 그 사이 온 요청도 함께 기다린다", async () => {
        vi.useFakeTimers();
        const mock = createMockFetch({ delayMs: 0, sleepMs: 60_000 });
        const answered: string[] = [];

        void get(mock, "/api/health").then(() => answered.push("첫 요청"));
        await vi.advanceTimersByTimeAsync(10_000);
        void get(mock, "/api/user/checkId?loginId=nemo01").then(() => answered.push("두 번째"));

        await vi.advanceTimersByTimeAsync(49_000);
        expect(answered).toEqual([]);

        await vi.advanceTimersByTimeAsync(1_000);
        expect(answered).toEqual(["첫 요청", "두 번째"]);
    });

    it("깨어난 뒤에는 바로 답한다", async () => {
        vi.useFakeTimers();
        const mock = createMockFetch({ delayMs: 0, sleepMs: 5_000 });

        const first = get(mock, "/api/health");
        await vi.advanceTimersByTimeAsync(5_000);
        await first;

        const later = await get(mock, "/api/health");
        expect(later.status).toBe(200);
    });

    it("부르는 쪽이 포기하면(abort) 거기서 끝난다", async () => {
        vi.useFakeTimers();
        const mock = createMockFetch({ delayMs: 0, sleepMs: 60_000 });
        const controller = new AbortController();

        const pending = get(mock, "/api/health", { signal: controller.signal }).catch((error: unknown) => error);
        await vi.advanceTimersByTimeAsync(1_000);
        controller.abort();

        expect(await pending).toMatchObject({ name: "AbortError" });
    });

    it("sleepMs 가 없으면 잠들지 않는다", async () => {
        const mock = createMockFetch({ delayMs: 0 });
        expect((await get(mock, "/api/health")).status).toBe(200);
    });
});

describe("늦게 처리한 가입 흉내 (#307)", () => {
    it("`late` 아이디는 첫 가입이 처리되지만 답이 오지 않고, 다시 보내면 이미 쓰는 아이디가 된다", async () => {
        const mock = createMockFetch({ delayMs: 0 });

        await expect(signup(mock, "late")).rejects.toThrow("Failed to fetch");

        const again = await signup(mock, "late");
        expect(again.status).toBe(400);

        const check = await get(mock, "/api/user/checkId?loginId=late");
        expect(((await check.json()) as { data: { isAvailable: boolean } }).data.isAvailable).toBe(false);
    });

    it("다른 아이디는 영향을 받지 않는다", async () => {
        const mock = createMockFetch({ delayMs: 0 });
        await expect(signup(mock, "late")).rejects.toThrow();

        expect((await signup(mock, "nemo01")).status).toBe(200);
    });
});
