import type { PrefetchEnv } from "./policy";

/** 브라우저가 알려 주는 연결 정보. 표준이 아니라서 형식을 직접 적는다(안드로이드 크롬에만 있는 값이 있다) */
interface NetworkInformationLike extends EventTarget {
    type?: string;
    effectiveType?: string;
    saveData?: boolean;
    downlink?: number;
}

export function getConnection(): NetworkInformationLike | undefined {
    return (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
}

export interface EnvDetail extends PrefetchEnv {
    effectiveType?: string;
    downlink?: number;
    persisted?: boolean;
}

/** 지금 이 기기의 상태를 읽는다. 읽지 못하는 값은 비워 둔다 */
export async function readEnv(): Promise<EnvDetail> {
    const connection = getConnection();
    let storage: PrefetchEnv["storage"];
    let persisted: boolean | undefined;
    try {
        const estimate = await navigator.storage?.estimate?.();
        if (estimate) storage = { quota: estimate.quota, usage: estimate.usage };
        persisted = await navigator.storage?.persisted?.();
    } catch {
        // 저장 공간을 못 읽으면 막지 않는다
    }
    return {
        online: navigator.onLine,
        hasWorker: Boolean(navigator.serviceWorker?.controller),
        saveData: Boolean(connection?.saveData),
        connectionType: connection?.type,
        effectiveType: connection?.effectiveType,
        downlink: connection?.downlink,
        storage,
        persisted,
    };
}

/**
 * 서비스 워커가 이 화면을 맡을 때까지 기다린다. 맡지 못하면 false — 받아도 저장되지 않는다.
 * 첫 방문에는 서비스 워커가 화면을 미리 받아 두느라 설치가 늦을 수 있어서, 설치(`ready`)는 시간 제한 없이 기다리되
 * 화면을 벗어나(abort) 멈추라는 신호가 오면 그만둔다. 설치가 끝났는데 아직 맡지 않았으면 `timeoutMs` 만 더 기다린다.
 * 모델(background.ts)과 글꼴(src/lib/fonts/background.ts)의 미리 받기가 함께 쓴다.
 */
export async function waitForWorker(signal: AbortSignal, timeoutMs = 15000): Promise<boolean> {
    const container = navigator.serviceWorker;
    if (!container || signal.aborted) return false;

    const installed = await new Promise<boolean>((resolve) => {
        const onAbort = () => resolve(false);
        signal.addEventListener("abort", onAbort, { once: true });
        container.ready
            .then(
                () => resolve(true),
                () => resolve(false),
            )
            .finally(() => signal.removeEventListener("abort", onAbort));
    });
    if (!installed || signal.aborted) return false;
    if (container.controller) return true;

    return new Promise<boolean>((resolve) => {
        const finish = (value: boolean) => {
            clearTimeout(timer);
            container.removeEventListener("controllerchange", onChange);
            signal.removeEventListener("abort", onAbort);
            resolve(value);
        };
        const onChange = () => finish(true);
        const onAbort = () => finish(false);
        const timer = setTimeout(() => finish(false), timeoutMs);
        container.addEventListener("controllerchange", onChange);
        signal.addEventListener("abort", onAbort);
    });
}
