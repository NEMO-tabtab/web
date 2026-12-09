import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "./client";
import { createMockFetch } from "./mock";
import {
    AWAKE_FOR_MS,
    isServerAwake,
    isWakeCancelled,
    prewarmServer,
    resetServerWake,
    WAKE_TIMEOUT_MS,
    wakeServer,
} from "./wake";

// 서버 주소는 모듈을 읽을 때 정해진다 — import 보다 먼저 넣는다
vi.hoisted(() => (process.env.NEXT_PUBLIC_API_URL = "https://api.test"));

const SLEEP_MS = 90_000;

/** 잠든 서버를 흉내 낸 가짜 fetch. 처음 요청이 깨어날 때까지 붙잡힌다 */
function stubSleepingServer(sleepMs = SLEEP_MS) {
    const mock = createMockFetch({ delayMs: 0, sleepMs });
    const fetchMock = vi.fn(mock);
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

const healthCalls = (fetchMock: ReturnType<typeof stubSleepingServer>) =>
    fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/api/health"));

beforeEach(() => {
    vi.useFakeTimers();
    resetServerWake();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe("잠든 서버 깨우기 (#307)", () => {
    it("깨우는 요청은 한 번만 보내고, 여럿이 같은 요청을 함께 기다린다", async () => {
        const fetchMock = stubSleepingServer();

        const waits = [wakeServer(), wakeServer(), wakeServer()];
        await vi.advanceTimersByTimeAsync(SLEEP_MS);
        await Promise.all(waits);

        expect(healthCalls(fetchMock)).toHaveLength(1);
        expect(isServerAwake()).toBe(true);
    });

    it("깨어 있다고 확인하면 5분 동안은 다시 묻지 않고, 지나면 다시 묻는다", async () => {
        const fetchMock = stubSleepingServer(0);

        await wakeServer();
        await wakeServer();
        expect(healthCalls(fetchMock)).toHaveLength(1);

        await vi.advanceTimersByTimeAsync(AWAKE_FOR_MS - 1_000);
        expect(isServerAwake()).toBe(true);

        await vi.advanceTimersByTimeAsync(2_000);
        expect(isServerAwake()).toBe(false);
        await wakeServer();
        expect(healthCalls(fetchMock)).toHaveLength(2);
    });

    it("실패는 기억하지 않아서 다음에 다시 보낸다", async () => {
        const fetchMock = vi
            .fn()
            .mockRejectedValueOnce(new TypeError("Failed to fetch"))
            .mockImplementation(createMockFetch({ delayMs: 0 }));
        vi.stubGlobal("fetch", fetchMock);

        const first = await wakeServer().catch((error: unknown) => error);
        expect(first).toBeInstanceOf(ApiError);
        expect((first as ApiError).kind).toBe("network");
        expect(isServerAwake()).toBe(false);

        await wakeServer();
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(isServerAwake()).toBe(true);
    });

    it("150초 안에 깨어나지 않으면 시간 초과로 끝나고, 그 뒤에는 다시 보낼 수 있다", async () => {
        const fetchMock = stubSleepingServer(WAKE_TIMEOUT_MS + 60_000);

        const result = wakeServer().catch((error: unknown) => error);
        await vi.advanceTimersByTimeAsync(WAKE_TIMEOUT_MS);
        const error = await result;

        expect(error).toBeInstanceOf(ApiError);
        expect((error as ApiError).kind).toBe("timeout");
        expect(isServerAwake()).toBe(false);

        // 다음에 누르면 새 요청이 나간다 — 실패한 요청에 매여 있지 않다
        const again = wakeServer().catch(() => undefined);
        await vi.advanceTimersByTimeAsync(60_000);
        await again;
        expect(healthCalls(fetchMock)).toHaveLength(2);
        expect(isServerAwake()).toBe(true);
    });

    it("기다리기를 그만두면 WakeCancelled 로 끝나지만, 깨우는 요청은 계속 가서 깨어나면 기억한다", async () => {
        const fetchMock = stubSleepingServer();
        const controller = new AbortController();

        const waiting = wakeServer({ signal: controller.signal }).catch((error: unknown) => error);
        await vi.advanceTimersByTimeAsync(10_000);
        controller.abort();

        expect(isWakeCancelled(await waiting)).toBe(true);
        expect(isServerAwake()).toBe(false);

        await vi.advanceTimersByTimeAsync(SLEEP_MS);
        expect(isServerAwake()).toBe(true);
        expect(healthCalls(fetchMock)).toHaveLength(1);
    });

    it("그만둔 뒤 다시 기다리면 이미 가는 요청을 그대로 기다린다", async () => {
        const fetchMock = stubSleepingServer();
        const controller = new AbortController();

        const first = wakeServer({ signal: controller.signal }).catch(() => undefined);
        await vi.advanceTimersByTimeAsync(5_000);
        controller.abort();
        await first;

        const second = wakeServer();
        await vi.advanceTimersByTimeAsync(SLEEP_MS);
        await second;

        expect(healthCalls(fetchMock)).toHaveLength(1);
    });

    it("이미 그만둔 신호로 부르면 바로 WakeCancelled 로 끝난다", async () => {
        stubSleepingServer();
        const controller = new AbortController();
        controller.abort();

        await expect(wakeServer({ signal: controller.signal })).rejects.toSatisfy(isWakeCancelled);
    });

    it("서버 주소가 없는 빌드에서는 기다리지 않는다", async () => {
        vi.resetModules();
        vi.stubEnv("NEXT_PUBLIC_API_URL", "");
        const fetchMock = stubSleepingServer();

        const fresh = await import("./wake");
        await fresh.wakeServer();

        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe("화면을 열 때 미리 깨우기", () => {
    it("기다리지 않고 요청만 보내고, 실패해도 던지지 않는다", async () => {
        const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
        vi.stubGlobal("fetch", fetchMock);

        expect(() => prewarmServer()).not.toThrow();
        await vi.advanceTimersByTimeAsync(0);

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(isServerAwake()).toBe(false);
    });

    it("연결이 없으면 보내지 않는다", async () => {
        const fetchMock = stubSleepingServer();
        vi.stubGlobal("navigator", { onLine: false });

        prewarmServer();
        await vi.advanceTimersByTimeAsync(0);

        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("이미 깨우는 중이면 새로 보내지 않는다", async () => {
        const fetchMock = stubSleepingServer();

        prewarmServer();
        prewarmServer();
        const submit = wakeServer();
        await vi.advanceTimersByTimeAsync(SLEEP_MS);
        await submit;

        expect(healthCalls(fetchMock)).toHaveLength(1);
    });
});
