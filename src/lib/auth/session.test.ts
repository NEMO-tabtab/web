import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeToken } from "@/lib/api/mock";

import {
    clearSession,
    endSession,
    readSession,
    readSessionEnded,
    readStoredSession,
    renewAccessToken,
    saveSession,
    subscribeSession,
    tokenExpiresAt,
    usableRefreshToken,
} from "./session";

const KEY = "nemo:session";
const NOW = 1_800_000_000_000;
const user = { userIdx: 7, loginId: "nemo01", nickname: "네모", profileImageUrl: undefined };

function memoryStorage() {
    const data = new Map<string, string>();
    return {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => void data.set(key, value),
        removeItem: (key: string) => void data.delete(key),
    };
}

beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
});

describe("로그인 상태", () => {
    it("저장한 것을 다시 읽고, 값이 그대로면 같은 객체를 돌려준다", () => {
        expect(readSession(NOW)).toBeNull();
        expect(saveSession({ token: fakeToken(7, NOW + 60_000), user }, NOW)).toBe(true);

        const session = readSession(NOW);
        expect(session).toMatchObject({ user: { userIdx: 7, loginId: "nemo01", nickname: "네모" }, savedAt: NOW });
        expect(readSession(NOW)).toBe(session);
    });

    it("토큰이 만료되면 로그인 전으로 돌아간다", () => {
        saveSession({ token: fakeToken(7, NOW + 60_000), user }, NOW);

        expect(readSession(NOW + 59_000)).not.toBeNull();
        expect(readSession(NOW + 61_000)).toBeNull();
    });

    it("만료를 알 수 없는 토큰은 그대로 둔다", () => {
        saveSession({ token: "opaque-token", user }, NOW);

        expect(tokenExpiresAt("opaque-token")).toBeNull();
        expect(readSession(NOW + 10 ** 12)).not.toBeNull();
    });

    it("망가진 값은 로그인 전으로 본다", () => {
        localStorage.setItem(KEY, "{not json");
        expect(readSession(NOW)).toBeNull();

        localStorage.setItem(KEY, JSON.stringify({ token: "", user: {} }));
        expect(readSession(NOW)).toBeNull();
    });

    it("로그아웃하면 지워지고, 지켜보는 쪽에 알린다", () => {
        const listener = vi.fn();
        const unsubscribe = subscribeSession(listener);

        saveSession({ token: "opaque-token", user }, NOW);
        clearSession();
        expect(listener).toHaveBeenCalledTimes(2);
        expect(readSession(NOW)).toBeNull();
        expect(localStorage.getItem(KEY)).toBeNull();

        unsubscribe();
        saveSession({ token: "opaque-token", user }, NOW);
        expect(listener).toHaveBeenCalledTimes(2);
    });

    it("저장소를 쓸 수 없으면 false 를 돌려주고 던지지 않는다", () => {
        vi.stubGlobal("localStorage", {
            getItem: () => {
                throw new Error("denied");
            },
            setItem: () => {
                throw new Error("denied");
            },
            removeItem: () => {
                throw new Error("denied");
            },
        });

        expect(saveSession({ token: "opaque-token", user }, NOW)).toBe(false);
        expect(readSession(NOW)).toBeNull();
        expect(() => clearSession()).not.toThrow();
    });
});

const DAY = 24 * 60 * 60 * 1000;

describe("갱신 토큰과 로그인 이어 가기 (#376)", () => {
    it("로그인 때 받은 갱신 토큰도 함께 저장한다. 없는 서버와도 동작한다", () => {
        saveSession({ token: fakeToken(7, NOW + DAY), refreshToken: fakeToken(7, NOW + 14 * DAY), user }, NOW);
        expect(readSession(NOW)?.refreshToken).toBeTruthy();

        saveSession({ token: fakeToken(7, NOW + DAY), user }, NOW);
        expect(readSession(NOW)?.refreshToken).toBeUndefined();
    });

    it("접근 토큰이 만료돼 쓸 수 없어도 저장된 로그인은 읽을 수 있다", () => {
        saveSession({ token: fakeToken(7, NOW + 1000), refreshToken: fakeToken(7, NOW + 14 * DAY), user }, NOW);

        expect(readSession(NOW + DAY)).toBeNull();
        expect(readStoredSession()).toMatchObject({ user: { userIdx: 7 } });
    });

    it("망가진 값이거나 저장된 것이 없으면 저장된 로그인도 없다", () => {
        expect(readStoredSession()).toBeNull();
        localStorage.setItem(KEY, "{not json");
        expect(readStoredSession()).toBeNull();
    });

    it("갱신 토큰이 살아 있을 때만 쓴다. 만료를 알 수 없으면 살아 있는 것으로 본다", () => {
        const withRefresh = (refreshToken?: string) => ({ token: "t", refreshToken, user, savedAt: NOW });

        expect(usableRefreshToken(withRefresh(), NOW)).toBeNull();
        expect(usableRefreshToken(withRefresh(fakeToken(7, NOW + 1000)), NOW)).not.toBeNull();
        expect(usableRefreshToken(withRefresh(fakeToken(7, NOW - 1000)), NOW)).toBeNull();
        expect(usableRefreshToken(withRefresh("opaque-token"), NOW)).toBe("opaque-token");
    });

    it("새 접근 토큰으로 바꾸면 갱신 토큰과 계정은 그대로이고, 지켜보는 쪽에 알린다", () => {
        const refreshToken = fakeToken(7, NOW + 14 * DAY);
        saveSession({ token: fakeToken(7, NOW + 1000), refreshToken, user }, NOW);
        const listener = vi.fn();
        subscribeSession(listener);

        const fresh = fakeToken(7, NOW + 2 * DAY);
        expect(renewAccessToken(fresh)).toBe(true);

        expect(readSession(NOW + DAY)).toMatchObject({ token: fresh, refreshToken, user: { userIdx: 7 } });
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it("저장된 로그인이 없으면 새 토큰을 적지 않는다", () => {
        expect(renewAccessToken(fakeToken(7, NOW + DAY))).toBe(false);
        expect(readStoredSession()).toBeNull();
    });

    it("앱이 로그아웃시키면 이유를 남기고, 다시 로그인하거나 직접 로그아웃하면 지운다", () => {
        saveSession({ token: fakeToken(7, NOW + DAY), user }, NOW);
        const listener = vi.fn();
        subscribeSession(listener);

        endSession();
        expect(readStoredSession()).toBeNull();
        expect(readSession(NOW)).toBeNull();
        expect(readSessionEnded()).toBe(true);
        expect(listener).toHaveBeenCalledTimes(1);

        saveSession({ token: fakeToken(7, NOW + DAY), user }, NOW);
        expect(readSessionEnded()).toBe(false);

        endSession();
        clearSession();
        expect(readSessionEnded()).toBe(false);
    });

    it("사용자가 직접 로그아웃해도 이유는 남지 않는다", () => {
        saveSession({ token: fakeToken(7, NOW + DAY), user }, NOW);
        clearSession();

        expect(readSessionEnded()).toBe(false);
    });
});
