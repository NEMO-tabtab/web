import { afterEach, describe, expect, it, vi } from "vitest";

import { handleNameSuggestion } from "./handler";

const URL_ = "https://nemo.test/api/ai/name-suggestion";
const KEY = "test-key";

const post = (body: unknown, headers: Record<string, string> = { origin: "https://nemo.test" }) =>
    new Request(URL_, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: typeof body === "string" ? body : JSON.stringify(body),
    });

/** Gemini 가 `answer` 를 JSON 글자로 돌려준 것처럼 답하는 가짜 fetch */
const gemini = (answer: unknown, status = 200) =>
    vi.fn<typeof fetch>(
        async () =>
            new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] }), {
                status,
            }),
    );

afterEach(() => {
    vi.restoreAllMocks();
});

describe("문지기", () => {
    it("Origin 이 없거나 다른 사이트면 Gemini 를 부르지 않고 403", async () => {
        const fetchImpl = gemini({ name: "하치와레", brandName: "" });

        const none = await handleNameSuggestion(post({ name: "ハチワレ" }, {}), { apiKey: KEY, fetchImpl });
        const other = await handleNameSuggestion(post({ name: "ハチワレ" }, { origin: "https://evil.test" }), {
            apiKey: KEY,
            fetchImpl,
        });

        expect(none.status).toBe(403);
        expect(other.status).toBe(403);
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("읽을 수 없거나 너무 긴 입력은 400", async () => {
        const fetchImpl = gemini({ name: "하치와레", brandName: "" });
        const deps = { apiKey: KEY, fetchImpl };

        expect((await handleNameSuggestion(post("{"), deps)).status).toBe(400);
        expect((await handleNameSuggestion(post({ name: 1 }), deps)).status).toBe(400);
        expect((await handleNameSuggestion(post({ name: "ハ".repeat(51) }), deps)).status).toBe(400);
        expect((await handleNameSuggestion(post({ name: "ハ", memo: "あ".repeat(2000) }), deps)).status).toBe(400);
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("이미 한국어·영어면 제안할 것이 없다 — 한도를 쓰지 않는다", async () => {
        const fetchImpl = gemini({ name: "하치와레", brandName: "" });

        const res = await handleNameSuggestion(post({ name: "하치와레 마스코트", brandName: "BANDAI" }), {
            apiKey: KEY,
            fetchImpl,
        });

        expect(res.status).toBe(400);
        expect((await res.json()).error).toBe("NOTHING_TO_SUGGEST");
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("키가 없으면(미리보기·로컬) 503", async () => {
        const fetchImpl = gemini({ name: "하치와레", brandName: "" });

        const res = await handleNameSuggestion(post({ name: "ハチワレ" }), { apiKey: undefined, fetchImpl });

        expect(res.status).toBe(503);
        expect(fetchImpl).not.toHaveBeenCalled();
    });
});

describe("제안", () => {
    it("백엔드와 같은 봉투로 답하고, 어디에도 저장되지 않게 한다", async () => {
        const fetchImpl = gemini({ name: "하치와레 마스코트 1", brandName: "BANDAI" });

        const res = await handleNameSuggestion(post({ name: "ハチワレ マスコット 1", brandName: "バンダイ" }), {
            apiKey: KEY,
            fetchImpl,
        });

        expect(res.status).toBe(200);
        expect(res.headers.get("Cache-Control")).toBe("no-store");
        expect(await res.json()).toEqual({
            success: true,
            message: "OK",
            code: 200,
            data: { name: "하치와레 마스코트 1", brandName: "BANDAI" },
        });
    });

    it("키는 헤더로만 보내고, 사용자가 적은 글자는 규칙과 따로 보낸다", async () => {
        const fetchImpl = gemini({ name: "하치와레", brandName: "" });

        await handleNameSuggestion(post({ name: "  ハチワレ\u0000  " }), { apiKey: KEY, fetchImpl });

        const [url, init] = fetchImpl.mock.calls[0];
        expect(String(url)).toBe(
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
        );
        expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe(KEY);
        const sent = JSON.parse(String(init?.body));
        expect(sent.contents).toEqual([{ role: "user", parts: [{ text: '{"name":"ハチワレ"}' }] }]);
        expect(sent.systemInstruction.parts[0].text).not.toContain("ハチワレ");
        expect(sent.generationConfig.responseMimeType).toBe("application/json");
        expect(sent.generationConfig.responseJsonSchema.required).toEqual(["name", "brandName"]);
    });

    it("브랜드를 보내지 않았으면 모델이 지어낸 브랜드를 버린다", async () => {
        const fetchImpl = gemini({ name: "하치와레", brandName: "BANDAI" });

        const res = await handleNameSuggestion(post({ name: "ハチワレ" }), { apiKey: KEY, fetchImpl });

        expect((await res.json()).data).toEqual({ name: "하치와레" });
    });

    it("답을 공유 창과 같은 규칙으로 다듬는다", async () => {
        const fetchImpl = gemini({ name: "  하치와레   마스코트 vol.② ", brandName: "반다이" });

        const res = await handleNameSuggestion(post({ name: "ハチワレ マスコット", brandName: "バンダイ" }), {
            apiKey: KEY,
            fetchImpl,
        });

        expect((await res.json()).data).toEqual({ name: "하치와레 마스코트 vol.2", brandName: "반다이" });
    });
});

describe("실패", () => {
    const silence = () => vi.spyOn(console, "error").mockImplementation(() => {});

    it("모델이 또 일본어로 답하면 쓰지 않는다", async () => {
        const fetchImpl = gemini({ name: "ハチワレ", brandName: "" });

        const res = await handleNameSuggestion(post({ name: "ハチワレ" }), { apiKey: KEY, fetchImpl });

        expect(res.status).toBe(502);
        expect((await res.json()).data).toBeUndefined();
    });

    it("답이 약속한 모양이 아니면 쓰지 않는다", async () => {
        const fetchImpl = gemini(["하치와레"]);

        const res = await handleNameSuggestion(post({ name: "ハチワレ" }), { apiKey: KEY, fetchImpl });

        expect(res.status).toBe(502);
    });

    it("무료 한도를 다 쓰면 429", async () => {
        silence();
        const fetchImpl = gemini({}, 429);

        const res = await handleNameSuggestion(post({ name: "ハチワレ" }), { apiKey: KEY, fetchImpl });

        expect(res.status).toBe(429);
        expect((await res.json()).error).toBe("AI_QUOTA");
    });

    it("Gemini 가 실패해도 그쪽 응답과 사용자가 적은 글자를 밖으로 내지 않는다", async () => {
        const logged = silence();
        const fetchImpl = vi.fn<typeof fetch>(
            async () =>
                new Response(JSON.stringify({ error: { message: "API key not valid: test-key" } }), { status: 400 }),
        );

        const res = await handleNameSuggestion(post({ name: "ハチワレ" }), { apiKey: KEY, fetchImpl });
        const text = await res.text();

        expect(res.status).toBe(502);
        expect(text).not.toContain("test-key");
        expect(text).not.toContain("API key");
        expect(JSON.stringify(logged.mock.calls)).not.toContain("ハチワレ");
        expect(JSON.stringify(logged.mock.calls)).not.toContain("test-key");
    });

    it("연결이 끊겨도 502 로 답한다", async () => {
        silence();
        const fetchImpl = vi.fn<typeof fetch>(async () => {
            throw new TypeError("fetch failed");
        });

        const res = await handleNameSuggestion(post({ name: "ハチワレ" }), { apiKey: KEY, fetchImpl });

        expect(res.status).toBe(502);
    });
});
