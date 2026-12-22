/*
 * 모델을 백그라운드로 받아 둬도 되는지 가리는 규칙(#340). 화면과 떼어 둔 순수 함수라 테스트로 확인한다(policy.test.ts).
 * 모바일 데이터로 모르는 사이에 받지 않게 하는 것이 가장 큰 이유다(결정 기록 0010, 원칙 P4).
 */

export interface PrefetchEnv {
    online: boolean;
    /** 서비스 워커가 이 화면을 맡고 있는가. 아니면 받아도 저장되지 않는다 */
    hasWorker: boolean;
    /** 데이터 절약 모드 */
    saveData: boolean;
    /** `navigator.connection.type`. 안드로이드 크롬에만 있다. 모르면 undefined */
    connectionType?: string;
    /**
     * 연결 종류를 몰라도 받아도 된다고 사용자가 허락했는가(#559). 아이폰 사파리는 연결 종류를 알려 주지 않아
     * 묻지 않으면 한 번도 미리 받지 못한다. 연결 종류를 아는 기기(모바일 데이터 등)에는 쓰지 않는다
     */
    unknownNetworkOk?: boolean;
    /** 남은 저장 공간을 알면(`navigator.storage.estimate()`) */
    storage?: { quota?: number; usage?: number };
}

export type PrefetchReason =
    | "ok"
    | "offline"
    | "no-worker"
    | "save-data"
    | "metered"
    | "unknown-network"
    | "low-storage";

export interface PrefetchDecision {
    run: boolean;
    reason: PrefetchReason;
}

/** 이 만큼은 남아 있어야 받는다 — 받을 크기의 몇 배와 최소 값 중 큰 쪽 */
const FREE_FACTOR = 4;
const FREE_MIN_BYTES = 150 * 1024 * 1024;

/** 알려진 값 가운데 무료로 쓸 수 있다고 보는 연결 */
const UNMETERED = new Set(["wifi", "ethernet"]);

export function decidePrefetch(env: PrefetchEnv, needBytes: number): PrefetchDecision {
    if (!env.online) return { run: false, reason: "offline" };
    if (!env.hasWorker) return { run: false, reason: "no-worker" };
    if (env.saveData) return { run: false, reason: "save-data" };
    if (env.connectionType === undefined) {
        if (!env.unknownNetworkOk) return { run: false, reason: "unknown-network" };
    } else if (!UNMETERED.has(env.connectionType)) return { run: false, reason: "metered" };
    const { quota, usage } = env.storage ?? {};
    if (quota !== undefined && usage !== undefined) {
        const free = quota - usage;
        if (free < Math.max(needBytes * FREE_FACTOR, FREE_MIN_BYTES)) return { run: false, reason: "low-storage" };
    }
    return { run: true, reason: "ok" };
}

/** 사람이 읽는 까닭 */
export const REASON_TEXT: Record<PrefetchReason, string> = {
    ok: "받아도 돼요",
    offline: "오프라인이에요",
    "no-worker": "서비스 워커가 아직 이 화면을 맡지 않았어요",
    "save-data": "데이터 절약 모드예요",
    metered: "Wi-Fi가 아니에요(모바일 데이터 등)",
    "unknown-network": "연결 종류를 알 수 없고, 받아 두기를 허락받지 않았어요",
    "low-storage": "저장 공간이 모자라요",
};

/** 실패한 뒤 다시 시도하기까지 기다리는 시간(밀리초) */
export const RETRY_AFTER_MS = 6 * 60 * 60 * 1000;

/** 지난 시도로부터 충분히 지났는가 */
export function shouldRetry(lastAttemptAt: number | null, now: number): boolean {
    return lastAttemptAt === null || now - lastAttemptAt >= RETRY_AFTER_MS;
}
