import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { startBackgroundPrefetch } from "./background";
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
const demand: ModelAsset = { ...asset, id: "later", delivery: "demand" };

interface World {
    connection?: { type?: string; saveData?: boolean };
    online?: boolean;
    worker?: boolean;
    stored?: Set<string>;
    failFetch?: boolean;
}

/** 브라우저의 서비스 워커, 캐시, 저장소, 네트워크를 가짜로 세운다 */
function setup(world: World = {}) {
    const stored = world.stored ?? new Set<string>();
    const fetched: string[] = [];
    const store = new Map<string, string>();
    vi.stubGlobal("navigator", {
        onLine: world.online ?? true,
        serviceWorker: {
            ready: Promise.resolve({}),
            controller: world.worker === false ? null : {},
            addEventListener: () => {},
            removeEventListener: () => {},
        },
        connection: world.connection ?? { type: "wifi" },
        storage: { estimate: async () => ({ quota: 8e9, usage: 1e8 }), persisted: async () => true },
    });
    vi.stubGlobal("localStorage", {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
        removeItem: (key: string) => void store.delete(key),
    });
    vi.stubGlobal("caches", { match: async (url: string) => (stored.has(url) ? {} : undefined) });
    vi.stubGlobal("fetch", async (url: string) => {
        fetched.push(url);
        if (world.failFetch) return new Response("no", { status: 500 });
        stored.add(url);
        return new Response("x".repeat(asset.files.find((file) => file.url === url)?.bytes ?? 1));
    });
    return { fetched, store, stored };
}

describe("백그라운드로 모델 받기(#340)", () => {
    beforeEach(() => {
        vi.useRealTimers();
    });
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("Wi-Fi 이고 받아 둔 것이 없으면 모든 파일을 받는다", async () => {
        const { fetched } = setup();
        await startBackgroundPrefetch(new AbortController().signal, [asset]);
        expect(fetched).toEqual(["/models/a.onnx", "/vendor/b.wasm"]);
    });

    it("모바일 데이터이면 받지 않는다", async () => {
        const { fetched } = setup({ connection: { type: "cellular" } });
        await startBackgroundPrefetch(new AbortController().signal, [asset]);
        expect(fetched).toEqual([]);
    });

    it("데이터 절약 모드이면 받지 않는다", async () => {
        const { fetched } = setup({ connection: { type: "wifi", saveData: true } });
        await startBackgroundPrefetch(new AbortController().signal, [asset]);
        expect(fetched).toEqual([]);
    });

    it("이미 받아 둔 것은 다시 받지 않는다", async () => {
        const { fetched } = setup({ stored: new Set(["/models/a.onnx", "/vendor/b.wasm"]) });
        await startBackgroundPrefetch(new AbortController().signal, [asset]);
        expect(fetched).toEqual([]);
    });

    it("쓸 때 받는(demand) 모델은 건드리지 않는다", async () => {
        const { fetched } = setup();
        await startBackgroundPrefetch(new AbortController().signal, [demand]);
        expect(fetched).toEqual([]);
    });

    it("받기에 실패하면 시도한 때를 적어 두고, 곧바로 다시 시도하지 않는다", async () => {
        const { fetched, store } = setup({ failFetch: true });
        await startBackgroundPrefetch(new AbortController().signal, [asset]);
        expect(fetched.length).toBe(1);
        expect(store.get("nemo:model-prefetch:test")).toBeDefined();
        await startBackgroundPrefetch(new AbortController().signal, [asset]);
        expect(fetched.length).toBe(1);
    });

    it("성공하면 시도 기록을 지운다", async () => {
        const { store } = setup();
        await startBackgroundPrefetch(new AbortController().signal, [asset]);
        expect(store.has("nemo:model-prefetch:test")).toBe(false);
    });

    it("멈추라는 신호를 받은 채 부르면 아무것도 받지 않는다", async () => {
        const { fetched } = setup();
        const controller = new AbortController();
        controller.abort();
        await startBackgroundPrefetch(controller.signal, [asset]);
        expect(fetched).toEqual([]);
    });

    it("돌던 것이 멈춘 뒤에 새로 부르면 새 신호로 다시 시작한다", async () => {
        const { fetched } = setup();
        const first = new AbortController();
        const promise = startBackgroundPrefetch(first.signal, [asset]);
        first.abort();
        await promise;
        const second = new AbortController();
        await startBackgroundPrefetch(second.signal, [asset]);
        expect(fetched).toEqual(["/models/a.onnx", "/vendor/b.wasm"]);
    });

    it("서비스 워커가 맡지 않았으면(받아도 저장되지 않음) 받지 않는다", async () => {
        const controller = new AbortController();
        const { fetched } = setup({ worker: false });
        // 맡지 않은 채로 기다리다 신호를 받으면 끝난다
        const promise = startBackgroundPrefetch(controller.signal, [asset]);
        controller.abort();
        await promise;
        expect(fetched).toEqual([]);
    });
});
