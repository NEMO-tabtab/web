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
        /** 한도 오류(quota)일 때 Gemini 가 알려 준 것 — 이 모델을 얼마나 쉬게 할지 정하는 데 쓴다 */
        readonly quota?: QuotaHint,
    ) {
        super(`gemini ${kind}${status ? ` ${status}` : ""}`);
        this.name = "GeminiError";
    }
}

/** 한도 오류가 알려 준 것. `retryAfterMs` = 다시 해 봐도 되는 때까지, `daily` = 하루 한도를 다 썼다 */
export interface QuotaHint {
    retryAfterMs?: number;
    daily: boolean;
}

/**
 * 429 응답 본문에서 쉬어야 할 시간의 단서를 읽는다. Google 의 오류 모양(`error.details` 의 `RetryInfo.retryDelay`,
 * `QuotaFailure.violations[].quotaId`)을 따르지만 문서에 적혀 있지 않아서, 못 읽으면 빈 단서(`daily: false`)로 둔다.
 */
export function parseQuotaHint(body: unknown): QuotaHint {
    const hint: QuotaHint = { daily: false };
    if (!body || typeof body !== "object") return hint;
    const error = (body as { error?: { details?: unknown } }).error;
    const details = Array.isArray(error?.details) ? (error.details as unknown[]) : [];
    for (const detail of details) {
        if (!detail || typeof detail !== "object") continue;
        const { retryDelay, violations } = detail as { retryDelay?: unknown; violations?: unknown };
        const seconds = typeof retryDelay === "string" ? /^(\d+(?:\.\d+)?)s$/.exec(retryDelay) : null;
        if (seconds) hint.retryAfterMs = Math.round(Number(seconds[1]) * 1000);
        if (Array.isArray(violations)) {
            // 하루 한도의 이름에는 PerDay 가 든다(예: GenerateRequestsPerDayPerProjectPerModel-FreeTier)
            for (const violation of violations as { quotaId?: unknown }[]) {
                if (typeof violation?.quotaId === "string" && violation.quotaId.includes("PerDay")) hint.daily = true;
            }
        }
    }
    return hint;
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
        if (res.status === 429) {
            const hint = parseQuotaHint(await res.json().catch(() => null));
            throw new GeminiError("quota", 429, hint);
        }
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

/*
 * 모델을 두 개 이상 섞어 쓴다(#327). 높은 모델에 먼저 묻고, 무료 한도가 찼다는 답(429)을 받으면 같은 요청을
 * 다음 모델에 다시 보낸다. 무료 등급의 남은 횟수는 Google 이 미리 알려 주지 않으므로, 남은 횟수를 읽어서 고르는 것이
 * 아니라 한도가 찼다는 답을 받았을 때 내려가는 방식이다.
 */

/** 한도가 찬 모델을 쉬게 하는 시간의 범위(ms) */
const COOL_MIN_MS = 10_000;
const COOL_DEFAULT_MS = 60_000;
const COOL_DAILY_MS = 30 * 60_000;
const COOL_MAX_MS = 60 * 60_000;
/** 이보다 적게 남았으면 다른 모델을 더 기다리지 않는다 */
const MIN_ATTEMPT_MS = 3_000;

/**
 * 모델 이름 → 이 시각(ms)까지 쉰다. 이 서버 인스턴스의 메모리에만 있어서 다른 인스턴스와 나누지 않는다.
 * 틀려도 한도가 찬 모델에 헛된 요청이 한 번 더 갈 뿐이다.
 */
const cooldowns = new Map<string, number>();

/** 테스트에서 쓴다 */
export function resetModelCooldowns(): void {
    cooldowns.clear();
}

/** 한도가 찼다는 답을 받은 모델을 얼마나 쉬게 할지. 하루 한도면 길게, 그 밖에는 알려 준 시간(없으면 1분) */
export function cooldownMs(hint: QuotaHint | undefined): number {
    const base = hint?.daily
        ? Math.max(COOL_DAILY_MS, hint.retryAfterMs ?? 0)
        : (hint?.retryAfterMs ?? COOL_DEFAULT_MS);
    return Math.min(COOL_MAX_MS, Math.max(COOL_MIN_MS, base));
}

export interface ModelStep {
    model: string;
    /** 이 모델의 답을 기다리는 가장 긴 시간(ms) */
    timeoutMs: number;
}

export interface FallbackOptions extends Omit<GenerateJsonOptions, "model" | "timeoutMs"> {
    /** 위에서부터 먼저 묻는다 */
    steps: readonly ModelStep[];
    /** 모든 시도를 합쳐 기다릴 수 있는 시간(ms). 서버 함수의 제한 시간 안이어야 한다 */
    budgetMs: number;
    /** 테스트에서 바꿔 끼운다 */
    now?: () => number;
}

/**
 * `steps` 순서대로 물어 처음 받은 답을 돌려준다. 어느 모델이 답했는지도 함께 돌려준다.
 * - 한도가 찼다는 답(429)을 받은 모델은 한동안 건너뛴다. 다만 마지막 모델은, 아무것도 묻지 못한 채 끝나지 않도록 한 번은 묻는다.
 * - 한도 말고도 시간 초과나 서버 오류면 다음 모델로 넘어간다.
 * - 모델이 질문을 거절했으면(blocked) 다른 모델도 같을 것이라 바로 끝낸다.
 * - 모두 실패하면 마지막 오류를 던진다.
 */
export async function generateJsonWithFallback({
    steps,
    budgetMs,
    now = Date.now,
    ...rest
}: FallbackOptions): Promise<{ answer: unknown; model: string }> {
    const startedAt = now();
    let lastError: GeminiError | null = null;
    let tried = false;

    for (const [index, step] of steps.entries()) {
        const last = index === steps.length - 1;
        if ((cooldowns.get(step.model) ?? 0) > now() && !(last && !tried)) continue;
        const remaining = budgetMs - (now() - startedAt);
        if (tried && remaining < MIN_ATTEMPT_MS) break;
        tried = true;
        try {
            const answer = await generateJson({
                ...rest,
                model: step.model,
                timeoutMs: Math.max(1, Math.min(step.timeoutMs, remaining)),
            });
            return { answer, model: step.model };
        } catch (error) {
            const failure = error instanceof GeminiError ? error : new GeminiError("upstream");
            lastError = failure;
            if (failure.kind === "quota") cooldowns.set(step.model, now() + cooldownMs(failure.quota));
            if (failure.kind === "blocked") throw failure;
        }
    }
    throw lastError ?? new GeminiError("quota");
}
