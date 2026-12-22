import { readDownloadConsent } from "./consent";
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
        // 연결 종류를 모르는 기기에서 받아 두기를 허락했는가(#559)
        unknownNetworkOk: readDownloadConsent() === "yes",
        effectiveType: connection?.effectiveType,
        downlink: connection?.downlink,
        storage,
        persisted,
    };
}
