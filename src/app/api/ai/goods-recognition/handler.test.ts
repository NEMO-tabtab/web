import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GOODS_IMAGE_MAX_CHARS } from "@/lib/ai/goodsRecognition";

import { resetModelCooldowns } from "../_lib/gemini";

import { handleGoodsRecognition } from "./handler";
import { HIGH_MODEL, LITE_MODEL, USER_TEXT } from "./prompt";

const KEY = "test-key";
/** JPEG 의 첫 바이트(FF D8 FF E0 …)로 시작하는 작은 base64 */
const JPEG = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBD";

const post = (body: unknown, headers: Record<string, string> = { origin: "https://nemo.test" }) =>
    new Request("https://nemo.test/api/ai/goods-recognition", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: typeof body === "string" ? body : JSON.stringify(body),
    });

const gemini = (answer: unknown, status = 200) =>
    vi.fn<typeof fetch>(
        async () =>
            new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] }), {
                status,
            }),
    );

const FOUND = { title: "치이카와", character: "하치와레", kind: "인형" };

beforeEach(() => {
    // 한도가 찬 모델을 쉬게 한 기억이 다음 시험으로 넘어가지 않게
    resetModelCooldowns();
});

afterEach(() => {
    vi.restoreAllMocks();
});

/** 요청 주소에 든 모델 이름 */
const modelOf = (call: Parameters<typeof fetch>) => /models\/([^:]+):/.exec(String(call[0]))?.[1];

