import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "./client";
import { DEFAULT_EXIT_REASON, EXIT_REASONS, exitAccount } from "./exit";
import { createMockFetch } from "./mock";

// 서버 주소는 모듈을 읽을 때 정해진다 — import 보다 먼저 넣는다
const BASE = vi.hoisted(() => (process.env.NEXT_PUBLIC_API_URL = "https://api.test"));
const mock = createMockFetch({ delayMs: 0 });

beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(mock));
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("탈퇴 요청", () => {
    it("회원 번호와 사유를 JSON 으로, 로그인 토큰과 함께 보낸다", async () => {
        await exitAccount({ userIdx: 7, exitReason: "0002", token: "token-abc" });

        const [url, init] = vi.mocked(fetch).mock.calls[0];
        expect(String(url)).toBe(`${BASE}/api/user/exit`);
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({ userIdx: 7, exitReason: "0002" });
        expect(init?.headers).toMatchObject({ "Content-Type": "application/json", Authorization: "Bearer token-abc" });
    });

    it("서버가 없는 회원이라고 답하면 http 오류로 던진다", async () => {
        await expect(exitAccount({ userIdx: 999999, exitReason: "0005", token: "t" })).rejects.toMatchObject({
            name: "ApiError",
            kind: "http",
            status: 500,
        });
    });

    it("응답을 받지 못하면 network 오류로 던진다", async () => {
        const error = await exitAccount({ userIdx: 888888, exitReason: "0005", token: "t" }).catch((e: unknown) => e);

        expect(error).toBeInstanceOf(ApiError);
        expect(error).toMatchObject({ kind: "network" });
    });
});

describe("탈퇴 사유", () => {
    it("서버 명세의 코드 0001~0005 를 한 번씩 담고, 기본값은 기타다", () => {
        expect(EXIT_REASONS.map((reason) => reason.code)).toEqual(["0001", "0002", "0003", "0004", "0005"]);
        expect(DEFAULT_EXIT_REASON).toBe("0005");
    });

    it("화면에 보이는 말이 모두 있고 서로 다르다", () => {
        const labels = EXIT_REASONS.map((reason) => reason.label);

        expect(labels.every((label) => label.length > 0)).toBe(true);
        expect(new Set(labels).size).toBe(labels.length);
    });
});
