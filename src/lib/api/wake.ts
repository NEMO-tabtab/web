import { API_CONFIGURED, apiFetch } from "./client";

/*
 * 잠든 서버 깨우기(#307).
 *
 * 서버(무료 요금제)는 한동안 요청이 없으면 잠들고, 깨우는 첫 요청에 114초(2026-11-19)·140초(2026-12-02)가 걸린 적이 있다.
 * 잠든 서버에 로그인·가입 같은 요청을 바로 보내면 60초에 포기하고, 가입은 서버가 늦게 처리했는지 알 수 없게 된다.
 * 그래서 서버를 부르는 쪽은 먼저 여기서 깨운 뒤에 보낸다. 로그인·가입 화면, 기록 올리기, 회원 탈퇴가 같은 부품을 쓴다.
 *
 * - 깨우는 요청(`GET /api/health`)은 한 번에 하나만 보낸다. 여러 곳이 동시에 물어도 같은 요청을 함께 기다린다
 * - 깨어 있다고 확인한 뒤 5분 동안은 다시 묻지 않는다. 실패는 기억하지 않아서 다음에 다시 보낸다
 * - 기다리기를 그만두어도(`signal`) 깨우는 요청은 계속 간다. 깨어나면 다음 요청이 바로 나간다
 * - 앱을 열 때마다 깨우지 않는다. 서버를 부르는 화면(로그인·가입)을 열 때와 서버에 보내기 직전에만 깨운다
 */

/** 잠든 서버가 깨는 데 114초(2026-11-19), 140초(2026-12-02)가 걸린 적이 있다 */
export const WAKE_TIMEOUT_MS = 150_000;

/** 깨어 있다고 확인한 뒤 다시 묻지 않는 시간. 서버는 한동안 요청이 없으면 다시 잠든다 */
export const AWAKE_FOR_MS = 5 * 60 * 1000;

let awakeAt: number | null = null;
let inflight: Promise<void> | null = null;

/** 기다리기를 그만뒀다 — 서버가 깨어나지 못한 것이 아니다 */
export class WakeCancelled extends Error {
    constructor() {
        super("서버를 기다리다 그만뒀어요.");
        this.name = "WakeCancelled";
    }
}

export const isWakeCancelled = (error: unknown): error is WakeCancelled => error instanceof WakeCancelled;

/** 최근에 서버가 깨어 있다고 확인했는가 */
export function isServerAwake(now: number = Date.now()): boolean {
    return awakeAt !== null && now - awakeAt < AWAKE_FOR_MS;
}

/** 깨우는 요청 하나. 이미 가는 중이면 그것을 함께 기다린다 */
function sendWake(): Promise<void> {
    if (inflight) return inflight;
    const request: Promise<void> = apiFetch({ method: "GET", path: "/api/health", timeoutMs: WAKE_TIMEOUT_MS })
        .then(() => {
            awakeAt = Date.now();
        })
        .finally(() => {
            if (inflight === request) inflight = null;
        });
    inflight = request;
    return request;
}

/** 기다리는 쪽만 그만둔다. 깨우는 요청은 그대로 간다 */
function untilCancelled(wake: Promise<void>, signal: AbortSignal): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        if (signal.aborted) {
            reject(new WakeCancelled());
            return;
        }
        const onAbort = () => reject(new WakeCancelled());
        signal.addEventListener("abort", onAbort, { once: true });
        wake.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
    });
}

/**
 * 서버가 깨어날 때까지 기다린다. 깨어 있다고 최근에 확인했으면 바로 끝난다.
 * 깨우지 못하면(시간 초과·연결 실패·서버 오류) `ApiError` 를 던지고, `signal` 로 그만두면 `WakeCancelled` 를 던진다.
 * 서버 주소가 없는 빌드에서는 부를 서버가 없으므로 기다리지 않는다.
 */
export function wakeServer({ signal }: { signal?: AbortSignal } = {}): Promise<void> {
    if (!API_CONFIGURED || isServerAwake()) return Promise.resolve();
    const wake = sendWake();
    return signal ? untilCancelled(wake, signal) : wake;
}

/** 화면을 열 때 미리 깨워 둔다. 기다리지 않고, 실패해도 조용히 넘어간다 — 보내기 직전에 다시 확인한다 */
export function prewarmServer(): void {
    // 연결이 없으면 깨울 수 없다. 연결이 돌아온 뒤 보낼 때 다시 확인한다
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    wakeServer().catch(() => undefined);
}

/** 시험에서 기억을 비운다 */
export function resetServerWake(): void {
    awakeAt = null;
    inflight = null;
}
