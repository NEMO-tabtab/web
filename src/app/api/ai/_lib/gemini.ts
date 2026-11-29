/**
 * Gemini API 를 부르는 단 한 곳(#275). 서버에서만 돈다 — 키가 브라우저로 나가면 안 된다.
 *
 * 명세: https://aistudio.google.com/api-reference/generate-content/generate-content
 * 글자(와 그림 한 장)를 주고 JSON 하나를 받는 일만 한다. 무엇을 묻는지(프롬프트·응답 형식)는 기능 폴더의 `prompt.ts` 가 정한다.
 */

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

/**
 * - quota    : 무료 한도를 다 씀(429)
 * - timeout  : 제한 시간 안에 답이 없음
 * - blocked  : Gemini 가 질문을 거절함
 * - upstream : 그 밖의 실패(키가 틀림, 모델이 없어짐, 답이 JSON 이 아님 등)
 */
export type GeminiFailure = "quota" | "timeout" | "blocked" | "upstream";

export class GeminiError extends Error {
    constructor(
        readonly kind: GeminiFailure,
        readonly status?: number,
    ) {
        super(`gemini ${kind}${status ? ` ${status}` : ""}`);
        this.name = "GeminiError";
    }
}

export interface GenerateJsonOptions {
    apiKey: string;
    model: string;
    /** 모델에게 주는 역할과 규칙 */
    system: string;
    /** 사용자가 적은 글자. 규칙과 섞이지 않게 따로 보낸다 */
    user: string;
    /** 함께 보여 줄 그림 한 장. `data` 는 base64 */
    image?: { mimeType: string; data: string };
    /** 답의 형식(JSON Schema) */
    schema: Record<string, unknown>;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
}

interface GeminiResponse {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    promptFeedback?: { blockReason?: string };
}

/** 글자를 보내고 `schema` 모양의 JSON 을 받는다. 형식이 맞는지는 부른 쪽이 다시 확인한다 */
export async function generateJson({
    apiKey,
    model,
    system,
    user,
    image,
    schema,
    fetchImpl = fetch,
    timeoutMs = 12_000,
}: GenerateJsonOptions): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let body: GeminiResponse | null;
    try {
        const res = await fetchImpl(`${GEMINI_BASE}/models/${model}:generateContent`, {
            method: "POST",
            // 키는 주소(?key=)가 아니라 헤더로 보낸다 — 주소는 로그에 남기 쉽다
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: system }] },
                contents: [{ role: "user", parts: [...(image ? [{ inlineData: image }] : []), { text: user }] }],
                generationConfig: {
                    responseMimeType: "application/json",
                    responseJsonSchema: schema,
                    maxOutputTokens: 1024,
                },
            }),
            signal: controller.signal,
            cache: "no-store",
        });
        if (res.status === 429) throw new GeminiError("quota", 429);
        if (!res.ok) throw new GeminiError("upstream", res.status);
        body = (await res.json().catch(() => null)) as GeminiResponse | null;
    } catch (error) {
        if (error instanceof GeminiError) throw error;
        throw new GeminiError(controller.signal.aborted ? "timeout" : "upstream");
    } finally {
        clearTimeout(timer);
    }

    const text = (body?.candidates?.[0]?.content?.parts ?? [])
        .filter((part) => !part.thought)
        .map((part) => part.text ?? "")
        .join("");
    if (!text) throw new GeminiError(body?.promptFeedback?.blockReason ? "blocked" : "upstream");

    try {
        return JSON.parse(text) as unknown;
    } catch {
        throw new GeminiError("upstream");
    }
}
