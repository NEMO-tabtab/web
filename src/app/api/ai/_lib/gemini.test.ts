import { beforeEach, describe, expect, it, vi } from "vitest";

import {
    GeminiError,
    cooldownMs,
    generateJsonWithFallback,
    parseQuotaHint,
    resetModelCooldowns,
    type ModelStep,
} from "./gemini";

const STEPS: ModelStep[] = [
    { model: "high", timeoutMs: 12_000 },
    { model: "lite", timeoutMs: 15_000 },
];

const answerBody = (answer: unknown) =>
    JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] });

/** 주소에 든 모델 이름으로 답을 가르는 가짜 Gemini */
const fakeGemini = (replies: Record<string, () => Response | Promise<Response>>) =>
    vi.fn<typeof fetch>(async (url) => {
        const model = /models\/([^:]+):/.exec(String(url))?.[1] ?? "";
        const reply = replies[model];
        if (!reply) throw new Error(`묻지 않아야 할 모델: ${model}`);
        return reply();
    });

const OK = (answer: unknown) => () => new Response(answerBody(answer), { status: 200 });
const QUOTA =
    (body: unknown = {}) =>
    () =>
        new Response(JSON.stringify(body), { status: 429 });

const ask = (fetchImpl: typeof fetch, extra: Partial<Parameters<typeof generateJsonWithFallback>[0]> = {}) =>
    generateJsonWithFallback({
        apiKey: "k",
        system: "s",
        user: "u",
        schema: {},
        fetchImpl,
        steps: STEPS,
        budgetMs: 22_000,
        ...extra,
    });

beforeEach(() => {
    resetModelCooldowns();
});

