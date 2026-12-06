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

async function run(signal: AbortSignal, assets: readonly ModelAsset[]): Promise<void> {
    if (signal.aborted || !(await waitForWorker(signal))) return;
    for (const asset of assets) {
        if (signal.aborted) return;
        if (asset.delivery !== "background") continue;
        if (await isAssetCached(asset)) {
            setAttempt(asset.id, null);
            continue;
        }
        if (!shouldRetry(lastAttempt(asset.id), Date.now())) continue;
        const decision = decidePrefetch(await readEnv(), assetBytes(asset));
        if (!decision.run) continue;

        setAttempt(asset.id, Date.now());
        const result = await prefetchAsset(asset, { signal });
        // 화면을 벗어나서 멈춘 것은 실패로 치지 않는다 — 다음에 바로 다시 해 본다
        if (result !== "failed") setAttempt(asset.id, null);
    }
}

let current: { promise: Promise<void>; signal: AbortSignal } | null = null;

/**
 * 받을 것이 있고 받아도 되면 하나씩 받는다. 이미 돌고 있으면 그것이 끝나기를 기다린다.
 * 돌던 것이 멈추라는 신호를 받은 뒤(화면을 벗어남)에 부르면 그것이 정리된 다음에 새로 시작한다.
 */
export function startBackgroundPrefetch(
    signal: AbortSignal,
    assets: readonly ModelAsset[] = MODEL_ASSETS,
): Promise<void> {
    if (current && !current.signal.aborted) return current.promise;
    const previous = current?.promise ?? Promise.resolve();
    const promise: Promise<void> = previous
        .then(() => run(signal, assets))
        .finally(() => {
            if (current?.promise === promise) current = null;
        });
    current = { promise, signal };
    return promise;
}
