/*
 * 비회원 한도를 한 번 늘려 받았는지(#482) — 이 기기의 localStorage 에 적는다.
 *
 * 10개에 닿았을 때 고마움을 전하는 창에서 '계속 담기'를 누르면 적는다. 서버가 아니라 기기 안의 앱 쪽 제한이라
 * (#311 과 같은 전제), 앱 데이터를 지우면 다시 10개로 돌아간다. 일부러 지우는 사람까지 막으려는 것이 아니다.
 */

const KEY = "nemo:limit-extended";

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function storage(): Storage | null {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        // 사생활 보호 모드 등 — 늘려 받은 것을 적지 못할 뿐 앱은 계속 쓴다
        return null;
    }
}

/** 한도를 늘려 받았는가 */
export function isLimitExtended(): boolean {
    try {
        return storage()?.getItem(KEY) === "1";
    } catch {
        return false;
    }
}

/** 한도를 30개로 늘린다. 적지 못하면 false — 이번 화면에서만 담고 다음에 다시 묻는다 */
export function extendLimit(): boolean {
    try {
        const target = storage();
        if (!target) return false;
        target.setItem(KEY, "1");
        notify();
        return true;
    } catch {
        return false;
    }
}

export function subscribeLimitExtension(listener: () => void): () => void {
    listeners.add(listener);
    // 다른 탭에서 늘려 받은 것도 따라간다
    const onStorage = (event: StorageEvent) => {
        if (event.key === KEY || event.key === null) listener();
    };
    globalThis.addEventListener?.("storage", onStorage as EventListener);
    return () => {
        listeners.delete(listener);
        globalThis.removeEventListener?.("storage", onStorage as EventListener);
    };
}
