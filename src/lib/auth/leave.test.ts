import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createMockFetch, fakeToken } from "@/lib/api/mock";
import { resetServerWake } from "@/lib/api/wake";

import { LEAVE_UNKNOWN_MESSAGE, leaveAccount } from "./leave";
import { dismissLeaveNotice, readLeaveNotice, subscribeLeaveNotice } from "./leaveNotice";
import { readSession, saveSession, type Session } from "./session";

// 서버 주소는 모듈을 읽을 때 정해진다 — import 보다 먼저 넣는다
const BASE = vi.hoisted(() => (process.env.NEXT_PUBLIC_API_URL = "https://api.test"));
const mock = createMockFetch({ delayMs: 0 });

const NOW = 1_800_000_000_000;

function memoryStorage() {
    const data = new Map<string, string>();
    return {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => void data.set(key, value),
        removeItem: (key: string) => void data.delete(key),
    };
}

/** 이 회원 번호로 로그인한 상태를 만든다 */
function loginAs(userIdx: number): Session {
    const user = { userIdx, loginId: "nemo01", nickname: undefined, profileImageUrl: undefined };
    saveSession({ token: fakeToken(userIdx, NOW + 60_000), user }, NOW);
    return readSession(NOW)!;
}

/** 서버 주소별로 응답을 바꿔 끼운다 — 나머지는 모의 서버가 답한다 */
function stubFetch(override?: (url: string) => Promise<Response> | undefined) {
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init?: RequestInit) => override?.(String(url)) ?? mock(url, init)),
    );
}

const called = () => vi.mocked(fetch).mock.calls.map(([url]) => String(url));

beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
    dismissLeaveNotice();
    // 서버가 깨어 있다는 기억은 시험끼리 이어지지 않게 한다(#307)
    resetServerWake();
    stubFetch();
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("회원 탈퇴", () => {
    it("서버를 먼저 깨운 뒤 탈퇴를 요청하고, 마치면 이 기기의 로그인을 지우고 안내를 남긴다", async () => {
        const session = loginAs(7);

        const result = await leaveAccount({ session, reason: "0003" });

        expect(result).toEqual({ status: "done" });
        expect(called()).toEqual([`${BASE}/api/health`, `${BASE}/api/user/exit`]);
        const [, init] = vi.mocked(fetch).mock.calls[1];
        expect(JSON.parse(String(init?.body))).toEqual({ userIdx: 7, exitReason: "0003" });
        expect(init?.headers).toMatchObject({ Authorization: `Bearer ${session.token}` });
        expect(readSession(NOW)).toBeNull();
        expect(readLeaveNotice()).toBe(true);
    });

    it("서버를 깨우지 못하면 탈퇴 요청을 보내지 않고, 로그인은 그대로 둔다", async () => {
        stubFetch((url) =>
            url.endsWith("/api/health") ? Promise.reject(new TypeError("Failed to fetch")) : undefined,
        );
        const session = loginAs(7);

        const result = await leaveAccount({ session, reason: "0005" });

        expect(result).toMatchObject({ status: "failed", notice: { retryable: true } });
        expect(called()).toEqual([`${BASE}/api/health`]);
        expect(readSession(NOW)).not.toBeNull();
        expect(readLeaveNotice()).toBe(false);
    });

    it("서버가 거절하면 로그인은 그대로 두고, 서버 내부 정보 없이 알린다", async () => {
        const session = loginAs(777777);

        const result = await leaveAccount({ session, reason: "0005" });

        expect(result).toEqual({
            status: "failed",
            notice: { message: "서버에 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.", retryable: true },
        });
        expect(readSession(NOW)).not.toBeNull();
        expect(readLeaveNotice()).toBe(false);
    });

    it("요청을 보냈는데 답을 받지 못하면 됐는지 모른다고 알리고, 로그인은 그대로 둔다", async () => {
        const session = loginAs(888888);

        const result = await leaveAccount({ session, reason: "0005" });

        expect(result).toEqual({ status: "unknown", notice: { message: LEAVE_UNKNOWN_MESSAGE, retryable: true } });
        expect(called()).toEqual([`${BASE}/api/health`, `${BASE}/api/user/exit`]);
        expect(readSession(NOW)).not.toBeNull();
        expect(readLeaveNotice()).toBe(false);
    });

    it("기기에 기록한 것은 건드리지 않는다 — 지우는 것은 로그인 상태뿐이다", async () => {
        const storage = memoryStorage();
        vi.stubGlobal("localStorage", storage);
        storage.setItem("nemo:upload-consent", '{"7":"yes"}');
        const session = loginAs(7);

        await leaveAccount({ session, reason: "0005" });

        expect(storage.getItem("nemo:session")).toBeNull();
        expect(storage.getItem("nemo:upload-consent")).toBe('{"7":"yes"}');
    });
});

describe("탈퇴를 마쳤다는 안내", () => {
    it("켤 때와 끌 때 구독한 쪽에 한 번씩 알리고, 이미 꺼져 있으면 알리지 않는다", async () => {
        const listener = vi.fn();
        const unsubscribe = subscribeLeaveNotice(listener);

        dismissLeaveNotice();
        expect(listener).not.toHaveBeenCalled();

        await leaveAccount({ session: loginAs(7), reason: "0005" });
        expect(listener).toHaveBeenCalledTimes(1);
        expect(readLeaveNotice()).toBe(true);

        dismissLeaveNotice();
        expect(listener).toHaveBeenCalledTimes(2);
        expect(readLeaveNotice()).toBe(false);

        unsubscribe();
    });
});
