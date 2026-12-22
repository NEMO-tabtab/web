import { readEnv } from "./env";
import { decidePrefetch, shouldRetry } from "./policy";
import { isAssetCached, prefetchAsset } from "./prefetch";
import { MODEL_ASSETS, assetBytes, type ModelAsset } from "./registry";

/*
 * 앱을 쓰다 한가할 때 모델을 조용히 받아 둔다(#340). 받아도 되는지는 policy.ts 가 가린다.
 * 한 번에 하나만 돈다. 실패하면 6시간 동안은 다시 시도하지 않는다(기기를 계속 괴롭히지 않는다).
 */

const attemptKey = (id: string) => `nemo:model-prefetch:${id}`;

function lastAttempt(id: string): number | null {
    try {
        const value = Number(localStorage.getItem(attemptKey(id)));
        return Number.isFinite(value) && value > 0 ? value : null;
    } catch {
        return null;
    }
}

function setAttempt(id: string, at: number | null) {
    try {
        if (at === null) localStorage.removeItem(attemptKey(id));
        else localStorage.setItem(attemptKey(id), String(at));
    } catch {
        // 저장소를 못 쓰면 다음에 또 시도할 뿐이다
    }
}

/** 서비스 워커가 이 화면을 맡을 때까지 잠시 기다린다. 맡지 못하면 false — 받아도 저장되지 않는다 */
async function waitForWorker(signal: AbortSignal, timeoutMs = 15000): Promise<boolean> {
    if (!navigator.serviceWorker) return false;
    // 서비스 워커를 등록하지 않는 곳(개발 서버)에서는 `ready` 가 끝나지 않는다 — 받기를 누른 화면이 멈춰 보인다
    if (!navigator.serviceWorker.controller && !(await navigator.serviceWorker.getRegistration())) return false;
    await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller) return true;
    return new Promise((resolve) => {
        const finish = (value: boolean) => {
            clearTimeout(timer);
            navigator.serviceWorker.removeEventListener("controllerchange", onChange);
            signal.removeEventListener("abort", onAbort);
            resolve(value);
        };
        const onChange = () => finish(true);
        const onAbort = () => finish(false);
        const timer = setTimeout(() => finish(false), timeoutMs);
        navigator.serviceWorker.addEventListener("controllerchange", onChange);
        signal.addEventListener("abort", onAbort);
    });
}

export interface BackgroundProgress {
    /** running: 받는 중, done: 모두 기기에 있음, failed: 하나라도 못 받음, skipped: 정책이 막아 받지 않음 */
    state: "running" | "done" | "failed" | "skipped";
    /** 기기에 있는 바이트(이번에 받은 것 포함) */
    loaded: number;
    /** 백그라운드로 받는 모델 전체의 바이트 */
    total: number;
}

/**
 * 받는 진행을 한 곳에서 알린다(#559). 이미 돌고 있는 받기에도 화면이 붙을 수 있게 마지막 값을 들고 있다.
 * 화면과 떼어 둔 것이라 테스트로 확인한다(background.test.ts).
 */
export function createProgressHub() {
    let last: BackgroundProgress | null = null;
    const listeners = new Set<(progress: BackgroundProgress) => void>();
    return {
        report(progress: BackgroundProgress) {
            last = progress;
            for (const listener of listeners) listener(progress);
        },
        /** 붙자마자 받는 중이면 지금 값을 한 번 알린다 */
        subscribe(listener: (progress: BackgroundProgress) => void): () => void {
            listeners.add(listener);
            if (last?.state === "running") listener(last);
            return () => listeners.delete(listener);
        },
        get last() {
            return last;
        },
    };
}

const hub = createProgressHub();
export const subscribeBackgroundProgress = hub.subscribe;

/** 백그라운드로 받는 모델 */
export const backgroundAssets = (assets: readonly ModelAsset[] = MODEL_ASSETS) =>
    assets.filter((asset) => asset.delivery === "background");

/** 아직 기기에 없는 백그라운드 모델의 바이트 */
export async function missingBackgroundBytes(assets: readonly ModelAsset[] = MODEL_ASSETS): Promise<number> {
    let missing = 0;
    for (const asset of backgroundAssets(assets)) if (!(await isAssetCached(asset))) missing += assetBytes(asset);
    return missing;
}

/** 끝난 뒤의 상태 — 모두 있으면 done, 받다 실패했으면 failed, 아무것도 받지 않았으면 skipped */
export function finalState(loaded: number, total: number, failed: boolean): BackgroundProgress["state"] {
    if (loaded >= total) return "done";
    return failed ? "failed" : "skipped";
}

async function run(signal: AbortSignal, assets: readonly ModelAsset[], force: boolean): Promise<void> {
    if (signal.aborted || !(await waitForWorker(signal))) return;
    const queue = backgroundAssets(assets);
    const total = queue.reduce((sum, asset) => sum + assetBytes(asset), 0);
    let loaded = 0;
    let failed = false;
    for (const asset of queue) {
        if (signal.aborted) return;
        if (await isAssetCached(asset)) {
            setAttempt(asset.id, null);
            loaded += assetBytes(asset);
            continue;
        }
        // 사용자가 '받아 두기'를 눌렀으면(force) 지난 실패 뒤 6시간을 기다리지 않는다
        if (!force && !shouldRetry(lastAttempt(asset.id), Date.now())) continue;
        const decision = decidePrefetch(await readEnv(), assetBytes(asset));
        if (!decision.run) continue;

        setAttempt(asset.id, Date.now());
        const before = loaded;
        hub.report({ state: "running", loaded: before, total });
        const result = await prefetchAsset(asset, {
            signal,
            onProgress: (progress) =>
                hub.report({ state: "running", loaded: before + Math.min(progress.loaded, assetBytes(asset)), total }),
        });
        // 화면을 벗어나서 멈춘 것은 실패로 치지 않는다 — 다음에 바로 다시 해 본다
        if (result !== "failed") setAttempt(asset.id, null);
        if (result === "aborted") return;
        if (result === "done") loaded = before + assetBytes(asset);
        else failed = true;
    }
    hub.report({ state: finalState(loaded, total, failed), loaded, total });
}

let current: { promise: Promise<void>; signal: AbortSignal } | null = null;

/**
 * 받을 것이 있고 받아도 되면 하나씩 받는다. 이미 돌고 있으면 그것이 끝나기를 기다린다.
 * 돌던 것이 멈추라는 신호를 받은 뒤(화면을 벗어남)에 부르면 그것이 정리된 다음에 새로 시작한다.
 * 진행은 subscribeBackgroundProgress 로 받는다.
 */
export function startBackgroundPrefetch(
    signal: AbortSignal,
    assets: readonly ModelAsset[] = MODEL_ASSETS,
    { force = false }: { force?: boolean } = {},
): Promise<void> {
    if (current && !current.signal.aborted) return current.promise;
    const previous = current?.promise ?? Promise.resolve();
    const promise: Promise<void> = previous
        .then(() => run(signal, assets, force))
        .finally(() => {
            if (current?.promise === promise) current = null;
        });
    current = { promise, signal };
    return promise;
}
