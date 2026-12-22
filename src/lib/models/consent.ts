/*
 * 연결 종류를 모르는 기기에서 모델을 미리 받아 둬도 되는지 한 번 묻고, 그 답을 기기에 적어 둔다(#559).
 * 아이폰 사파리는 지금 Wi-Fi 인지 알려 주지 않는다. 묻지 않으면 미리 받기 정책(policy.ts)이 한 번도 받지 않는다.
 * - yes: 그 뒤로는 연결 종류를 몰라도 앱을 열 때 빠진 파일을 받아 둔다.
 * - no('나중에'): 다시 묻지 않는다. 쓸 때마다 '오려 보기'로 받는 것은 그대로 된다.
 */

const KEY = "nemo:model-download-ok";

export type DownloadConsent = "yes" | "no" | null;

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function browserStorage(): StorageLike | null {
    try {
        return typeof localStorage === "undefined" ? null : localStorage;
    } catch {
        return null;
    }
}

export function readDownloadConsent(storage: StorageLike | null = browserStorage()): DownloadConsent {
    try {
        const value = storage?.getItem(KEY);
        return value === "yes" || value === "no" ? value : null;
    } catch {
        return null;
    }
}

const listeners = new Set<(consent: DownloadConsent) => void>();

export function writeDownloadConsent(value: "yes" | "no", storage: StorageLike | null = browserStorage()): void {
    try {
        storage?.setItem(KEY, value);
    } catch {
        // 적지 못하면 다음에 한 번 더 물을 뿐이다
    }
    for (const listener of listeners) listener(value);
}

/** 다른 자리의 카드가 답을 적으면 알린다 — 같은 화면에서 두 번 묻지 않게 */
export function onDownloadConsent(listener: (consent: DownloadConsent) => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export interface DownloadAskInput {
    /** `navigator.connection.type` — 모르면 undefined */
    connectionType?: string;
    online: boolean;
    consent: DownloadConsent;
    /** 아직 기기에 없는 백그라운드 모델의 바이트 */
    missingBytes: number;
}

/**
 * '받아 둘까요?'를 물을지. 연결 종류를 모르고, 아직 답하지 않았고, 받을 것이 남아 있을 때만 묻는다.
 * 연결 종류를 아는 기기는 지금처럼 Wi-Fi 에서만 조용히 받는다 — 모바일 데이터에서 묻지 않는다.
 */
export function needsDownloadAsk({ connectionType, online, consent, missingBytes }: DownloadAskInput): boolean {
    return connectionType === undefined && online && consent === null && missingBytes > 0;
}

/** 받을 크기를 MB 로(1MB = 1024×1024 바이트, 앱의 다른 안내와 같은 셈) */
export const toMegabytes = (bytes: number): number => Math.round(bytes / 1024 / 1024);
