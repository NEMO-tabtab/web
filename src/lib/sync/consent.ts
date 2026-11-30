/*
 * "기기의 기록을 계정에 올릴까요?"에 대한 답. 계정마다 한 번 묻고 이 기기에 적어 둔다.
 * 답이 없으면 올리지 않는다.
 */

export type UploadConsent = "yes" | "no";

const KEY = "nemo:upload-consent";

const listeners = new Set<() => void>();

function readAll(): Record<string, unknown> {
    try {
        const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? "{}");
        return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    } catch {
        return {};
    }
}

/** 아직 답하지 않았으면 null */
export function readConsent(userIdx: number): UploadConsent | null {
    const value = readAll()[String(userIdx)];
    return value === "yes" || value === "no" ? value : null;
}

export function saveConsent(userIdx: number, consent: UploadConsent): void {
    try {
        globalThis.localStorage?.setItem(KEY, JSON.stringify({ ...readAll(), [userIdx]: consent }));
    } catch {
        // 저장하지 못하면 다음에 다시 묻는다
    }
    listeners.forEach((listener) => listener());
}

export function subscribeConsent(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