describe("한도 오류가 알려 준 것 읽기", () => {
    it("다시 해 볼 시간과 하루 한도인지를 읽는다", () => {
        expect(
            parseQuotaHint({
                error: {
                    code: 429,
                    details: [
                        {
                            "@type": "type.googleapis.com/google.rpc.QuotaFailure",
                            violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }],
                        },
                        { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "34s" },
                    ],
                },
            }),
        ).toEqual({ daily: true, retryAfterMs: 34_000 });
    });

    it("분당 한도는 하루 한도가 아니다", () => {
        expect(
            parseQuotaHint({
                error: {
                    details: [{ violations: [{ quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier" }] }],
                },
            }),
        ).toEqual({ daily: false });
    });

    it("모양이 달라도 던지지 않고 빈 단서를 돌려준다", () => {
        for (const body of [
            null,
            "x",
            7,
            {},
            { error: null },
            { error: { details: "x" } },
            { error: { details: [null, 3] } },
        ]) {
            expect(parseQuotaHint(body)).toEqual({ daily: false });
        }
    });

    it("쉬는 시간은 알려 준 시간을 따르되 너무 짧거나 길지 않다", () => {
        expect(cooldownMs(undefined)).toBe(60_000);
        expect(cooldownMs({ daily: false, retryAfterMs: 34_000 })).toBe(34_000);
        expect(cooldownMs({ daily: false, retryAfterMs: 500 })).toBe(10_000);
        expect(cooldownMs({ daily: true })).toBe(30 * 60_000);
        expect(cooldownMs({ daily: true, retryAfterMs: 10 * 60 * 60_000 })).toBe(60 * 60_000);
    });
});

describe("모델 두 개 섞어 쓰기", () => {
    it("높은 모델이 답하면 가벼운 모델은 부르지 않는다", async () => {
        const fetchImpl = fakeGemini({ high: OK({ a: 1 }) });

        const result = await ask(fetchImpl);

        expect(result).toEqual({ answer: { a: 1 }, model: "high" });
        expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it("높은 모델의 한도가 차면 같은 요청을 가벼운 모델로 다시 보낸다", async () => {
        const fetchImpl = fakeGemini({ high: QUOTA(), lite: OK({ a: 2 }) });

        const result = await ask(fetchImpl);

        expect(result).toEqual({ answer: { a: 2 }, model: "lite" });
        expect(fetchImpl).toHaveBeenCalledTimes(2);
        // 두 요청의 내용은 같다
        const bodies = fetchImpl.mock.calls.map(([, init]) => init?.body);
        expect(bodies[0]).toBe(bodies[1]);
    });

    it("한도가 찬 모델은 쉬는 동안 건너뛰고, 쉬는 시간이 지나면 다시 묻는다", async () => {
        let clock = 1_000_000;
        const now = () => clock;
        const high = vi.fn(QUOTA({ error: { details: [{ retryDelay: "30s" }] } }));
        const fetchImpl = fakeGemini({ high, lite: OK({ a: 3 }) });

        await ask(fetchImpl, { now });
        expect(high).toHaveBeenCalledTimes(1);

        clock += 20_000;
        await ask(fetchImpl, { now });
        expect(high).toHaveBeenCalledTimes(1);

        clock += 11_000;
        await ask(fetchImpl, { now });
        expect(high).toHaveBeenCalledTimes(2);
    });

    it("두 모델 모두 한도가 차면 한도 오류로 끝난다", async () => {
        const fetchImpl = fakeGemini({ high: QUOTA(), lite: QUOTA() });

        await expect(ask(fetchImpl)).rejects.toMatchObject({ kind: "quota" });
    });

    it("둘 다 쉬는 중이어도 마지막 모델은 한 번 묻는다", async () => {
        const fetchImpl = fakeGemini({ high: QUOTA(), lite: QUOTA() });
        await expect(ask(fetchImpl)).rejects.toBeInstanceOf(GeminiError);
        fetchImpl.mockClear();

        await expect(ask(fetchImpl)).rejects.toMatchObject({ kind: "quota" });

        // 높은 모델은 건너뛰고, 아무것도 묻지 못한 채 끝나지 않도록 가벼운 모델만 묻는다
        expect(fetchImpl).toHaveBeenCalledTimes(1);
        expect(String(fetchImpl.mock.calls[0][0])).toContain("models/lite:");
    });

    it("서버 오류나 시간 초과도 가벼운 모델로 넘어간다. 한도가 아니니 쉬게 하지는 않는다", async () => {
        const high = vi.fn(() => new Response("{}", { status: 503 }));
        const fetchImpl = fakeGemini({ high, lite: OK({ a: 4 }) });

        expect((await ask(fetchImpl)).model).toBe("lite");
        expect((await ask(fetchImpl)).model).toBe("lite");

        expect(high).toHaveBeenCalledTimes(2);
    });

    it("모델이 질문을 거절하면 다른 모델에 다시 묻지 않는다", async () => {
        const fetchImpl = fakeGemini({
            high: () => new Response(JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }), { status: 200 }),
            lite: OK({ a: 5 }),
        });

        await expect(ask(fetchImpl)).rejects.toMatchObject({ kind: "blocked" });
        expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it("높은 모델이 시간을 다 쓰면 가벼운 모델에는 남은 시간만 준다", async () => {
        let clock = 0;
        const now = () => clock;
        const fetchImpl = fakeGemini({
            high: () => {
                clock += 12_000;
                return new Response("{}", { status: 503 });
            },
            lite: OK({ a: 6 }),
        });
        const spy = vi.spyOn(globalThis, "setTimeout");

        const result = await ask(fetchImpl, { now });

        expect(result.model).toBe("lite");
        // 22초 중 12초를 썼으니 가벼운 모델은 15초가 아니라 10초까지만 기다린다
        const waits = spy.mock.calls.map(([, ms]) => ms);
        expect(waits).toContain(12_000);
        expect(waits).toContain(10_000);
        spy.mockRestore();
    });

    it("남은 시간이 너무 적으면 더 묻지 않는다", async () => {
        let clock = 0;
        const now = () => clock;
        const lite = vi.fn(OK({ a: 7 }));
        const fetchImpl = fakeGemini({
            high: () => {
                clock += 20_000;
                return new Response("{}", { status: 503 });
            },
            lite,
        });

        await expect(ask(fetchImpl, { now })).rejects.toMatchObject({ kind: "upstream" });
        expect(lite).not.toHaveBeenCalled();
    });
});
