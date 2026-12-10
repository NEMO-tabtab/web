import { describe, expect, it } from "vitest";

import { isAssetCached, missingFiles, prefetchAsset, type PrefetchDeps } from "./prefetch";
import type { ModelAsset } from "./registry";

const asset: ModelAsset = {
    id: "test",
    label: "시험 모델",
    delivery: "background",
    cache: "test-cache",
    files: [
        { url: "/models/a.onnx", bytes: 6 },
        { url: "/vendor/b.wasm", bytes: 4 },
    ],
};

/** 받으면 서비스 워커처럼 저장해 두는 가짜 브라우저 */
function fakeBrowser(options: { stored?: string[]; failOn?: string; storeNothing?: boolean } = {}) {
    const stored = new Set(options.stored ?? []);
    const fetched: string[] = [];
    const deps: PrefetchDeps = {
        match: async (url) => (stored.has(url) ? {} : undefined),
        fetch: async (url) => {
            fetched.push(url);
            if (url === options.failOn) return new Response("nope", { status: 500 });
            if (!options.storeNothing) stored.add(url);
            const size = asset.files.find((file) => file.url === url)!.bytes;
            return new Response("x".repeat(size));
        },
    };
    return { deps, stored, fetched };
}

describe("모델 미리 받기(#340)", () => {
    it("모든 파일이 있으면 받아 둔 것으로 본다", async () => {
        const { deps } = fakeBrowser({ stored: ["/models/a.onnx", "/vendor/b.wasm"] });
        expect(await isAssetCached(asset, deps)).toBe(true);
        expect(await missingFiles(asset, deps)).toEqual([]);
    });

    it("하나라도 없으면 받아 둔 것이 아니다", async () => {
        const { deps } = fakeBrowser({ stored: ["/models/a.onnx"] });
        expect(await isAssetCached(asset, deps)).toBe(false);
        expect((await missingFiles(asset, deps)).map((file) => file.url)).toEqual(["/vendor/b.wasm"]);
    });

    it("없는 파일만 받고, 이미 있는 것은 건너뛴다", async () => {
        const { deps, fetched } = fakeBrowser({ stored: ["/models/a.onnx"] });
        const result = await prefetchAsset(asset, { deps });
        expect(result).toBe("done");
        expect(fetched).toEqual(["/vendor/b.wasm"]);
    });

    it("진행을 알려 주고 마지막에 전체 크기가 된다", async () => {
        const { deps } = fakeBrowser();
        const seen: number[] = [];
        await prefetchAsset(asset, { deps, onProgress: (progress) => seen.push(progress.loaded) });
        expect(seen[seen.length - 1]).toBe(10);
        expect(seen).toEqual([...seen].sort((a, b) => a - b));
    });

    it("응답이 실패하면 failed", async () => {
        const { deps } = fakeBrowser({ failOn: "/vendor/b.wasm" });
        expect(await prefetchAsset(asset, { deps })).toBe("failed");
    });

    it("받았는데 저장되지 않았으면 failed — 서비스 워커가 맡지 않은 때", async () => {
        const { deps } = fakeBrowser({ storeNothing: true });
        expect(await prefetchAsset(asset, { deps })).toBe("failed");
    });

    it("멈추라고 하면 aborted 이고 더 받지 않는다", async () => {
        const { deps, fetched } = fakeBrowser();
        const controller = new AbortController();
        controller.abort();
        expect(await prefetchAsset(asset, { deps, signal: controller.signal })).toBe("aborted");
        expect(fetched).toEqual([]);
    });

    it("서비스 워커가 담지 않는 모델은 그쪽 코드로 받고, 담겼는지 확인한다(#465)", async () => {
        const sam: ModelAsset = { ...asset, fetcher: "sam" };
        const { deps, stored, fetched } = fakeBrowser();
        const seen: number[] = [];
        const result = await prefetchAsset(sam, {
            deps: {
                ...deps,
                sam: async (onProgress) => {
                    onProgress(10);
                    for (const file of sam.files) stored.add(file.url);
                },
            },
            onProgress: (progress) => seen.push(progress.loaded),
        });
        expect(result).toBe("done");
        expect(fetched).toEqual([]);
        expect(seen).toEqual([10]);
    });

    it("그쪽에서 받았는데 담기지 않았거나 멈추면 failed", async () => {
        const sam: ModelAsset = { ...asset, fetcher: "sam" };
        const { deps } = fakeBrowser();
        expect(await prefetchAsset(sam, { deps: { ...deps, sam: async () => {} } })).toBe("failed");
        const broken = async () => {
            throw new Error("끊김");
        };
        expect(await prefetchAsset(sam, { deps: { ...deps, sam: broken } })).toBe("failed");
    });

    it("받다가 오류가 나면 failed 이고 던지지 않는다", async () => {
        const deps: PrefetchDeps = {
            match: async () => undefined,
            fetch: async () => {
                throw new TypeError("network");
            },
        };
        expect(await prefetchAsset(asset, { deps })).toBe("failed");
    });

    it("캐시를 읽다가 오류가 나면 받아 둔 것이 아니다", async () => {
        const deps = {
            match: async () => {
                throw new Error("boom");
            },
        };
        expect(await isAssetCached(asset, deps)).toBe(false);
    });
});
