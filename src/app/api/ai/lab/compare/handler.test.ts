import { describe, expect, it, vi } from "vitest";

import { LAB_MODELS } from "@/lib/ai/labCompare";

import { handleLabCompare } from "./handler";

const KEY = "test-key";
const JPEG = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBD";
const [LITE, HIGH] = LAB_MODELS.map((model) => model.id);

const post = (body: unknown, headers: Record<string, string> = { origin: "https://nemo.test" }) =>
    new Request("https://nemo.test/api/ai/lab/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: typeof body === "string" ? body : JSON.stringify(body),
    });

const modelOf = (call: Parameters<typeof fetch>) => /models\/([^:]+):/.exec(String(call[0]))?.[1];
const answerOf = (answer: unknown) =>
    new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] }));

/** 모델 이름으로 답을 가르는 가짜 Gemini */
const gemini = (replies: Record<string, () => Response>) =>
    vi.fn<typeof fetch>(async (...call) => replies[modelOf(call) ?? ""]?.() ?? new Response("{}", { status: 500 }));

const deps = (fetchImpl: typeof fetch, extra: Partial<Parameters<typeof handleLabCompare>[1]> = {}) => ({
    enabled: true,
    apiKey: KEY,
    fetchImpl,
    ...extra,
});

/** 요청의 지시문으로 어느 안내문인지 가른다 — v1(이전)은 가챠 위주, v2(수정)는 '컬렉터' 안내로 시작한다 */
const promptOf = (call: Parameters<typeof fetch>) => {
    const system = JSON.parse(String(call[1]?.body)).systemInstruction.parts[0].text as string;
    return system.includes("The users are collectors in Korea") ? "v2" : "v1";
};

