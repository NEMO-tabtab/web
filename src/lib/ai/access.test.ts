import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fakeToken } from "@/lib/api/mock";
import { clearSession, saveSession } from "@/lib/auth/session";

import { hasAiAccess } from "./access";

const NOW = Date.now();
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

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("AI 를 쓸 수 있는가(#324)", () => {
    it("로그인 정보가 없으면 쓸 수 없다", () => {
        expect(hasAiAccess()).toBe(false);
    });

    it("로그인하면 쓸 수 있고, 로그아웃하면 다시 쓸 수 없다", () => {
        saveSession({ token: fakeToken(7, NOW + 60_000), user }, NOW);
        expect(hasAiAccess()).toBe(true);

        clearSession();
        expect(hasAiAccess()).toBe(false);
    });

    it("토큰이 만료되면 쓸 수 없다", () => {
        saveSession({ token: fakeToken(7, NOW - 1_000), user }, NOW - 60_000);
        expect(hasAiAccess()).toBe(false);
    });
});
