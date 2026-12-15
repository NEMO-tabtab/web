import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { hasAiAccess } from "./access";
import { recognizeGoods, suggestName } from "./client";

// 로그인 확인은 기본으로 통과시킨다. 로그인하지 않은 경우는 아래에서 따로 본다
vi.mock("./access", () => ({ hasAiAccess: vi.fn(() => true) }));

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

describe("로그인하지 않았을 때(#324)", () => {
    it("서버를 부르지 않는다", async () => {
        respondWith(200, { success: true, code: 200, data: { name: "하치와레" } });

        vi.mocked(hasAiAccess).mockReturnValueOnce(false);
        expect(await suggestName({ name: "ハチワレ" })).toBeNull();

        vi.mocked(hasAiAccess).mockReturnValueOnce(false);
        expect(await recognizeGoods(new Blob(["x"], { type: "image/jpeg" }))).toEqual({ kind: "login" });

        expect(fetch).not.toHaveBeenCalled();
    });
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

describe("물건 알아보기", () => {
    // FF D8 FF E0 로 시작하는 가짜 JPEG
    const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], { type: "image/jpeg" });

    it("그림을 base64 로 실어 같은 주소의 서버 함수를 부른다", async () => {
        respondWith(200, { success: true, data: { title: "치이카와", character: "하치와레", kind: "인형" } });

        const answer = await recognizeGoods(jpeg());

        expect(answer).toEqual({ kind: "found", found: { title: "치이카와", character: "하치와레", kind: "인형" } });
        const [url, init] = vi.mocked(fetch).mock.calls[0];
        expect(url).toBe("https://nemo.test/api/ai/goods-recognition");
        expect(JSON.parse(String(init?.body))).toEqual({ image: "/9j/4AECAw==" });
    });

    it("AI 가 모르면 unknown, 서버가 실패하면 failed", async () => {
        respondWith(200, { success: true, data: {} });
        expect(await recognizeGoods(jpeg())).toEqual({ kind: "unknown" });

        respondWith(429, { success: false, code: 429, error: "AI_QUOTA" });
        expect(await recognizeGoods(jpeg())).toEqual({ kind: "failed" });
    });

    it("서버가 일본어를 그대로 돌려줘도 버리지 않고 원문으로 받는다 (#501)", async () => {
        respondWith(200, { success: true, data: { title: "ちいかわ", kind: "인형" } });

        expect(await recognizeGoods(jpeg())).toEqual({
            kind: "found",
            found: { titleOriginal: "ちいかわ", kind: "인형" },
        });
    });

    it("쓸 수 있는 것이 하나도 없는 답(한국어가 아닌 종류뿐)은 unknown 이다", async () => {
        respondWith(200, { success: true, data: { kind: "ぬいぐるみ" } });

        expect(await recognizeGoods(jpeg())).toEqual({ kind: "unknown" });
    });

    it("너무 큰 그림은 보내지 않는다", async () => {
        respondWith(200, { success: true, data: {} });

        const answer = await recognizeGoods(new Blob([new Uint8Array(400_000)]));

        expect(answer).toEqual({ kind: "failed" });
        expect(fetch).not.toHaveBeenCalled();
    });
});