describe("문지기", () => {
    it("시험용 배포가 아니면 404 이고 Gemini 를 부르지 않는다", async () => {
        const fetchImpl = gemini({});

        const res = await handleLabCompare(post({ image: JPEG }), deps(fetchImpl, { enabled: false }));

        expect(res.status).toBe(404);
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("Origin 이 없거나 다른 사이트면 403", async () => {
        const fetchImpl = gemini({});

        const none = await handleLabCompare(post({ image: JPEG }, {}), deps(fetchImpl));
        const other = await handleLabCompare(post({ image: JPEG }, { origin: "https://evil.test" }), deps(fetchImpl));

        expect([none.status, other.status]).toEqual([403, 403]);
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("JPEG 가 아니거나 목록에 없는 모델만 고르면 400 이다", async () => {
        const fetchImpl = gemini({});

        expect((await handleLabCompare(post({ image: "iVBORw0KGgo" }), deps(fetchImpl))).status).toBe(400);
        expect(
            (await handleLabCompare(post({ image: JPEG, models: ["gemini-unknown"] }), deps(fetchImpl))).status,
        ).toBe(400);
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("키가 없으면 503", async () => {
        const fetchImpl = gemini({});

        const res = await handleLabCompare(post({ image: JPEG }), deps(fetchImpl, { apiKey: undefined }));

        expect(res.status).toBe(503);
        expect(fetchImpl).not.toHaveBeenCalled();
    });
});

describe("비교", () => {
    it("같은 그림을 두 모델에 한 번씩 보내고 답을 나란히 돌려준다", async () => {
        const fetchImpl = gemini({
            [LITE]: () => answerOf({ title: "치이카와", character: "", kind: "인형", brand: "" }),
            [HIGH]: () => answerOf({ title: "치이카와", character: "하치와레", kind: "인형", brand: "" }),
        });

        const res = await handleLabCompare(post({ image: JPEG }), deps(fetchImpl));
        const { data } = await res.json();

        expect(res.status).toBe(200);
        expect(fetchImpl.mock.calls.map(modelOf).sort()).toEqual([LITE, HIGH].sort());
        const bodies = fetchImpl.mock.calls.map(([, init]) => init?.body);
        expect(bodies[0]).toBe(bodies[1]);
        expect(data.results.map((result: { model: string }) => result.model)).toEqual([LITE, HIGH]);
        expect(data.results[0].answer).toEqual({ title: "치이카와", kind: "인형" });
        expect(data.results[1].answer).toEqual({ title: "치이카와", character: "하치와레", kind: "인형" });
        expect(typeof data.results[0].ms).toBe("number");
    });

    it("한 모델이 실패해도 다른 모델의 답은 돌려주고, 실패한 쪽에 까닭을 적는다", async () => {
        const fetchImpl = gemini({
            [LITE]: () => new Response("{}", { status: 429 }),
            [HIGH]: () => answerOf({ title: "", character: "", kind: "", brand: "" }),
        });

        const { data } = await (await handleLabCompare(post({ image: JPEG }), deps(fetchImpl))).json();

        expect(data.results[0]).toMatchObject({ model: LITE, answer: null, error: "quota" });
        // AI 가 모른다고 한 것은 실패가 아니라 빈 답이다
        expect(data.results[1]).toMatchObject({ model: HIGH, answer: {} });
    });

    it("고른 모델만 부른다", async () => {
        const fetchImpl = gemini({ [HIGH]: () => answerOf({ title: "x", character: "", kind: "", brand: "" }) });

        const { data } = await (await handleLabCompare(post({ image: JPEG, models: [HIGH] }), deps(fetchImpl))).json();

        expect(fetchImpl).toHaveBeenCalledTimes(1);
        expect(data.results).toHaveLength(1);
    });

    it("안내문을 고르지 않으면 앱이 지금 쓰는 안내문(v2) 하나로만 묻는다 (#501)", async () => {
        const fetchImpl = gemini({ [LITE]: () => answerOf({ title: "x" }), [HIGH]: () => answerOf({ title: "x" }) });

        const { data } = await (await handleLabCompare(post({ image: JPEG }), deps(fetchImpl))).json();

        expect(fetchImpl.mock.calls.map(promptOf)).toEqual(["v2", "v2"]);
        expect(data.results.map((result: { prompt: string }) => result.prompt)).toEqual(["v2", "v2"]);
    });

    it("모델×안내문의 짝마다 같은 그림을 한 번씩 보내고, 안내문이 다른 요청은 지시문과 답의 형식만 다르다 (#501)", async () => {
        const fetchImpl = gemini({ [LITE]: () => answerOf({ title: "x" }) });

        const { data } = await (
            await handleLabCompare(post({ image: JPEG, models: [LITE], prompts: ["v1", "v2"] }), deps(fetchImpl))
        ).json();

        expect(fetchImpl).toHaveBeenCalledTimes(2);
        expect(data.results.map((result: { prompt: string }) => result.prompt)).toEqual(["v1", "v2"]);
        const [v1, v2] = fetchImpl.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
        expect(v1.contents).toEqual(v2.contents);
        expect(v1.systemInstruction).not.toEqual(v2.systemInstruction);
        // 이전 안내문의 형식에는 새 칸이 없다
        expect(Object.keys(v1.generationConfig.responseJsonSchema.properties)).not.toContain("alternatives");
        expect(Object.keys(v2.generationConfig.responseJsonSchema.properties)).toContain("alternatives");
    });

    it("이전 안내문의 답은 그때의 거르기로 거른다 — 종류만 알면 빈 답, 일본어 이름은 버린다 (#501)", async () => {
        const fetchImpl = gemini({ [LITE]: () => answerOf({ title: "ちいかわ", character: "", kind: "인형" }) });

        const { data } = await (
            await handleLabCompare(post({ image: JPEG, models: [LITE], prompts: ["v1", "v2"] }), deps(fetchImpl))
        ).json();

        expect(data.results[0]).toMatchObject({ prompt: "v1", answer: {} });
        expect(data.results[1]).toMatchObject({ prompt: "v2", answer: { titleOriginal: "ちいかわ", kind: "인형" } });
    });

    it("목록에 없는 안내문은 쓰지 않는다. 하나도 없으면 400 이다 (#501)", async () => {
        const fetchImpl = gemini({ [LITE]: () => answerOf({ title: "x" }) });

        const some = await handleLabCompare(
            post({ image: JPEG, models: [LITE], prompts: ["v9", "v1"] }),
            deps(fetchImpl),
        );
        const none = await handleLabCompare(post({ image: JPEG, models: [LITE], prompts: ["v9"] }), deps(fetchImpl));

        expect((await some.json()).data.results.map((result: { prompt: string }) => result.prompt)).toEqual(["v1"]);
        expect(none.status).toBe(400);
        expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it("키와 받은 그림을 응답에 담지 않는다", async () => {
        const fetchImpl = vi.fn<typeof fetch>(
            async () => new Response(`{"error":"bad ${KEY} ${JPEG}"}`, { status: 400 }),
        );

        const text = await (await handleLabCompare(post({ image: JPEG }), deps(fetchImpl))).text();

        expect(text).not.toContain(KEY);
        expect(text).not.toContain(JPEG);
    });
});
