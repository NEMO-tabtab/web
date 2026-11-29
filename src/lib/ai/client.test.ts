import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { suggestName } from "./client";

const respondWith = (status: number, body: unknown) =>
    vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(JSON.stringify(body), { status })),
    );

beforeEach(() => {
    vi.stubGlobal("window", { location: { origin: "https://nemo.test" } });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("이름 제안 받기", () => {
    it("같은 주소의 서버 함수를 부르고 제안을 돌려준다", async () => {
        respondWith(200, { success: true, code: 200, data: { name: "하치와레 마스코트", brandName: "BANDAI" } });

        const result = await suggestName({ name: "ハチワレ マスコット", brandName: "バンダイ" });

        expect(result).toEqual({ name: "하치와레 마스코트", brandName: "BANDAI" });
        const [url, init] = vi.mocked(fetch).mock.calls[0];
        expect(url).toBe("https://nemo.test/api/ai/name-suggestion");
        expect(JSON.parse(String(init?.body))).toEqual({ name: "ハチワレ マスコット", brandName: "バンダイ" });
    });

    it("이미 한국어·영어면 서버를 부르지 않는다", async () => {
        respondWith(200, { success: true, data: { name: "x" } });

        expect(await suggestName({ name: "하치와레 mascot" })).toBeNull();
        expect(fetch).not.toHaveBeenCalled();
    });

    it("서버가 실패하면 조용히 null", async () => {
        respondWith(503, {
            success: false,
            code: 503,
            error: "AI_NOT_CONFIGURED",
            message: "지금은 제안을 쓸 수 없어요.",
        });
        expect(await suggestName({ name: "ハチワレ" })).toBeNull();

        vi.stubGlobal(
            "fetch",
            vi.fn(async () => {
                throw new TypeError("Failed to fetch");
            }),
        );
        expect(await suggestName({ name: "ハチワレ" })).toBeNull();
    });

    it("서버가 일본어를 그대로 돌려줘도 받지 않는다", async () => {
        respondWith(200, { success: true, data: { name: "ハチワレ" } });

        expect(await suggestName({ name: "ハチワレ" })).toBeNull();
    });
});
