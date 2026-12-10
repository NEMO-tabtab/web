import type { ModelAsset } from "./registry";
import { assetBytes } from "./registry";

/*
 * 모델 파일을 미리 받아 두는 일(#340). 받기는 화면에서 `fetch` 만 하면 된다 — 서비스 워커의 캐시 규칙(sw.ts)이
 * 같은 주소의 응답을 저장하고, 설치 때 함께 받는 것(install)은 사전 캐시에 이미 있다. 그래서 여기서는 캐시를 직접 쓰지 않는다.
 * 서비스 워커가 담지 않는 MobileSAM 만 그쪽 코드에 맡긴다(registry.ts 의 fetcher, #465).
 */

/** 브라우저의 캐시와 받기를 바꿔 끼울 수 있게 한 것(테스트용). 기본은 브라우저의 것 */
export interface PrefetchDeps {
    /** 모든 캐시에서 주소를 찾는다 */
    match: (url: string) => Promise<unknown>;
    fetch: (url: string, init?: RequestInit) => Promise<Response>;
    /** MobileSAM 의 파일을 받아 담는다. 진행은 받은 바이트로 알린다 */
    sam?: (onProgress: (loaded: number) => void) => Promise<void>;
}

const browserDeps = (): PrefetchDeps => ({
    match: (url) => caches.match(url),
    fetch: (url, init) => fetch(url, init),
    // 받을 때만 불러온다 — 모든 화면이 읽는 코드에 모델 쪽 코드를 넣지 않는다
    sam: async (onProgress) => (await import("@/lib/cutout/mobileSam")).downloadSamFiles(onProgress),
});

/** 이 모델의 파일이 모두 기기에 있는가 */
export async function missingFiles(asset: ModelAsset, deps: Pick<PrefetchDeps, "match"> = browserDeps()) {
    const found = await Promise.all(asset.files.map(async (file) => Boolean(await deps.match(file.url))));
    return asset.files.filter((_, index) => !found[index]);
}

export async function isAssetCached(asset: ModelAsset, deps?: Pick<PrefetchDeps, "match">): Promise<boolean> {
    try {
        return (await missingFiles(asset, deps)).length === 0;
    } catch {
        return false;
    }
}

export interface PrefetchProgress {
    /** 지금까지 받은 바이트(이미 있던 파일은 센다) */
    loaded: number;
    total: number;
    /** 지금 받는 파일 */
    file: string;
}

export type PrefetchResult = "done" | "aborted" | "failed";

/**
 * 모델 파일 중 없는 것을 하나씩 받는다. 이미 있는 것은 건너뛴다.
 * 받은 응답은 읽어서 버린다 — 저장은 서비스 워커가 한다. 끝나고 정말 저장됐는지 확인해, 안 됐으면 failed.
 */
export async function prefetchAsset(
    asset: ModelAsset,
    options: { signal?: AbortSignal; onProgress?: (progress: PrefetchProgress) => void; deps?: PrefetchDeps } = {},
): Promise<PrefetchResult> {
    const { signal, onProgress, deps = browserDeps() } = options;
    const total = assetBytes(asset);
    let loaded = 0;
    try {
        if (asset.fetcher === "sam") {
            if (signal?.aborted) return "aborted";
            if (!deps.sam) return "failed";
            await deps.sam((bytes) => onProgress?.({ loaded: bytes, total, file: asset.files[0].url }));
            return (await isAssetCached(asset, deps)) ? "done" : "failed";
        }
        const missing = new Set((await missingFiles(asset, deps)).map((file) => file.url));
        for (const file of asset.files) {
            if (signal?.aborted) return "aborted";
            if (!missing.has(file.url)) {
                loaded += file.bytes;
                onProgress?.({ loaded, total, file: file.url });
                continue;
            }
            // 쓰는 중인 화면이 느려지지 않게 낮은 우선순위로 받는다
            const response = await deps.fetch(file.url, { signal, priority: "low" } as RequestInit);
            if (!response.ok) return "failed";
            const reader = response.body?.getReader();
            if (reader) {
                for (;;) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    loaded += value.byteLength;
                    onProgress?.({ loaded, total, file: file.url });
                }
            } else {
                loaded += (await response.arrayBuffer()).byteLength;
                onProgress?.({ loaded, total, file: file.url });
            }
        }
        return (await isAssetCached(asset, deps)) ? "done" : "failed";
    } catch (error) {
        if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) return "aborted";
        return "failed";
    }
}