describe("문지기", () => {
    it("Origin 이 없거나 다른 사이트면 Gemini 를 부르지 않고 403", async () => {
        const fetchImpl = gemini(FOUND);

        const none = await handleGoodsRecognition(post({ image: JPEG }, {}), { apiKey: KEY, fetchImpl });
        const other = await handleGoodsRecognition(post({ image: JPEG }, { origin: "https://evil.test" }), {
            apiKey: KEY,
            fetchImpl,
        });

        expect([none.status, other.status]).toEqual([403, 403]);
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("JPEG 가 아니거나 너무 큰 그림은 400", async () => {
        const fetchImpl = gemini(FOUND);
        const deps = { apiKey: KEY, fetchImpl };
        const png = "iVBORw0KGgoAAAANSUhEUgAA";

        expect((await handleGoodsRecognition(post({ image: png }), deps)).status).toBe(400);
        expect((await handleGoodsRecognition(post({ image: "/9j/ <script>" }), deps)).status).toBe(400);
        expect((await handleGoodsRecognition(post({ image: "" }), deps)).status).toBe(400);
        expect((await handleGoodsRecognition(post({}), deps)).status).toBe(400);
        expect(
            (await handleGoodsRecognition(post({ image: "/9j/" + "A".repeat(GOODS_IMAGE_MAX_CHARS) }), deps)).status,
        ).toBe(400);
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("키가 없으면(미리보기·로컬) 503", async () => {
        const fetchImpl = gemini(FOUND);

        const res = await handleGoodsRecognition(post({ image: JPEG }), { apiKey: undefined, fetchImpl });

        expect(res.status).toBe(503);
        expect(fetchImpl).not.toHaveBeenCalled();
    });
});

describe("알아보기", () => {
    it("작품·캐릭터·종류를 백엔드와 같은 봉투로 답한다", async () => {
        const res = await handleGoodsRecognition(post({ image: JPEG }), { apiKey: KEY, fetchImpl: gemini(FOUND) });

        expect(res.status).toBe(200);
        expect(res.headers.get("Cache-Control")).toBe("no-store");
        expect(await res.json()).toEqual({ success: true, message: "OK", code: 200, data: FOUND });
    });

    it("그림은 받은 그대로 한 장만, 키는 헤더로만 보낸다", async () => {
        const fetchImpl = gemini(FOUND);

        await handleGoodsRecognition(post({ image: JPEG, name: "언니가 준 것" }), { apiKey: KEY, fetchImpl });

        const [url, init] = fetchImpl.mock.calls[0];
        expect(String(url)).not.toContain(KEY);
        expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe(KEY);
        const sent = JSON.parse(String(init?.body));
        expect(sent.contents[0].parts).toEqual([
            { inlineData: { mimeType: "image/jpeg", data: JPEG } },
            { text: USER_TEXT },
        ]);
        // 요청에 딸려 온 다른 값은 모델로 가지 않는다
        expect(String(init?.body)).not.toContain("언니가 준 것");
    });

    it("모르는 칸은 빼고 답한다", async () => {
        const fetchImpl = gemini({ title: "치이카와", character: "", kind: "키링" });

        const res = await handleGoodsRecognition(post({ image: JPEG }), { apiKey: KEY, fetchImpl });

        expect((await res.json()).data).toEqual({ title: "치이카와", kind: "키링" });
    });

    it("AI 가 모르면 실패가 아니라 빈 답이다", async () => {
        const unknown = await handleGoodsRecognition(post({ image: JPEG }), {
            apiKey: KEY,
            fetchImpl: gemini({ title: "", character: "", kind: "" }),
        });
        const kindOnly = await handleGoodsRecognition(post({ image: JPEG }), {
            apiKey: KEY,
            fetchImpl: gemini({ title: "", character: "", kind: "피규어" }),
        });

        expect(unknown.status).toBe(200);
        expect((await unknown.json()).data).toEqual({});
        expect((await kindOnly.json()).data).toEqual({});
    });

    it("양식의 나머지 칸도 같은 규칙으로 거른다 — 맞는 값은 남고, 틀린 바코드·상태는 버린다 (#378)", async () => {
        const good = await handleGoodsRecognition(post({ image: JPEG }), {
            apiKey: KEY,
            fetchImpl: gemini({ ...FOUND, barcode: "4901234567894", status: "NEW" }),
        });
        const bad = await handleGoodsRecognition(post({ image: JPEG }), {
            apiKey: KEY,
            fetchImpl: gemini({ ...FOUND, barcode: "4901234567895", status: "GOOD" }),
        });

        expect((await good.json()).data).toEqual({ ...FOUND, barcode: "4901234567894", status: "NEW" });
        expect((await bad.json()).data).toEqual(FOUND);
    });

    it("모델명은 화면에서 숨겨서 묻지도 받지도 않는다 — 모델이 답해도 응답에 싣지 않는다 (#398)", async () => {
        const fetchImpl = gemini({ ...FOUND, modelName: "NM-001" });

        const response = await handleGoodsRecognition(post({ image: JPEG }), { apiKey: KEY, fetchImpl });

        expect((await response.json()).data).toEqual(FOUND);
        const sent = JSON.parse(String(fetchImpl.mock.calls[0][1]?.body));
        expect(sent.systemInstruction.parts[0].text).not.toMatch(/model number|modelName/);
    });

    it("Gemini 에는 칸마다 설명이 붙은 양식과 카테고리 목록을 보낸다 (#378)", async () => {
        const fetchImpl = gemini(FOUND);

        await handleGoodsRecognition(post({ image: JPEG }), { apiKey: KEY, fetchImpl });

        const sent = JSON.parse(String(fetchImpl.mock.calls[0][1]?.body));
        const properties = sent.generationConfig.responseJsonSchema.properties;
        expect(Object.keys(properties)).toEqual([
            "title",
            "character",
            "kind",
            "otherKinds",
            "brand",
            "barcode",
            "status",
        ]);
        expect(properties.otherKinds).toMatchObject({ type: "array", items: { type: "string" }, maxItems: 2 });
        expect(properties.kind.description).toContain("피규어");
        expect(sent.systemInstruction.parts[0].text).toContain("아크릴 키링");
    });

    it("카테고리의 다른 후보는 목록 안의 말만, 가장 알맞은 것과 겹치지 않게 둘까지 남긴다 (#493)", async () => {
        const fetchImpl = gemini({
            ...FOUND,
            kind: "키링",
            otherKinds: ["인형", "키링", "자석", "기타", "피규어", "스티커"],
        });

        const res = await handleGoodsRecognition(post({ image: JPEG }), { apiKey: KEY, fetchImpl });

        expect((await res.json()).data).toEqual({ ...FOUND, kind: "키링", otherKinds: ["인형", "피규어"] });
    });

    it("다른 후보가 배열이 아니어도 알아본 나머지는 잃지 않는다 (#493)", async () => {
        const fetchImpl = gemini({ ...FOUND, otherKinds: "인형" });

        const res = await handleGoodsRecognition(post({ image: JPEG }), { apiKey: KEY, fetchImpl });

        expect(res.status).toBe(200);
        expect((await res.json()).data).toEqual(FOUND);
    });

    it("일본어로 답한 칸은 버린다", async () => {
        const fetchImpl = gemini({ title: "ちいかわ", character: "하치와레", kind: "ぬいぐるみ" });

        const res = await handleGoodsRecognition(post({ image: JPEG }), { apiKey: KEY, fetchImpl });

        expect((await res.json()).data).toEqual({ character: "하치와레" });
    });
});

describe("모델 두 개 섞어 쓰기(#327)", () => {
    const silence = () => vi.spyOn(console, "error").mockImplementation(() => {});
    const ok = (answer: unknown) =>
        new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] }));

    it("높은 모델이 답하고, 어느 모델이 답했는지 헤더로 알린다", async () => {
        const fetchImpl = gemini(FOUND);

        const res = await handleGoodsRecognition(post({ image: JPEG }), { apiKey: KEY, fetchImpl });

        expect(res.headers.get("x-ai-model")).toBe(HIGH_MODEL);
        expect(fetchImpl).toHaveBeenCalledTimes(1);
        expect(modelOf(fetchImpl.mock.calls[0])).toBe(HIGH_MODEL);
        // 본문의 모양은 그대로다
        expect(await res.json()).toEqual({ success: true, message: "OK", code: 200, data: FOUND });
    });

    it("높은 모델의 한도가 차면 가벼운 모델이 답하고, 사용자에게는 오류가 보이지 않는다", async () => {
        silence();
        const fetchImpl = vi.fn<typeof fetch>(async (...call) =>
            modelOf(call) === HIGH_MODEL ? new Response("{}", { status: 429 }) : ok(FOUND),
        );

        const res = await handleGoodsRecognition(post({ image: JPEG }), { apiKey: KEY, fetchImpl });

        expect(res.status).toBe(200);
        expect(res.headers.get("x-ai-model")).toBe(LITE_MODEL);
        expect((await res.json()).data).toEqual(FOUND);
    });

    it("한도가 찬 높은 모델은 다음 요청에서 건너뛴다", async () => {
        const fetchImpl = vi.fn<typeof fetch>(async (...call) =>
            modelOf(call) === HIGH_MODEL ? new Response("{}", { status: 429 }) : ok(FOUND),
        );
        const deps = { apiKey: KEY, fetchImpl };

        await handleGoodsRecognition(post({ image: JPEG }), deps);
        fetchImpl.mockClear();
        await handleGoodsRecognition(post({ image: JPEG }), deps);

        expect(fetchImpl.mock.calls.map(modelOf)).toEqual([LITE_MODEL]);
    });

    it("두 모델 모두 한도가 차면 한도 오류다", async () => {
        silence();

        const res = await handleGoodsRecognition(post({ image: JPEG }), { apiKey: KEY, fetchImpl: gemini({}, 429) });

        expect(res.status).toBe(429);
        expect((await res.json()).error).toBe("AI_QUOTA");
    });
});

describe("실패", () => {
    const silence = () => vi.spyOn(console, "error").mockImplementation(() => {});

    it("답이 약속한 모양이 아니면 502", async () => {
        const res = await handleGoodsRecognition(post({ image: JPEG }), { apiKey: KEY, fetchImpl: gemini("하치와레") });

        expect(res.status).toBe(502);
    });

    it("무료 한도를 다 쓰면 429", async () => {
        silence();

        const res = await handleGoodsRecognition(post({ image: JPEG }), { apiKey: KEY, fetchImpl: gemini({}, 429) });

        expect(res.status).toBe(429);
        expect((await res.json()).error).toBe("AI_QUOTA");
    });

    it("실패해도 받은 그림과 키를 응답과 로그에 남기지 않는다", async () => {
        const logged = silence();
        const fetchImpl = vi.fn<typeof fetch>(async () => new Response(`{"error":"bad ${KEY}"}`, { status: 400 }));

        const res = await handleGoodsRecognition(post({ image: JPEG }), { apiKey: KEY, fetchImpl });
        const text = (await res.text()) + JSON.stringify(logged.mock.calls);

        expect(res.status).toBe(502);
        expect(text).not.toContain(KEY);
        expect(text).not.toContain(JPEG);
    });
});
