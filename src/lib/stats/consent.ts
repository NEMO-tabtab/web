/*
 * 사용 통계의 동의와 설치 번호(#369, 결정 기록 0016). 모두 이 기기의 localStorage 에만 둔다.
 *
 * - 동의: 정하지 않음 / 동의 / 거절. 동의하기 전에는 아무것도 모으지 않고 보내지 않는다.
 * - 설치 번호: 동의할 때 만드는 무작위 번호. 계정과 연결하지 않는다. 동의를 끄면 번호와 쌓아 둔 항목을 지운다.
 */

export type StatsConsent = "unset" | "granted" | "denied";

/** localStorage 의 일부. 시험에서 바꿔 끼운다 */
export type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const CONSENT_KEY = "nemo:stats-consent";
export const INSTALL_ID_KEY = "nemo:stats-id";
export const QUEUE_KEY = "nemo:stats-queue";

const CHANGE_EVENT = "nemo:stats-consent-change";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** 이 기기의 localStorage. 쓸 수 없으면(사생활 보호 모드 등, 서버에서 그릴 때) null — 동의한 적이 없는 것과 같다 */
export function browserStore(): KeyValueStore | null {
    try {
        return typeof window === "undefined" ? null : window.localStorage;
    } catch {
        return null;
    }
}

/** 기기에 적힌 값이 알려진 것이 아니면 '정하지 않음'으로 본다 */
export function parseConsent(value: unknown): StatsConsent {
    return value === "granted" || value === "denied" ? value : "unset";
}

export function readConsent(store: KeyValueStore | null = browserStore()): StatsConsent {
    try {
        return parseConsent(store?.getItem(CONSENT_KEY));
    } catch {
        return "unset";
    }
}

/** 무작위 번호. 보안 컨텍스트가 아닌 개발 서버(http://192.168.x.x)에서도 되게 대체 경로를 둔다 */
export function randomInstallId(): string {
    if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** 설치 번호. 동의하지 않았거나 번호가 이상하면 null */
export function readInstallId(store: KeyValueStore | null = browserStore()): string | null {
    try {
        const id = store?.getItem(INSTALL_ID_KEY);
        return id && UUID.test(id) ? id : null;
    } catch {
        return null;
    }
}

/**
 * 동의 상태를 적는다. 동의하면 설치 번호를 만들고, 거절하거나 지우면 번호와 쌓아 둔 항목을 지운다.
 * 저장소를 쓸 수 없으면 false — 동의한 것으로 치지 않는다.
 */
export function writeConsent(
    consent: StatsConsent,
    store: KeyValueStore | null = browserStore(),
    makeId: () => string = randomInstallId,
): boolean {
    if (!store) return false;
    try {
        if (consent === "unset") {
            store.removeItem(CONSENT_KEY);
        } else {
            store.setItem(CONSENT_KEY, consent);
        }
        if (consent === "granted") {
            if (!readInstallId(store)) store.setItem(INSTALL_ID_KEY, makeId());
        } else {
            store.removeItem(INSTALL_ID_KEY);
            store.removeItem(QUEUE_KEY);
        }
    } catch {
        return false;
    }
    if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
}

/** 동의가 바뀌면(이 화면에서든 다른 탭에서든) 알려 준다. 해제 함수를 돌려준다 */
export function subscribeConsent(listener: () => void): () => void {
    const onStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === CONSENT_KEY) listener();
    };
    window.addEventListener(CHANGE_EVENT, listener);
    window.addEventListener("storage", onStorage);
    return () => {
        window.removeEventListener(CHANGE_EVENT, listener);
        window.removeEventListener("storage", onStorage);
    };
}
