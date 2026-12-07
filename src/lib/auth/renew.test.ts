import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/client";
import { fakeToken } from "@/lib/api/mock";

import { renewSession } from "./renew";
import { readSession, readSessionEnded, readStoredSession, saveSession } from "./session";

// 서버를 부르는 곳만 바꿔 끼운다 — 갱신 토큰이 서버에서 어떻게 답하는지는 호출 쪽 테스트가 본다
const refresh = vi.hoisted(() => vi.fn<(token: string) => Promise<string>>());
vi.mock("@/lib/api/auth", () => ({ refreshAccessToken: refresh }));

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;
const user = { userIdx: 7, loginId: "nemo01", nickname: undefined, profileImageUrl: undefined };

function memoryStorage() {
    const data = new Map<string, string>();
    return {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => void data.set(key, value),
        removeItem: (key: string) => void data.delete(key),
    };
}

/** 접근 토큰은 이미 만료됐고 갱신 토큰은 살아 있는 로그인 */
const loginWithRefresh = (refreshToken = fakeToken(7, NOW + 10 * DAY)) =>
    saveSession({ token: fakeToken(7, NOW - 1000), refreshToken, user }, NOW - DAY);

beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    refresh.mockReset();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("로그인 이어 가기", () => {
    it("저장된 로그인이 없으면 할 일이 없다", async () => {
        expect(await renewSession()).toBe("none");
        expect(refresh).not.toHaveBeenCalled();
        expect(readSessionEnded()).toBe(false);
    });

    it("갱신 토큰으로 새 접근 토큰을 받아 로그인을 이어 간다", async () => {
        const refreshToken = fakeToken(7, NOW + 10 * DAY);
        loginWithRefresh(refreshToken);
        expect(readSession(NOW)).toBeNull();
        const fresh = fakeToken(7, NOW + DAY);
        refresh.mockResolvedValue(fresh);

        expect(await renewSession()).toBe("renewed");

        expect(refresh).toHaveBeenCalledWith(refreshToken);
        expect(readSession(NOW)).toMatchObject({ token: fresh, refreshToken, user: { userIdx: 7 } });
        expect(readSessionEnded()).toBe(false);
    });

    it("갱신 토큰이 없는 예전 로그인이면 서버를 부르지 않고 로그아웃시키며 이유를 남긴다", async () => {
        saveSession({ token: fakeToken(7, NOW - 1000), user }, NOW - DAY);

        expect(await renewSession()).toBe("ended");

        expect(refresh).not.toHaveBeenCalled();
        expect(readStoredSession()).toBeNull();
        expect(readSessionEnded()).toBe(true);
    });

    it("갱신 토큰도 14일이 지났으면 로그아웃시키고 이유를 남긴다", async () => {
        loginWithRefresh(fakeToken(7, NOW - 1000));

        expect(await renewSession()).toBe("ended");

        expect(refresh).not.toHaveBeenCalled();
        expect(readSessionEnded()).toBe(true);
    });

    it.each([
        ["401", new ApiError("로그인이 필요해요", "http", 401)],
        ["403", new ApiError("탈퇴한 계정", "http", 403)],
        ["envelope", new ApiError("실패", "envelope", 200)],
    ])("서버가 갱신 토큰을 받아 주지 않으면(%s) 로그아웃시키고 이유를 남긴다", async (_name, error) => {
        loginWithRefresh();
        refresh.mockRejectedValue(error);

        expect(await renewSession()).toBe("ended");

        expect(readStoredSession()).toBeNull();
        expect(readSessionEnded()).toBe(true);
    });

    it.each([
        ["연결 실패", new ApiError("연결", "network")],
        ["시간 초과", new ApiError("시간", "timeout")],
        ["서버 오류", new ApiError("서버", "http", 500)],
        ["알 수 없는 오류", new Error("boom")],
    ])("서버에 닿지 못하면(%s) 로그인 상태를 그대로 두고 다음에 다시 해 본다", async (_name, error) => {
        loginWithRefresh();
        refresh.mockRejectedValue(error);

        expect(await renewSession()).toBe("unavailable");

        expect(readStoredSession()).toMatchObject({ user: { userIdx: 7 } });
        expect(readSessionEnded()).toBe(false);
    });

    it("동시에 불러도 서버에는 한 번만 보낸다", async () => {
        loginWithRefresh();
        refresh.mockResolvedValue(fakeToken(7, NOW + DAY));

        const results = await Promise.all([renewSession(), renewSession(), renewSession()]);

        expect(results).toEqual(["renewed", "renewed", "renewed"]);
        expect(refresh).toHaveBeenCalledTimes(1);
    });

    it("기다리는 사이에 다른 계정으로 로그인했으면 그 로그인을 건드리지 않는다", async () => {
        loginWithRefresh();
        refresh.mockImplementation(async () => {
            saveSession({ token: fakeToken(8, NOW + DAY), user: { ...user, userIdx: 8, loginId: "nemo02" } }, NOW);
            return fakeToken(7, NOW + DAY);
        });

        expect(await renewSession()).toBe("none");

        expect(readSession(NOW)).toMatchObject({ user: { userIdx: 8 } });
    });

    it("기다리는 사이에 다른 계정으로 로그인했을 때 서버가 거절해도 그 로그인을 지우지 않는다", async () => {
        loginWithRefresh();
        refresh.mockImplementation(async () => {
            saveSession({ token: fakeToken(8, NOW + DAY), user: { ...user, userIdx: 8, loginId: "nemo02" } }, NOW);
            throw new ApiError("로그인이 필요해요", "http", 401);
        });

        expect(await renewSession()).toBe("none");

        expect(readSession(NOW)).toMatchObject({ user: { userIdx: 8 } });
        expect(readSessionEnded()).toBe(false);
    });
});
